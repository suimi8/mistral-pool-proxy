# Mistral Pool Proxy

零外部依赖的 **Mistral Le Chat 多账号池反向代理与 Magpie / OpenCode 插件**（兼容 Node.js ≥ 18 与 Bun），支持 OpenAI & Anthropic 双协议、流式保活、多模态图片、工具调用桥接、多代理 IP 池、Cloudflare 过盾、余额实时管理、账号批量导入导出与一键在线热更新。

## 核心特性

- **双模式运行**：支持独立 HTTP 反代服务（默认 `http://127.0.0.1:8799/v1`）及 Magpie / OpenCode 进程内零端口直连模式。
- **OpenAI & Anthropic 协议兼容**：完整支持 `/v1/chat/completions`、`/v1/messages`、`/v1/models`、SSE 流式输出与保活、思维链（Reasoning）、多模态图片上传与超长历史自动压缩。
- **编码 Agent 工具桥接**：开箱兼容 Claude Code、Codex、DeepSeek Harness 等客户端的工具调用、Schema 对齐、畸形 JSON 自动修复，内置本地文件系统（`fs_*`）与 DuckDuckGo 联网搜索 MCP 工具。
- **多账号池调度与隔离**：支持 `Pro 优先 / Free 兜底` 与 `混合轮询` 策略，429 / 401 自动冷却切换，严格按系统提示词与首轮上下文隔离多对话防串话。
- **批量导入 / 导出**：Web 控制台 `/panel` 与管理 API 支持一键批量导入/导出 `accounts.json`（支持合并/覆盖、自动备份与热重载），方便本地准备账号池后部署到云端服务器。
- **多代理 IP 池 & Cloudflare 过盾**：支持 HTTP / HTTPS / SOCKS5 / SOCKS5h / SOCKS4、`ip:port:user:pass`、动态提取 API 与 `{session}` 隧道占位符；内置 Chrome TLS 桥与手动过盾凭据管理。
- **余额管理 & 在线热更新**：批量实时查询余额、后台动态刷新、低/零余额一键清理；支持在控制面板一键检查并在线升级到最新 Release（完整保留 `accounts.json` 等本地数据）。

## 快速开始

### 1. 独立启动反代服务

```bash
cd magpie-plugin
node src/proxy-server.mjs --port 8799 --accounts ./accounts.json
```

启动后访问控制面板：`http://127.0.0.1:8799/panel`

### 2. 在 Magpie 中安装插件

1. 从 [Releases](https://github.com/suimi8/mistral-pool-proxy/releases) 下载最新 `magpie-provider-mistral-pool-v*.zip`；
2. 解压到 Magpie 插件目录或通过 Magpie 插件管理导入；
3. 打开 `/panel` 点击 **「批量导入 accounts.json」** 导入已有账号池即可开始使用。

### 3. 批量导入 / 导出接口

- 导出账号池：`GET /admin/accounts/export`
- 批量导入账号池：`POST /admin/accounts/import`（支持 `{ mode: "merge" | "replace", accounts: { ... } }`）
- 命令行导入工具：`node magpie-plugin/tools/import-accounts.mjs <source.json>`

## 环境变量

| 变量 | 说明 |
|---|---|
| `MISTRAL_PROXY` / `HTTPS_PROXY` | 出口代理（支持 `http://`、`https://`、`socks5h://`、`socks4a://`） |
| `NO_PROXY` | 不走代理的主机列表 |
| `MAGPIE_MISTRAL_DEBUG=1` | 开启详细调试日志 |

## 离线测试

```bash
cd magpie-plugin
node test/check.mjs
# 或使用 Bun
bun test/check.mjs
```

## License

MIT
