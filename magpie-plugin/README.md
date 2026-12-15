# magpie-provider-mistral-pool

Mistral Le Chat 多账号池反向代理与 Magpie / OpenCode Provider 插件（零外部 npm 依赖，兼容 Node.js ≥ 18 与 Bun）。

## 主要功能

- OpenAI (`/v1/chat/completions`) 与 Anthropic (`/v1/messages`) 双协议接口、流式输出与保活、思维链与多模态图片。
- 多账号池轮询调度（Pro 优先 / 混合轮询）、429/401 自动冷却切换、余额实时查询与低/零余额清理。
- 控制面板 `/panel`：支持批量导入/导出 `accounts.json`、多代理 IP 池（HTTP/HTTPS/SOCKS5/SOCKS4/动态提取 API）、Cloudflare 过盾与一键在线热更新。
- 编码工具调用桥接（Claude Code / Codex / DeepSeek Harness）及内置本地文件 / 联网 MCP 工具。

## 启动与测试

```bash
# 启动独立反代服务（默认端口 8799）
node src/proxy-server.mjs --port 8799 --accounts ./accounts.json

# 运行离线全功能测试
node test/check.mjs
```

更多说明请查看仓库根目录 [README.md](../README.md) 与 [GitHub Releases](https://github.com/suimi8/mistral-pool-proxy/releases)。
