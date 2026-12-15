# Mistral Pool Proxy

零外部依赖的 **Mistral Le Chat 多账号池反向代理与内置 WebUI 控制台**（兼容 Node.js ≥ 18 与 Bun），支持**独立本地 / 服务器一键运行**（无需 Magpie），也可作为 **Magpie / OpenCode Provider 插件**安装使用。

## 核心特性

- **独立运行 + 内置 WebUI（无需 Magpie）**：直接运行 `reverse_proxy.mjs` 或双击一键脚本即可启动反代服务与 WebUI 控制台（`http://127.0.0.1:8799/panel`，浏览器打开根路径 `http://127.0.0.1:8799` 自动跳转 WebUI），可对接 Claude Code、Codex、Open WebUI、Cherry Studio、NextChat 等任意 OpenAI / Anthropic 客户端。
- **OpenAI & Anthropic 双协议兼容**：完整支持 `/v1/chat/completions`、`/v1/messages`、`/v1/models`、SSE 流式保活、思维链（Reasoning）、多模态图片上传与超长历史自动压缩。
- **编码 Agent 工具桥接**：开箱兼容 Claude Code、Codex、DeepSeek Harness 等客户端的工具调用、Schema 对齐、畸形 JSON 自动修复，内置本地文件系统（`fs_*`）与 DuckDuckGo 联网搜索 MCP 工具。
- **多账号池调度与隔离**：支持 `Pro 优先 / Free 兜底` 与 `混合轮询` 策略，429 / 401 自动冷却切换，严格按系统提示词与首轮上下文隔离多对话防串话。
- **批量导入 / 导出**：WebUI 控制台与管理 API 支持一键批量导入/导出 `accounts.json`（支持合并/覆盖、自动备份与热重载）。
- **多代理 IP 池 & Cloudflare 过盾**：支持 HTTP / HTTPS / SOCKS5 / SOCKS5h / SOCKS4、`ip:port:user:pass`、动态提取 API 与 `{session}` 隧道占位符；内置 Chrome TLS 桥与手动过盾凭据管理。
- **余额管理 & 一键在线热更新**：批量实时查询余额、后台动态刷新、低/零余额一键清理；支持在 WebUI 面板一键检查并在线升级到最新 Release（完整保留 `accounts.json` 等本地数据）。

## 方式一：独立运行反代 + WebUI（无需 Magpie）

### Windows 一键启动

1. 安装 [Node.js ≥ 18](https://nodejs.org/)；
2. 克隆或下载本仓库源码；
3. 双击 **`一键启动反代.bat`**（自动启动反代并打开浏览器 WebUI 控制台 `http://127.0.0.1:8799/panel`）；
4. 如需停止或重启，双击 **`一键停止反代.bat`** / **`一键重启反代.bat`**。

### 命令行 / Linux / macOS / 服务器部署

```bash
# 本地启动并自动打开 WebUI 浏览器页面
npm run webui
# 或直接启动（默认监听 127.0.0.1:8799）
npm start

# 服务器部署（监听公网 0.0.0.0:8799，建议同时在 WebUI 或 proxy_key.txt 中设置 API Key）
node reverse_proxy.mjs --host 0.0.0.0 --port 8799 --accounts ./accounts.json
# 或使用脚本
bash start.sh
```

启动后：
- **WebUI 控制台**：`http://127.0.0.1:8799`（自动跳转 `/panel`，支持批量导入/导出 `accounts.json`、余额查询与清理、多代理 IP 池、CF 过盾、API Key 管理与在线热更新）
- **OpenAI 接口基址**：`http://127.0.0.1:8799/v1`
- **Anthropic 接口基址**：`http://127.0.0.1:8799`（`/v1/messages`）
- **健康检查**：`GET http://127.0.0.1:8799/health`

## 方式二：作为 Magpie / OpenCode 插件使用

1. 从 [Releases](https://github.com/suimi8/mistral-pool-proxy/releases) 下载最新 `magpie-provider-mistral-pool-v*.zip`；
2. 解压到 Magpie 插件目录或通过 Magpie 插件管理导入；
3. 打开 `/panel` 点击 **「批量导入 accounts.json」** 导入已有账号池即可开始使用，后续可在面板直接一键在线热更新。

## 批量导入 / 导出与常用命令

- 导出账号池：`GET /admin/accounts/export`
- 批量导入账号池：`POST /admin/accounts/import`（支持 `{ mode: "merge" | "replace", accounts: { ... } }`）
- 命令行导入：`npm run import-accounts -- <source.json>`
- 命令行查余额：`npm run balances`
- 离线全功能单测：`npm test`（或 `bun magpie-plugin/test/check.mjs`）

## 环境变量

| 变量 | 说明 |
|---|---|
| `MISTRAL_PROXY` / `HTTPS_PROXY` | 出口代理（支持 `http://`、`https://`、`socks5h://`、`socks4a://`） |
| `NO_PROXY` | 不走代理的主机列表 |
| `MAGPIE_MISTRAL_DEBUG=1` | 开启详细调试日志 |

## License

MIT
