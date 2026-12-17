---
title: Code signing policy
nav_title: 签名政策
description: Orion Agent 官方发布包的签名现状、发布来源、验证方式与问题报告渠道。
order: 5
---

# Code signing policy

本页适用于 Orion Agent 在 [GitHub Releases](https://github.com/Edisonzszs/orion-agent/releases) 发布的官方安装包。

## 当前状态

官方发布包目前**没有代码签名**：

- **Windows**：安装包未签名，首次运行会出现 SmartScreen 提示。
- **macOS**：`.dmg` 未签名，直接打开会被 Gatekeeper 拦截，需要用同一个 Release 里的 `install-macos-unsigned.sh` 安装，步骤见[安装指南](./install.md)。

发布工作流保留了签名与公证步骤。仓库配置签名证书等机密之后，后续 Release 会自动变为签名包，本页会随之更新。

## 发布来源

- 唯一可信的来源是本仓库的 Releases 页面。每个 Release 对应一个版本标签和一次 GitHub Actions 发布运行，安装包由 GitHub 托管的运行器从该标签的源码构建。
- 发布由维护者 [@Edisonzszs](https://github.com/Edisonzszs) 操作。仓库目前只有这一位维护者。
- 不要从网盘、转载链接或聊天群下载安装包。

## 用户验证

- 只安装从本仓库 Releases 下载、文件名与 Release 页面一致的安装包（`Orion-Agent-<version>-…`）。
- 未签名包会触发系统警告。确认来源无误后，macOS 使用随 Release 提供的脚本安装，Windows 选择「更多信息 → 仍要运行」。来源不明的软件不要绕过这些警告。
- 之后的 Release 如果已经签名，可以在 PowerShell 里检查 Windows 安装包：

```powershell
Get-AuthenticodeSignature ".\Orion-Agent-<version>-win-x64.exe" |
  Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
```

只有 `Status` 为 `Valid`、证书信息与 Release 说明一致时才继续安装。

## 安全问题报告

如发现发布包、发布流程或仓库可能被滥用，请在本仓库提交 [Issue](https://github.com/Edisonzszs/orion-agent/issues) 联系维护者。可疑的 Release 会被先撤下再调查。

软件联网与本地数据处理方式见[隐私与联网说明](./privacy.md)。
