# 汉顿智能AI平台（LEEHANTON AI Platform）

基于 MIT 开源 **DeepSeek Harness (`@deepseek-ai/dsh`)** 的外挂装配式企业 AI 工作台、云端 Skill / MCP / CLI 能力市场与零密钥落地防泄露网关。

## 核心架构

- **`services/hub-api`**：PostgreSQL 16 核心后端 + 防泄露 `/llm/v1/*` 透明流式代理（自家中转站真实 Key 与真实域名永不离开云端）+ 资产版本库 + 内核灰度发版。
- **`services/mcp-gateway`**：远程 MCP 统一代理网关（`streamable-http` / SSE），支持公共凭证与员工个人凭证隔离托管与全量审计。
- **`apps/hub-web`**：基于 `rdev/liquid-glass-react` Apple Liquid Glass 光学材质与 LEEHANTON 品牌视觉的云端能力市场与管理员后台。
- **`packages/dsh-branding` & `packages/dsh-team-hub`**：外挂式 Cordis 插件，零修改官方源码实现换皮、增量同步 Skill / MCP / CLI、本地一键上传。
- **`packages/runtime-builder`**：一键将指定版本官方 `@deepseek-ai/dsh` + 汉顿插件打包成 `win32-x64` 增量热更新内核包。
- **`apps/desktop`**：Windows 桌面端 Electron 薄壳（账号密码登录、`safeStorage` 加密托管短期会话 Token、`current.json` A/B 目录原子切换、防 Windows Error 32 进程树清理、`electron-updater` 差量更新）。
- **`.github/workflows/release-windows.yml`**：仅在打 `v*` 标签或手动触发时运行于 `windows-latest`，自动产出原生 Windows NSIS `.exe` 安装包与 `runtime-win32-x64.tar.gz` 增量内核包。

## 官方 DSH 有更新时如何增量升级？

1. 在 GitHub 仓库的 **Actions → Build & Release Windows Client → Run workflow** 中填写新的 `dsh_upstream_version` 与 `runtime_version`（若只升内核可取消勾选 `build_desktop_installer`）；
2. 下载生成的 `runtime-win32-x64-vX.Y.Z.tar.gz`（或直接复制 GitHub Release 链接与 SHA-256）；
3. 在「汉顿管理后台 → DSH 内核增量发版」先推 `canary` 灰度测试，验证无误后一键推 `stable` 全量生效；出现异常可一键回滚至历史版本。
