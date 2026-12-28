/**
 * official-fetch.mjs — 插件内置 Mistral 官方 API 直连（零端口）
 *
 * 在 Magpie 插件进程内直接调用 https://api.mistral.ai/v1，
 * 自动裁剪历史图片至最近 8 张并注入 vibe_code 调用来源标记。
 */
import { pruneMessagesImages, sanitizeOfficialMessages } from './official-relay.mjs';

export const OFFICIAL_BASE_URL = 'https://api.mistral.ai/v1';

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

export function createOfficialFetch(keys, opts = {}) {
  const list = Array.isArray(keys) ? keys.filter(Boolean) : parseOfficialApiKeys(keys);
  const maxImages = Number(opts.maxImages) > 0 ? Number(opts.maxImages) : 8;
  const injectVibeSource = opts.injectVibeSource !== false;
  const proxyUrl = typeof opts.proxy === 'string' && opts.proxy.trim() ? opts.proxy.trim() : '';
  const maxNetRetries = Number(opts.maxNetRetries) >= 0 ? Number(opts.maxNetRetries) : 3;
  let rrIdx = 0;

  return async function officialFetch(input, init = {}) {
    const rawUrl = typeof input === 'string' ? input : (input instanceof URL ? input.toString() : input?.url || '');
    const method = String(init?.method || (input && typeof input === 'object' ? input.method : '') || 'GET').toUpperCase();
    const hdrs = new Headers(init?.headers || (input && typeof input === 'object' ? input.headers : undefined));
    hdrs.set('connection', 'close');
    let body = init?.body;

    if (method === 'POST' && rawUrl.includes('/chat/completions') && typeof body === 'string' && body.length > 0) {
      try {
        const parsed = JSON.parse(body);
        const stat = pruneMessagesImages(parsed, maxImages);
        sanitizeOfficialMessages(parsed);
        if (stat.pruned > 0) {
          console.log(`[mistral-official-plugin] 检测到 ${stat.total} 张历史图片，已自动裁剪旧图 ${stat.pruned} 张，保留最新 ${stat.kept} 张`);
        }
        if (injectVibeSource && (!parsed.metadata || !parsed.metadata.call_source)) {
          parsed.metadata = { ...(parsed.metadata || {}), call_source: 'vibe_code' };
        }
        body = JSON.stringify(parsed);
        hdrs.set('content-type', 'application/json');
        hdrs.delete('content-length');
      } catch {
        // 非法 JSON 原样透传
      }
    }

    const startIdx = rrIdx++;
    const totalAttempts = Math.max(list.length, 1 + maxNetRetries);
    let lastRes = null;
    let lastErr = null;
    for (let attempt = 0; attempt < totalAttempts; attempt++) {
      if (init?.signal?.aborted) break;
      const apiKey = list[(startIdx + attempt) % list.length];
      const attemptHdrs = new Headers(hdrs);
      attemptHdrs.set('authorization', `Bearer ${apiKey}`);
      const fetchOpts = { ...init, method, headers: attemptHdrs, body };
      if (proxyUrl) fetchOpts.proxy = proxyUrl;
      try {
        const res = await fetch(rawUrl, fetchOpts);
        lastRes = res;
        if (attempt < list.length - 1 && (res.status === 401 || res.status === 402 || res.status === 429)) {
          continue;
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
      }
    }
    if (lastRes) return lastRes;
    throw lastErr || new Error('officialFetch failed');
  };
}
