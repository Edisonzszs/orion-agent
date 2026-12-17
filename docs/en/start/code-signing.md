---
title: Code signing policy
nav_title: Signing policy
description: Signing status, release source, verification steps, and reporting channel for official Orion Agent releases.
order: 5
---

# Code signing policy

This page covers the official installers Orion Agent publishes on [GitHub Releases](https://github.com/Edisonzszs/orion-agent/releases).

## Current status

Official release packages are **not code-signed**:

- **Windows**: the installer is unsigned, so SmartScreen warns the first time you run it.
- **macOS**: the `.dmg` is unsigned, so Gatekeeper blocks a direct open. Install it with the `install-macos-unsigned.sh` script from the same Release; see the [installation guide](./install.md).

The release workflow keeps its signing and notarization steps. Once signing certificates and related secrets are configured in the repository, later releases become signed automatically and this page will be updated.

## Release source

- The only trusted source is this repository's Releases page. Each release corresponds to a version tag and one GitHub Actions release run, and the installers are built from that tag's source on GitHub-hosted runners.
- Releases are published by the maintainer, [@Edisonzszs](https://github.com/Edisonzszs). The repository currently has this one maintainer.
- Do not download installers from file-sharing sites, reposted links, or chat groups.

## User verification

- Install only packages downloaded from this repository's Releases whose file names match the release page (`Orion-Agent-<version>-…`).
- Unsigned packages trigger a system warning. Once you have confirmed where the file came from, use the script shipped with the Release on macOS and choose "More info → Run anyway" on Windows. Never bypass these warnings for software of unknown origin.
- If a later release is signed, you can inspect a Windows installer in PowerShell:

```powershell
Get-AuthenticodeSignature ".\Orion-Agent-<version>-win-x64.exe" |
  Format-List Status, StatusMessage, SignerCertificate, TimeStamperCertificate
```

Continue only when `Status` is `Valid` and the certificate matches what the release notes say.

## Reporting a problem

If you suspect a release package, the release process, or the repository is being misused, open an [issue](https://github.com/Edisonzszs/orion-agent/issues) to reach the maintainer. A suspicious release is taken down first and investigated afterwards.

See [Privacy and network access](./privacy.md) for the software's network and local-data behavior.
