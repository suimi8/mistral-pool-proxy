#!/usr/bin/env node
/**
 * reverse_proxy.mjs — Mistral Pool Proxy 独立启动入口（无需 Magpie，自带 WebUI 控制台 /panel）
 *
 * 用法:
 *   node reverse_proxy.mjs [--port 8799] [--host 127.0.0.1] [--accounts ./accounts.json] [--open]
 */
import { spawn } from 'node:child_process';
import { startProxyServer } from './magpie-plugin/src/proxy-server.mjs';

const argv = process.argv.slice(2);
const argOf = (name, def) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : def;
};

const port = parseInt(argOf('--port', '8799'), 10) || 8799;
const host = argOf('--host', '127.0.0.1');
const openBrowser = argv.includes('--open');

startProxyServer(argv);

if (openBrowser) {
  const openHost = host === '0.0.0.0' ? '127.0.0.1' : host;
  const url = `http://${openHost}:${port}/panel`;
  setTimeout(() => {
    try {
      if (process.platform === 'win32') {
        spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
      } else if (process.platform === 'darwin') {
        spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
      } else {
        spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
      }
    } catch {}
  }, 600);
}
