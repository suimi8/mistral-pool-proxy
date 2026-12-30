/**
 * official-fetch.mjs — 插件内置 Mistral 官方 API 直连（零端口）
 *
 * 在 Magpie 插件进程内直接调用 https://api.mistral.ai/v1：
 *   - 自动裁剪历史图片至最近 8 张（防 400/3051）
 *   - 自动剥离 reasoning_content 等扩展字段（防 422）
 *   - Vibe ↔ 普通 API 额度 402 自动切换（防单池耗尽）
 *   - 网络/TLS 抖动（EPROTO/ECONNRESET）自动退避重试
 *   - 反代专属模型与官方模型严格隔离（不把反代专属模型打到官方 Key）
 */
import { pruneMessagesImages, sanitizeOfficialMessages } from './official-relay.mjs';

export const OFFICIAL_BASE_URL = 'https://api.mistral.ai/v1';

// Le Chat 反代专属模型 ID（Mistral 官方 api.mistral.ai 不存在这些 ID）
const PROXY_ONLY_MODELS = new Set([
  'deepseek-v4.1-flash',
  'mistral-5',
  'mistral-large-4-0',
]);

export function isProxyOnlyModel(model) {
  return PROXY_ONLY_MODELS.has(String(model || '').trim());
}

export function parseOfficialApiKeys(raw) {
  const s = String(raw || '').trim();
  if (!s) return [];
  const parts = s.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
  return [...new Set(parts)];
}

export function isOfficialApiKeyCredential(auth) {
  if (!auth) return false;
  if (auth?.metadata?.mode === 'official') return true;
  const k = typeof auth?.key === 'string' ? auth.key.trim() : '';
  if (!k) return false;
  const parts = parseOfficialApiKeys(k);
  return parts.length > 0 && parts.every((p) => p.startsWith('mstrl_'));
}

const RETRYABLE_NET_RE = /ECONNRESET|EPROTO|ECONNREFUSED|ETIMEDOUT|EPIPE|socket hang up|fetch failed|TLS|SSL|handshake|disconnected/i;

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => { clearTimeout(t); resolve(); }, { once: true });
  });
}

function withCallSource(parsed, mode) {
  const copy = { ...parsed };
  if (mode === 'vibe') {
    copy.metadata = { ...(parsed.metadata || {}), call_source: 'vibe_code' };
  } else if (copy.metadata && typeof copy.metadata === 'object') {
    const m = { ...copy.metadata };
    delete m.call_source;
    if (Object.keys(m).length) copy.metadata = m;
    else delete copy.metadata;
  }
  return JSON.stringify(copy);
}

export function createOfficialFetch(keys, opts = {}) {
  const list = Array.isArray(keys) ? keys.filter(Boolean) : parseOfficialApiKeys(keys);
  const maxImages = Number(opts.maxImages) > 0 ? Number(opts.maxImages) : 8;
  const injectVibeSource = opts.injectVibeSource !== false;
  const proxyUrl = typeof opts.proxy === 'string' && opts.proxy.trim() ? opts.proxy.trim() : '';
  const maxNetRetries = Number(opts.maxNetRetries) >= 0 ? Number(opts.maxNetRetries) : 3;
  const onProxyOnly = typeof opts.onProxyOnly === 'function' ? opts.onProxyOnly : null;
  let rrIdx = 0;

  return async function officialFetch(input, init = {}) {
    const rawUrl = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : input?.url || '');
    const method = String(init?.method || (input && typeof input === 'object' ? input.method : '') || 'GET').toUpperCase();
    const hdrs = new Headers(init?.headers || (input && typeof input === 'object' ? input.headers : undefined));
    hdrs.set('connection', 'close');
    let body = init?.body;
    let parsed = null;

    if (method === 'POST' && rawUrl.includes('/chat/completions') && typeof body === 'string' && body.length > 0) {
      try {
        parsed = JSON.parse(body);
        // 反代专属模型与官方 API Key 严格隔离：避免误发到官方导致 400 Invalid model 或 402
        if (onProxyOnly && isProxyOnlyModel(parsed.model)) {
          return onProxyOnly(rawUrl, init, parsed.model);
        }
        const stat = pruneMessagesImages(parsed, maxImages);
        sanitizeOfficialMessages(parsed);
        if (stat.pruned > 0) {
          console.log(`[mistral-official-plugin] 检测到 ${stat.total} 张历史图片，已自动裁剪旧图 ${stat.pruned} 张，保留最新 ${stat.kept} 张`);
        }
      } catch {
        parsed = null;
      }
    }

    const startIdx = rrIdx++;
    const initialMode = parsed?.metadata?.call_source === 'vibe_code' ? 'vibe' : (injectVibeSource ? 'vibe' : 'plain');
    const modesToTry = parsed ? [initialMode, initialMode === 'vibe' ? 'plain' : 'vibe'] : ['plain'];
    const totalAttempts = Math.max(list.length, 1 + maxNetRetries);
    let lastRes = null;
    let lastErr = null;

    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      if (init?.signal?.aborted) break;
      const apiKey = list[(startIdx + attempt) % list.length];
      let curModeIdx = 0;
      while (curModeIdx < modesToTry.length) {
        const mode = modesToTry[curModeIdx];
        const reqBody = parsed ? withCallSource(parsed, mode) : body;
        const attemptHdrs = new Headers(hdrs);
        attemptHdrs.set('authorization', `Bearer ${apiKey}`);
        if (parsed) {
          attemptHdrs.set('content-type', 'application/json');
          attemptHdrs.delete('content-length');
        }
        const fetchOpts = { ...init, method, headers: attemptHdrs, body: reqBody };
        if (proxyUrl) fetchOpts.proxy = proxyUrl;
        try {
          const res = await fetch(rawUrl, fetchOpts);
          lastRes = res;
          if (res.status === 402 && parsed && curModeIdx < modesToTry.length - 1) {
            let errText = '';
            try { errText = await res.clone().text(); } catch {}
            if (/billing_vibe_budget_exhausted|billing_api_budget_exhausted/i.test(errText)) {
              curModeIdx++;
              continue;
            }
          }
          if (attempt < list.length - 1 && (res.status === 401 || res.status === 402 || res.status === 429)) {
            break;
          }
          return res;
        } catch (err) {
          lastErr = err;
          const msg = `${err?.code || ''} ${err?.cause?.code || ''} ${err?.message || err}`;
          if (!RETRYABLE_NET_RE.test(msg) || init?.signal?.aborted || attempt >= totalAttempts - 1) {
            throw err;
          }
          const delay = Math.min(1500, 300 * (attempt + 1));
          console.log(`[mistral-official-plugin] 网络/TLS 抖动（${err?.code || err?.message}），${delay}ms 后重试 (${attempt + 1}/${totalAttempts - 1})`);
          await sleep(delay, init?.signal);
          break;
        }
      }
    }
    if (lastRes) return lastRes;
    throw lastErr || new Error('officialFetch failed');
  };
}
