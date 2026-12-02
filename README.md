# Orion Agent

<div align="center">

[![Release](https://img.shields.io/github/v/release/Edisonzszs/orion-agent)](https://github.com/Edisonzszs/orion-agent/releases)
[![License](https://img.shields.io/badge/License-Community_Source--1.0-orange)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue)](#install)

[简体中文](README.zh-CN.md) · **English**

</div>

Orion Agent is a **local-first desktop AI agent workbench** for macOS, Windows, and Linux: multi-session workspaces, diff review, subagents and Agent Teams, scheduled tasks, IM and phone access — with your own model keys and every change awaiting your approval.

> Privacy principle: no telemetry, no analytics, no phone-home. Nothing leaves your machine except the model traffic you configure; sessions, logs and indexes stay local.

## Features

- **Multi-session workspaces**: per-project grouping, global search (Ctrl/Cmd+K), branch / worktree launch, a per-session trajectory view, and edit-and-rerun for sent prompts
- **Diff review**: per-file review, checkpoint rollback, whole-turn undo
- **Bring your own model**: Claude / ChatGPT / Grok / DeepSeek / OpenCode / custom presets / local Ollama, with cross-session delegation and mid-run switching; Gemini, Vertex AI, AWS Bedrock Converse and Azure OpenAI protocols through the built-in proxy
- **Agent engines**: Orion's own engine or a locally installed Antigravity CLI (ACP), switchable in the new-session composer
- **Subagents & Agent Teams**: parallel workers, enforced task dependencies, resumable long tasks, pause / resume for the whole team
- **MCP, skills & connectors**: visual management with a built-in skill marketplace
- **Built-in Browser Use**: drive a managed browser profile or the system Chrome from a session
- **Reachability**: scheduled tasks; IM access (Telegram, Feishu, WeChat, DingTalk, WhatsApp, WeCom, QQ, Slack); phone / tablet access through the phone browser (no separate phone app)
- **Computer Use**: screens, clicks and typing on your machine after explicit authorization (bundled agent-desktop component on Windows / Linux; not available in the macOS build yet — see the [Computer Use docs](docs/en/desktop/computer-use.md))
- **More**: local voice dictation with an optional personal vocabulary, workspace document preview and annotations, image generation, desktop pet, light and dark themes

## Install

Grab the installer for your platform from [Releases](https://github.com/Edisonzszs/orion-agent/releases):

| OS | Package | Note |
|---|---|---|
| Windows x64 / ARM64 | `.exe` | unsigned — choose "More info → Run anyway" on SmartScreen |
| macOS ARM / Intel | `.dmg` | unsigned — put `install-macos-unsigned.sh` from the same Release next to the DMG and run `bash install-macos-unsigned.sh` |
| Linux x64 / ARM64 | `.AppImage` / `.deb` / `.rpm` | — |

On first launch, configure a provider in **Settings → Providers** (official account login or third-party API) and start a session.

## Run from source

```bash
bun install
cp .env.example .env   # fill in a provider
bun run orion          # CLI
```

Desktop dev mode: `cd desktop && bun install && bun run electron:dev` (see `desktop/AGENTS.md` for prerequisites). The renderer build exports the phone-browser UI from `mobile/`, so install its dependencies once with `cd mobile && bun install`. Packaging also builds the bundled agent-desktop component and needs the Rust toolchain; on Windows `desktop/scripts/build-windows-x64.ps1` checks for Visual Studio 2022 Build Tools with the C++ workload. Docs site build: `bun run check:docs`.

## Data & privacy

- Data directory: `~/.claude/orion/` (follows the Claude Code standard root convention so sessions and config interoperate; Orion-private data is isolated in that subdirectory)
- No telemetry, no crash reporting, no feature-flag service: those pipelines were removed from the codebase
- Sessions, traces, diagnostics and the local index never leave the machine
- Optional features make their own network calls only when you turn them on: the phone connection through a Cloudflare tunnel, mobile push notifications (needs your APNs / FCM credentials), the Antigravity CLI version check (only when that CLI is installed), and the Magpie local gateway (loopback only). The desktop app checks Orion's own GitHub Releases for updates

## Documentation

Full docs live in [docs/](docs/) (primarily Chinese with English mirrors), also published at [edisonzszs.github.io/orion-agent](https://edisonzszs.github.io/orion-agent/) — start at [docs/start/index.md](docs/start/index.md).

## Contributors

Orion Agent is maintained by [@Edisonzszs](https://github.com/Edisonzszs). The engine it builds on was created by [NanmiCoder](https://github.com/NanmiCoder) and the cc-haha community. Everyone with commits in this repository is listed on the [Contributors page](https://github.com/Edisonzszs/orion-agent/graphs/contributors).

## Acknowledgements & license

Orion Agent is based on [cc-haha](https://github.com/NanmiCoder/cc-haha) (engine currently synced to upstream v0.9.2), whose engine was built from Claude Code sources. Thanks to the upstream author and community.

- Upstream code up to v0.7.1 is MIT; later additions are licensed under the [cc-haha Community Source License 1.0](LICENSE) (personal / study / internal use and non-commercial community redistribution permitted with attribution). This repository is published under that license as a whole — see [LICENSE](LICENSE) and [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
- This project is maintained for internal research use only.
