/**
 * account-store.mjs — 插件内置 Mistral accounts.json 读写（跨进程锁）与 Cookie 导出
 *
 * 无论 Free 还是 Pro，只要验证通过且带有效会话 cookie，一律标记 `valid: true` 与 `in_pool: true` 入池。
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const SESSION_MAX_AGE = 7775999; // 约 90 天，与 Kratos Set-Cookie Max-Age 一致

function sleepSync(ms) {
  try {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  } catch {
    const end = Date.now() + ms;
    while (Date.now() < end) { /* spin */ }
  }
}

function acquireLock(accountsPath, timeoutMs = 15000) {
  const lock = `${accountsPath}.lock`;
  const start = Date.now();
  for (;;) {
    try {
      const fd = openSync(lock, 'wx');
      closeSync(fd);
      return () => { try { unlinkSync(lock); } catch {} };
    } catch (e) {
      if (e.code !== 'EEXIST') return null;
      try {
        if (Date.now() - statSync(lock).mtimeMs > 15000) unlinkSync(lock);
      } catch {}
      if (Date.now() - start >= timeoutMs) return null;
      sleepSync(40);
    }
  }
}

export function isJsonlPath(file) {
  return /\.jsonl$/i.test(String(file || '').trim());
}

export function parseAccountsContent(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return {};
  try {
    let parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed.accounts && typeof parsed.accounts === 'object' && !Array.isArray(parsed.accounts)) {
      parsed = parsed.accounts;
    }
    if (Array.isArray(parsed)) {
      const map = {};
      for (const item of parsed) {
        if (!item || typeof item !== 'object') continue;
        const em = String(item.email || '').trim();
        if (em) map[em] = { ...item, email: em };
      }
      return map;
    }
    if (parsed && typeof parsed === 'object') {
      if (typeof parsed.email === 'string' && parsed.email.trim() && (parsed.session || parsed.cookie || parsed.cookies || parsed.valid !== undefined)) {
        const em = parsed.email.trim();
        return { [em]: { ...parsed, email: em } };
      }
      return parsed;
    }
    return {};
  } catch {
    const map = {};
    for (const rawLine of trimmed.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      try {
        const obj = JSON.parse(line);
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) continue;
        const em = String(obj.email || '').trim();
        if (em) {
          map[em] = { ...obj, email: em };
        } else {
          const keys = Object.keys(obj);
          if (keys.length === 1 && obj[keys[0]] && typeof obj[keys[0]] === 'object') {
            map[keys[0]] = { ...obj[keys[0]], email: obj[keys[0]].email || keys[0] };
          }
        }
      } catch {}
    }
    return map;
  }
}

export function loadAccountsFile(accountsFile = 'accounts.json') {
  const p = resolve(accountsFile);
  try {
    return existsSync(p) ? parseAccountsContent(readFileSync(p, 'utf8') || '') : {};
  } catch {
    return {};
  }
}

export function cookieExpiry(name, value) {
  if (/^ory_session_/i.test(name)) {
    try {
      const dec = Buffer.from(String(value), 'base64').toString('utf8');
      const ts = Number(dec.split('|')[0]);
      if (Number.isFinite(ts) && ts > 1e9) return ts + SESSION_MAX_AGE;
    } catch {}
  }
  return Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
}

export function exportCookieFiles(email, cookies, cookiesDir = 'cookies') {
  if (!email || !cookies || !Object.keys(cookies).length) return null;
  const dir = resolve(cookiesDir);
  mkdirSync(dir, { recursive: true });
  const safe = String(email).replace(/[^\w.@-]/g, '_');

  const lines = ['# Netscape HTTP Cookie File', `# Mistral session export ${new Date().toISOString()}`];
  for (const [name, value] of Object.entries(cookies)) {
    lines.push(`.mistral.ai\tTRUE\t/\tTRUE\t${cookieExpiry(name, value)}\t${name}\t${value}`);
  }
  const txtPath = join(dir, `${safe}.txt`);
  writeFileSync(txtPath, lines.join('\n') + '\n');

  const json = Object.entries(cookies).map(([name, value]) => ({
    name,
    value,
    domain: '.mistral.ai',
    path: '/',
    expirationDate: cookieExpiry(name, value),
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    session: false,
  }));
  const jsonPath = join(dir, `${safe}.json`);
  writeFileSync(jsonPath, JSON.stringify(json, null, 2));
  return { txtPath, jsonPath };
}

/**
 * 合并写入 accounts.json（按 email 为键，保留旧字段；无论是 Pro 还是 Free，均默认 valid: true / in_pool: true）
 */
export function upsertAccountRecord(config, configFile = null, opts = {}) {
  if (!config?.email) return null;
  const accPath = resolve(opts.accountsFile || 'accounts.json');
  const cookiesDir = opts.cookiesDir || join(dirname(accPath), 'cookies');
  mkdirSync(dirname(accPath), { recursive: true });

  const release = acquireLock(accPath);
  try {
    const all = loadAccountsFile(accPath);
    const prev = all[config.email] || {};
    const cookies = config.session?.cookies || {};
    const hasNewCookies = Object.keys(cookies).length > 0;
    const hasAnyCookies = hasNewCookies || Object.keys(prev.session?.cookies || {}).length > 0;

    const rec = {
      ...prev,
      email: config.email,
      password: config.password ?? prev.password ?? null,
      identity_id: config.identity_id ?? prev.identity_id ?? null,
      first: config.first ?? prev.first ?? null,
      last: config.last ?? prev.last ?? null,
      registered_at: config.registered_at ?? prev.registered_at ?? null,
      address: config.address ?? prev.address ?? null,
      pro: config.pro ?? prev.pro ?? null,
      pro_plan: config.pro_plan ?? prev.pro_plan ?? null,
      pro_checked_at: config.pro_checked_at ?? prev.pro_checked_at ?? null,
      in_pool: config.in_pool ?? (hasAnyCookies ? true : (prev.in_pool ?? false)),
      valid: config.valid ?? (hasAnyCookies ? true : (prev.valid ?? null)),
      valid_checked_at: config.valid_checked_at ?? prev.valid_checked_at ?? null,
      budget: config.budget ?? prev.budget ?? null,
      library_usage: config.library_usage ?? prev.library_usage ?? null,
      quota_checked_at: config.quota_checked_at ?? prev.quota_checked_at ?? null,
      config_file: configFile ?? prev.config_file ?? null,
      session: hasNewCookies
        ? { cookies, saved_at: config.session?.saved_at || new Date().toISOString() }
        : (prev.session || null),
      updated_at: new Date().toISOString(),
    };
    all[config.email] = rec;

    const tmp = `${accPath}.tmp.${process.pid}.${Date.now()}`;
    writeFileSync(tmp, JSON.stringify(all, null, 2) + '\n', 'utf8');
    try {
      renameSync(tmp, accPath);
    } catch {
      writeFileSync(accPath, JSON.stringify(all, null, 2) + '\n', 'utf8');
      try { unlinkSync(tmp); } catch {}
    }

    if (hasNewCookies && opts.exportCookies !== false) {
      try { exportCookieFiles(config.email, cookies, cookiesDir); } catch {}
    }
    return rec;
  } finally {
    if (release) release();
  }
}

export function writeAccountsAtomic(accountsFile, accountsObj) {
  const accPath = resolve(accountsFile);
  mkdirSync(dirname(accPath), { recursive: true });
  const release = acquireLock(accPath);
  const payload = JSON.stringify(accountsObj || {}, null, 2) + '\n';
  try {
    const tmp = `${accPath}.tmp.${process.pid}.${Date.now()}`;
    writeFileSync(tmp, payload, 'utf8');
    try {
      renameSync(tmp, accPath);
    } catch {
      writeFileSync(accPath, payload, 'utf8');
      try { unlinkSync(tmp); } catch {}
    }
    return { accountsFile: accPath, count: Object.keys(accountsObj || {}).length };
  } finally {
    if (release) release();
  }
}

export function deleteAccountsByEmails(accountsFile, emails, { backup = true } = {}) {
  const accPath = resolve(accountsFile);
  const targets = new Set(
    (Array.isArray(emails) ? emails : Array.from(emails || []))
      .map((e) => String(e || '').trim())
      .filter(Boolean)
  );
  if (!targets.size || !existsSync(accPath)) {
    const existing = existsSync(accPath) ? loadAccountsFile(accPath) : {};
    return {
      accountsFile: accPath,
      deleted: [],
      remaining: Object.keys(existing).length,
      backupFile: null,
    };
  }
  const release = acquireLock(accPath);
  try {
    const all = loadAccountsFile(accPath);
    const deleted = [];
    for (const email of Object.keys(all)) {
      if (targets.has(email)) {
        deleted.push(email);
      }
    }
    if (!deleted.length) {
      return {
        accountsFile: accPath,
        deleted: [],
        remaining: Object.keys(all).length,
        backupFile: null,
      };
    }

    let backupFile = null;
    if (backup !== false) {
      backupFile = `${accPath}.before-prune.bak`;
      writeFileSync(backupFile, readFileSync(accPath, 'utf8'), 'utf8');
    }

    for (const email of deleted) {
      delete all[email];
    }

    const payload = JSON.stringify(all, null, 2) + '\n';
    const tmp = `${accPath}.tmp.${process.pid}.${Date.now()}`;
    writeFileSync(tmp, payload, 'utf8');
    try {
      renameSync(tmp, accPath);
    } catch {
      writeFileSync(accPath, payload, 'utf8');
      try { unlinkSync(tmp); } catch {}
    }

    return {
      accountsFile: accPath,
      deleted,
      remaining: Object.keys(all).length,
      backupFile,
    };
  } finally {
    if (release) release();
  }
}
