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

### 推荐：直接填写 GitHub 仓库地址一键安装

在 Magpie **「插件管理 → 已有想装的？」** 输入框中直接填入：

```text
github:suimi8/mistral-pool-proxy
```

点击 **「安装」** 即可自动拉取并加载（桌面版与 Server 版 Magpie 均支持），或使用命令行：

```bash
magpie plugin add github:suimi8/mistral-pool-proxy
```

### 备选：手动下载 Release 安装

1. 从 [Releases](https://github.com/suimi8/mistral-pool-proxy/releases) 下载最新 `magpie-provider-mistral-pool-v*.zip`；
2. 解压到本地目录后，在 Magpie 中填入该目录路径导入；
3. 打开 `/panel` 点击 **「📥 批量导入 JSON / JSONL」** 或 **「📋 粘贴导入」** 批量导入已有账号池即可开始使用，后续可在面板直接一键在线热更新。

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

## 维护与发版指南

本节面向维护者，说明如何在**本仓库**内迭代反代核心并发布新版本。本仓库为纯反代分发版，所有改动都必须是通用的代理 / 调度 / 协议能力，不得引入任何账号获取类功能。

### 账号库兼容说明

反代服务与插件均支持拆分账号库：当同目录同时存在 `accounts.json` 与 `plugin_accounts.json` 时，优先读取 `plugin_accounts.json`（由 `resolvePluginAccountsFile()` 完成重定向）。因此用户可自由选择单文件或拆分文件管理账号，无需改动配置。

### 更新插件与发版流程

在仓库根目录执行（需已登录 GitHub CLI 且具备 `repo` 权限）：

```bash
# 全局未配 git 身份时，clone 后先本地设置
git config user.name "<your-name>"
git config user.email "<your-email>"

# 1) 改动 magpie-plugin/ 后跑通双运行时单测
node magpie-plugin/test/check.mjs
bun magpie-plugin/test/check.mjs

# 2) 自检：确认没有非反代类代码/接口混入（关键词用变量拼接，避免文档本身字面命中）
BAD="regist""rar|fei""mao|zjk""dongao|自动注""册|绑""卡|mistral_regist""er|cards"".txt"
grep -rniE "$BAD" magpie-plugin --include="*.mjs" --include="*.json" --include="*.md" --include="*.py"
# 预期 0 命中

# 3) 提交 / 推送 / 打 Tag / 发 Release
git add -A && git commit -m "feat(vX.Y.Z): <说明>"
git push origin main
git tag vX.Y.Z && git push origin vX.Y.Z
gh release create vX.Y.Z --repo suimi8/mistral-pool-proxy \
  --title "vX.Y.Z <标题>" --notes "## 更新内容 (vX.Y.Z)\n- ..."

# 4) 打包 Magpie 插件 zip（扁平结构）并附到 Release
cd magpie-plugin
python -c "import zipfile,os; fs=sorted(os.path.relpath(os.path.join(r,f),'.').replace(os.sep,'/') for r,d,ff in os.walk('.') if '__pycache__' not in r for f in ff); z=zipfile.ZipFile('../magpie-provider-mistral-pool-vX.Y.Z.zip','w',zipfile.ZIP_DEFLATED); [z.write(f,f) for f in fs]; z.close()"
cd ..
gh release upload vX.Y.Z magpie-provider-mistral-pool-vX.Y.Z.zip \
  --repo suimi8/mistral-pool-proxy --clobber
```

> **换行符陷阱**：与其他分支对比同名源码时，行尾差异（LF / CRLF）会造成大量假改动，务必用 `diff --strip-trailing-cr` 查看真实差异；`git add -A` 后 Git 会按 `.gitattributes` 自动规范化行尾，暂存区只保留真实改动。

> **发版自检清单**：单测 node/bun 均全过 · 非反代关键词 0 命中 · 无敏感数据文件（`accounts.json`、`proxy_key.txt*`、`cookies/` 等）· `package.json` 版本号已更新 · Release notes 与 zip 包版本一致。

## License

MIT
