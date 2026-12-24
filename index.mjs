// index.mjs — Repository root entry for direct Magpie / OpenCode installation (github:suimi8/mistral-pool-proxy)
// Re-exports the plugin cleanly without starting a side-effect HTTP server.
// Standalone reverse proxy & WebUI continues to run via `node reverse_proxy.mjs` or `npm start`.
export { MistralPoolPlugin, default, _internal } from './magpie-plugin/index.mjs';
