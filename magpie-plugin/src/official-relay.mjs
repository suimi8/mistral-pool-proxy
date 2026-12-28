/**
 * official-relay.mjs — Mistral 官方 API 透传代理（/official/v1/*）
 *
 * 自动将整段 messages 中的历史图片裁剪到最近 maxImages 张（默认 8 张），
 * 避免触发 Mistral 官方 HTTP 400 (3051) Total number of images exceeds 8。
 */
import { request as httpsRequest } from 'node:https';
import { connect as tlsConnect } from 'node:tls';
import { openProxyTunnel, resolveProxyFromEnv } from './proxy-tunnel.mjs';

const UPSTREAM_HOST = 'api.mistral.ai';
const UPSTREAM_PORT = 443;
const DEFAULT_MAX_IMAGES = 8;
const PLACEHOLDER_TEXT = '[历史图片已省略（超过 Mistral 官方 8 张上限）]';

function isImagePart(part) {
  return !!part && typeof part === 'object' && (part.type === 'image_url' || part.type === 'image');
}

export function pruneMessagesImages(body, maxImages = DEFAULT_MAX_IMAGES) {
  if (!body || !Array.isArray(body.messages)) {
    return { total: 0, pruned: 0, kept: 0 };
  }
  const refs = [];
  for (let mi = 0; mi < body.messages.length; mi++) {
    const content = body.messages[mi]?.content;
    if (!Array.isArray(content)) continue;
    for (let pi = 0; pi < content.length; pi++) {
      if (isImagePart(content[pi])) refs.push([mi, pi]);
    }
  }
  const total = refs.length;
  if (total <= maxImages) return { total, pruned: 0, kept: total };
  const dropCount = total - maxImages;
  for (let i = 0; i < dropCount; i++) {
    const [mi, pi] = refs[i];
    body.messages[mi].content[pi] = { type: 'text', text: PLACEHOLDER_TEXT };
  }
  return { total, pruned: dropCount, kept: maxImages };
}

export function sanitizeOfficialMessages(body) {
  if (!body || !Array.isArray(body.messages)) return 0;
  let stripped = 0;
  const extraKeys = ['reasoning_content', 'reasoning', 'thinking', 'thinking_blocks', 'cache_control'];
  for (const msg of body.messages) {
    if (!msg || typeof msg !== 'object') continue;
    for (const k of extraKeys) {
      if (k in msg) {
        delete msg[k];
        stripped++;
      }
    }
  }
  return stripped;
}

function buildUpstreamHeaders(reqHeaders, bodyBuf) {
  const skip = new Set(['host', 'connection', 'content-length', 'accept-encoding', 'transfer-encoding']);
  const out = {};
  for (const [k, v] of Object.entries(reqHeaders || {})) {
    if (v === undefined || skip.has(k.toLowerCase())) continue;
    out[k] = v;
  }
  out.host = UPSTREAM_HOST;
  if (bodyBuf) out['content-length'] = String(bodyBuf.length);
  return out;
}

async function readRawBody(req, limitBytes = 32 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const c of req) {
    const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
    total += buf.length;
    if (total > limitBytes) {
      const err = new Error('请求体超过 32MB 限制');
      err.status = 413;
      throw err;
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

export async function handleOfficialRelay(req, res, url, opts = {}) {
  const subPath = url.pathname.replace(/^\/official/, '') + (url.search || '');
  const maxImages = Number(opts.maxImages) > 0 ? Number(opts.maxImages) : DEFAULT_MAX_IMAGES;
  let bodyBuf = null;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    bodyBuf = await readRawBody(req);
    const ct = String(req.headers['content-type'] || '').toLowerCase();
    if (bodyBuf.length > 0 && ct.includes('application/json') && subPath.includes('/chat/completions')) {
      try {
        const parsed = JSON.parse(bodyBuf.toString('utf8'));
        const stat = pruneMessagesImages(parsed, maxImages);
        const stripped = sanitizeOfficialMessages(parsed);
        if (stat.pruned > 0) {
          console.log(`[official-relay] 检测到 ${stat.total} 张历史图片，已自动裁剪旧图 ${stat.pruned} 张，保留最新 ${stat.kept} 张`);
        }
        if (stat.pruned > 0 || stripped > 0) {
          bodyBuf = Buffer.from(JSON.stringify(parsed), 'utf8');
        }
      } catch {
        // 非法 JSON 原样透传给官方报错
      }
    }
  }

  const proxyUrl = resolveProxyFromEnv(opts.proxy, UPSTREAM_HOST);
  let socket = null;
  if (proxyUrl) {
    socket = await openProxyTunnel({ proxy: proxyUrl, targetHost: UPSTREAM_HOST, targetPort: UPSTREAM_PORT, timeoutMs: 20000 });
  }
  const headers = buildUpstreamHeaders(req.headers, bodyBuf);
  const reqOpts = {
    hostname: UPSTREAM_HOST,
    port: UPSTREAM_PORT,
    path: subPath,
    method: req.method,
    headers,
    agent: false,
    ...(socket ? { createConnection: () => tlsConnect({ socket, servername: UPSTREAM_HOST }) } : {}),
  };

  await new Promise((resolve) => {
    const upReq = httpsRequest(reqOpts, (upRes) => {
      const outHdrs = { ...upRes.headers };
      delete outHdrs['content-length'];
      delete outHdrs['content-encoding'];
      delete outHdrs['transfer-encoding'];
      res.writeHead(upRes.statusCode || 502, outHdrs);
      res.flushHeaders?.();
      upRes.pipe(res);
      upRes.on('end', resolve);
      upRes.on('error', () => { try { res.end(); } catch {} resolve(); });
    });
    res.on('close', () => { if (!res.writableEnded) upReq.destroy(); resolve(); });
    upReq.on('error', (err) => {
      if (!res.headersSent) {
        res.writeHead(502, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: { message: `official-relay 上游连接失败: ${err.message}`, type: 'server_error' } }));
      } else if (!res.writableEnded) {
        res.end();
      }
      resolve();
    });
    if (bodyBuf && bodyBuf.length > 0) upReq.write(bodyBuf);
    upReq.end();
  });
}
