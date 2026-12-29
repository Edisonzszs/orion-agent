# Orion Agent

<div align="center">

[![Release](https://img.shields.io/github/v/release/Edisonzszs/orion-agent)](https://github.com/Edisonzszs/orion-agent/releases)
[![License](https://img.shields.io/badge/License-Community_Source--1.0-orange)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)](#安装)

**简体中文** · [English](README.md)

</div>

Orion Agent 是一个**本地优先的桌面 AI 智能体工作台**，支持 macOS / Windows / Linux：多会话工作区、Diff 审查、子智能体与 Agent Teams、定时任务、IM 与手机接入——用你自己的模型密钥，每一次改动都等你批准。

> 隐私原则：无遥测、无分析上报。除你自己配置的模型流量和下文「数据与隐私」列出的可选功能外，任何数据都不离开你的机器；全部会话、日志与索引都在本地。

## 功能

- **多会话工作区**：按项目分组、全局搜索（Ctrl/Cmd+K）、分支 / Worktree 启动、会话「轨迹」视图、编辑已发送提示词并重跑、置顶对话
- **Diff 审查**：逐文件审阅改动、检查点回滚、整轮撤销
- **模型自选**：Claude / ChatGPT / Grok / DeepSeek / OpenCode / 自定义预设 / 本地 Ollama，支持跨会话模型委派与运行中切换；内置代理支持 Gemini、Vertex AI、AWS Bedrock Converse、Azure OpenAI 协议
- **智能体引擎**：Orion 自有引擎，或本机安装的 Antigravity CLI（ACP），可在新建会话的输入框切换
- **子智能体与 Agent Teams**：并行协作、任务依赖强制、长任务自动恢复、整个团队暂停 / 恢复
- **MCP、技能与插件**：插件、连接器与 MCP 统一进「插件中心」管理（自定义连接器、导入 `mcp.json`、OAuth 或 API Key 认证），内置技能市场
- **内置 Browser Use**：在会话里驱动受管理的浏览器配置或系统 Chrome
- **远程服务器**：用一次性配对串连接另一台电脑——常开的 Mac mini，或运行 `orion server` 的 Linux / 云服务器——会话与定时任务留在那边运行，工作区里有实时远程浏览器标签页，可观看也可接管
- **Git / PR 状态**：项目托管在 GitHub 时，侧边栏显示当前分支、PR 与 CI 状态
- **DIY 主题**：用自然语言描述想要的配色与氛围，实时热更新预览；内置角色皮肤，支持 `.orion-skin.zip` 便携皮肤包
- **触达通道**：定时任务；IM 接入（Telegram / 飞书 / 微信 / 钉钉 / WhatsApp / 企业微信 / QQ / Slack）；用手机 / 平板浏览器远程访问（不单独发布手机 App）
- **Computer Use**：授权后截屏、点击、输入，操作本机应用（Windows、Linux 使用内置的 agent-desktop 组件；macOS 安装包暂不可用，原因见 [Computer Use 文档](docs/desktop/computer-use.md)）
- **更多**：本地语音听写（可加个人词汇表）、工作区文档预览与批注、图片生成、桌面宠物、浅色与深色主题、开机自启、主侧边栏左右停靠、「详细」展示模式、可选的 Computer Use / Browser Use 实时操控小窗、任务完成提示音

## 安装

从 [Releases](https://github.com/Edisonzszs/orion-agent/releases) 下载对应平台安装包：

| 系统 | 包 | 备注 |
|---|---|---|
| Windows x64 / ARM64 | `.exe` | 未签名，SmartScreen 提示时选「更多信息 → 仍要运行」 |
| macOS ARM / Intel | `.dmg` | 未签名：把 Release 里的 `install-macos-unsigned.sh` 和 DMG 放在同一文件夹，运行 `bash install-macos-unsigned.sh` |
| Linux x64 / ARM64 | `.AppImage` / `.deb` / `.rpm` | — |

首次启动后在 **设置 → 模型服务商** 配置模型（支持官方账号登录与第三方 API），新建会话即可使用。

## 从源码运行

```bash
bun install
cp .env.example .env   # 按需填入供应商
bun run orion          # CLI
```

桌面端开发模式：`cd desktop && bun install && bun run electron:dev`（需要先按 `desktop/AGENTS.md` 准备依赖）。渲染层构建会从 `mobile/` 导出手机浏览器界面，所以先执行一次 `cd mobile && bun install`。打包时还会构建内置的 agent-desktop 组件，需要 Rust 工具链；Windows 上 `desktop/scripts/build-windows-x64.ps1` 会检查 Visual Studio 2022 Build Tools 与 C++ 桌面开发工作负载。构建文档站：`bun run check:docs`。要在另一台机器上运行独立服务端，用 `bun run orion server start` 或一行安装脚本，见[服务端部署指南](docs/server/index.md)。

## 数据与隐私

- 数据目录：`~/.claude/orion/`（沿用 Claude Code 标准根目录约定以实现会话与配置互通，Orion 私有数据隔离在该子目录）
- 无遥测、无崩溃上报、无特性开关服务：相关管道已在代码中移除
- 会话记录、trace、诊断日志、本地索引全部只存在于本机
- 可选功能只在你开启时才发起自己的网络请求：经 Cloudflare 隧道的手机连接、手机推送通知（需要你自己的 APNs / FCM 凭据）、Antigravity CLI 版本检查（仅在安装了该 CLI 时）、Magpie 本地网关（仅回环地址）。桌面端只向 Orion 自己的 GitHub Releases 检查更新
- Git / PR 状态功能会使用本机 `gh` 命令行工具的登录凭据，向 GitHub 查询项目自身仓库的信息；设置 `ORION_DISABLE_GITHUB_PR_STATUS=1` 可关闭
- 远程服务器连接会访问你填写的地址；在设置里启动内置 Cloudflare 隧道需要你自己的 Tunnel Token

详见[隐私与联网说明](docs/start/privacy.md)。

## 文档

完整文档见 [docs/](docs/)（中文为主，含英文对照），也可以直接在浏览器里阅读：[edisonzszs.github.io/orion-agent](https://edisonzszs.github.io/orion-agent/)。入门从 [docs/start/index.md](docs/start/index.md) 开始。

## 贡献者

Orion Agent 由 [@Edisonzszs](https://github.com/Edisonzszs) 构建和维护，开发过程与 [Claude](https://www.anthropic.com/claude) 协作完成。其所基于的引擎由 [NanmiCoder](https://github.com/NanmiCoder) 与 cc-haha 社区创建，见下方致谢。

## 致谢与许可

Orion Agent 基于 [cc-haha](https://github.com/NanmiCoder/cc-haha) 改造而来（引擎当前同步到上游 v0.9.6，以及截至 2026-12-23 合入上游的修复），其引擎源自 Claude Code 源码。向 upstream 作者与社区致谢。

- 上游 v0.7.1 及之前的代码适用 MIT；其后的新增代码适用 [cc-haha Community Source License](LICENSE)（允许个人 / 学习 / 内部使用与非商业社区分发，需保留署名）。本仓库当前整体按该许可的 1.1 版发布：它在 1.0 的基础上新增第 1A 条，不向 Anthropic 及代表其行事者授权；已有的 1.0 与 MIT 授权继续有效。详见 [LICENSE](LICENSE) 与 [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)。
- 本项目仅用于内部研究，未做商业用途。
