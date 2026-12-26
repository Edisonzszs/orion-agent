# Orion Agent 上游同步：cc-haha v0.9.6 → 上游 main `69986084e`

日期：2026-12-26。承接 `2026-12-17-upstream-v0.9.6-sync.md`，流程相同：合并落在 `archive/upstream-history` 上，再压成一个署 owner 名的提交进 `main`。

## 1. 目标与决策

上游 v0.9.6（2026-12-14）之后没有再发版本；2026-12-26 时上游 `main` 比 v0.9.6 多 49 个提交、237 个文件。owner："继续参考cchaha去迭代"（2026-12-26）。方法不变：**上游功能代码赢结构，Orion 身份层重放其上**。

| 事项 | 决定 |
|---|---|
| 同步到哪个点 | 上游 `main` 的 `69986084e`（2026-12-22），许可证变更之前的最后一个提交：38 个提交、212 个文件（桌面端 104、`src` 59、适配器 28、文档站 8、手机端 6、脚本 3、文档 2、README 两份），除两条 README 的赞助商调整外全是修复 |
| 为什么停在这里，不取到最新 | 紧接着的提交 `f24abcd1e`（2026-12-22）把许可从 cc-haha Community Source License 1.0 改到 1.1：新增第 1A 条「No Claude」，不向 Anthropic 及其关联方、代其行事者授权；1.0 下已给出的授权继续有效，非商业的分支与再分发仍然允许。它之后的 10 个提交只按 1.1 授权。Orion 要不要采用 1.1 是 owner 的决定，不随一次同步悄悄带进来 |
| 许可证文件 | 本次没有改动，仍是 1.0。`LICENSE` 相对上游只多头部一行 Orion 的版权署名（与此前相同）；`LICENSING.md`、`NOTICE`、`CONTRIBUTING.md` 与上游逐字节相同 |
| 上游对端到端场景等待逻辑的修复 | 采用。上游在 `c88dc28ec` 里独立修了 Orion 2026-12-19 修过的同一个时序问题（子会话跑完一轮，服务端会在发起会话上另起一轮），做法更严：按工具调用 ID 认准属于本次调用的结果帧和它之后的完成事件（`waitForCollaborationTool`）。Orion 的本地写法随之撤掉 |
| 托盘菜单的多语言标签 | 取上游的结构（`TRAY_MENU_LABELS`，五种语言，语言切换时重建菜单），标签里的产品名是 Orion Agent |
| 上游的英文 README | 继续不合入。这段范围里它只去掉了赞助商行 |
| 上游 README 顶部的「No Claude」徽章 | 不加。它属于许可证变更那个提交，是上游的立场表达；随 1.1 的决定一并由 owner 考虑 |
| 保留清单 | 不变：macOS TCC 身份簇、Windows 安装器旧版目录探测、旧 PATH 块标记、`LEGACY_DESKTOP_STORAGE_KEYS`、旧 transcript 类型、手机通知线路值 `cchaha*` 与原生 App 包名 |

## 2. 实施

### 2.1 合并

从 `archive/upstream-history`（`cd9277190`）开 `merge/upstream-main-69986084e`，`git merge --no-ff 69986084e`。合并基点正好是 v0.9.6（`34e79af40`），7 个冲突：

- `README.en.md`：上游改、Orion 已删除 → 保持删除
- `README.md`：取 Orion 的
- `desktop/electron/services/tray.ts`：上游把菜单标签换成了按语言取的常量，Orion 这边用产品名常量拼标签 → 取上游的结构，`TRAY_MENU_LABELS` 里的 `cc-haha` 改为 Orion Agent，产品名常量的导入保留（提示文字还在用）
- `desktop/electron/services/serverRuntime.test.ts`：上游在 `beforeEach` 里新增一行适配器配置，与 Orion 的临时目录名前缀撞在同一行 → 两边都留
- `scripts/quality-gate/mock-llm/scenarios.ts`：见上表，取上游的 `waitForCollaborationTool`
- `scripts/quality-gate/mock-llm/teamRuntimeControls.ts`：上游改了场景标题，Orion 这边是环境变量名 → 标题取上游，变量名保留
- `src/server/services/teamService.ts`：上游新增 `boundedSessionHistory` 的导入，与 Orion 的双兼容导入（`isPersistedTaskNotificationEntryType`）落在同一行 → 两个导入都留；文件其余部分自动合并，双兼容的两处调用和产品数据目录常量都在原位

先试合并到上游最新（`849dd3885`）看过完整的冲突面：比这里多两处，都是「上游改、Orion 已删除」的社区运营文件（PR 自动分拣工作流及其测试）。

### 2.2 身份层清扫

这次只扫合并新增的行（`sync-tools/delta-brand-scan.mjs`，不区分大小写的 `cc[-_ ]?haha`，并按合并前的树给每个词找先例），共 19 处、8 种，全部按先例处理：

| 位置 | 处理 |
|---|---|
| `desktop/electron/services/tray.test.ts` 的两处断言 | 标签随实现改为 Orion Agent |
| `src/server/services/teamService.ts` 的两条新注释 | "reviewed cc-haha workers" → "reviewed Orion workers" |
| `desktop/src/stores/customThemeStore.ts` 新增的窗口间广播通道 `THEME_STATE_BROADCAST_CHANNEL` | `cc-haha-theme-state` → `orion-theme-state`。它是广播通道名而不是存储键，也不进旧键表（与上一份规格 2.3 的先例一致） |
| 安卓更新的存储键：实现里早已是 `orion.android-update`，上游新写的三个测试用了上游名 | 改测试 |
| 文档站 `site/src/lib/locale.test.js` 的示例域名 | 沿用本仓库测试里已有的 `docs.orion-agent.example` |

没有新增的 `CC_HAHA_*` 环境变量、存储键或出站地址。新增的网络调用只有钉钉 / Telegram 适配器给已有的附件下载加的超时，以及本地调用 `git`。遥测相关的桩没有变化。文档站首页只多了一段内联的路由修正脚本，没有新的外部资源。

### 2.3 回归修复

- **`desktop/electron/services/tray.ts`**：上游新的托盘测试（#2241）安装托盘时不传 `app`，而 Orion 这边从 v0.9.6 起一直把 `app` 作为必填参数（提示文字读的是 `app.name`）；上游自己改用了一个品牌常量。采用上游的形状：`app` 在两个托盘安装函数里都是可选参数，提示文字用 `PRODUCT_NAME`。打包后显示与原来相同，开发模式下不再显示「Electron」
- **一处更正**：上一份规格和 2026-12-19 的提交说明里写的「类型检查无错误」不成立——当时 `tsc` 因为参数问题直接退出，没有检查任何文件，是我读错了输出。那个修复本身由单元测试、本机复现和第三轮 CI 证实，并且现在已被上游的实现取代。仓库根目录没有安装 TypeScript 和 `bun-types`，`src/` 与 `scripts/` 没有本地类型检查可跑，它们的验证方式是跑测试

### 2.4 文档

两份 README 里「引擎当前同步到」一句：v0.9.6 → v0.9.6 及截至 2026-12-22 的上游修复。许可说明不变（仍是 1.0）。

## 3. 验证结论（Windows 本机）

基线是合并前的归档分支头 `cd9277190`（在 `E:\claude\ORIGIN\.baseline-ours-20261226` 的检出里跑）；需要判断是不是上游自己的问题时，再在纯上游 `69986084e` 的检出（`.baseline-upstream-20261226`）里跑。两个检出的 `node_modules` 都用目录联接指回主工作区，这次依赖清单没有变化。

| 项 | 结果 |
|---|---|
| `bun run check:policy` | 546 过 / 10 败 / 1 跳过。失败的 10 项与合并前（545 / 10 / 1）逐项相同，多出的 1 项通过是上游新带的测试 |
| `cd adapters && bun test` | 1,089 过 / 2 败。一个是基线就有的符号链接用例；另一个（企业微信的「越界项目提示」）在纯上游的检出上同样失败，同一个断言 |
| 手机端 | typecheck、lint 过；测试 1,587 过 / 13 败，失败清单与合并前（1,574 / 13）逐项相同 |
| 文档站 `npm --prefix site run build` / `check` | 退出码都是 0（文档检查 114 页；站点测试 48 过 / 1 跳过） |
| CLI 冒烟 | `bun run orion -- --version` → `999.0.0-local (Orion Agent)`（隔离的配置目录）；`orion server --help` 文案品牌正确 |
| 桌面端 `eslint` + `tsc --noEmit` | 过 |
| electron `tsc -p electron/tsconfig.json` | 修掉上面 `tray.ts` 的参数问题后过 |
| electron `bun test`（逐文件） | 72 个文件：67 个全过（1,033 项）。其余 5 个文件是本机已知的环境项：`appMode` / `pets` 的符号链接、`dataMigration` 的文件共享锁、`migrationPermissions` 的 ACL、`cloudflareTunnel` 的路径分隔符与其后的死循环。前 4 个文件和它们测的模块这次没有改动；`cloudflareTunnel` 在合并前后的表现逐项相同 |
| 桌面端 vitest（与改动相关的 246 个文件，Node 下运行） | 241 个文件通过、8 项失败：1 项是上面那个已知的路径分隔符用例，其余 7 项是并行时的 5 秒超时。单独重跑那 4 个文件全过（590 项） |
| 服务端（与改动相关的 215 个文件，按运行器同样的沙箱逐文件跑） | 3,496 过 / 104 败：185 个文件全过，30 个有失败或异常退出。逐个对照合并前的检出：25 个文件的失败用例集逐项相同（都是上一份规格 §4 里认定的环境项）；`conversations.test.ts` 是 Bun 1.4.3 自己在 Windows 上崩溃（没有汇总，退出码 3），合并前同样；`client.stdioCleanup.test.ts` 的 3 项失败来自工作区路径里的空格——把合并后的树检出到不带空格的路径上是 12 项全过。合并后还少了几处失败：`antigravityFileSnapshot.test.ts` 2 项（上游 #2192 修好的）、`cron-scheduler-launcher.test.ts` 1 项。`antigravity-acp.test.ts` 里有 3 个按真实时间计时的首字延迟用例在整文件连跑时偶发失败、单独跑总是通过——合并前的树重复跑也是一样的（各两遍里都有一遍挂 1 项），纯上游两遍都过；这次合并对 `antigravityConversation.ts` 只加了 10 行、不涉及计时，上游自己的 CI 在这个提交上也是通过的 |
| 端到端 `mock-session-message-handoff` | 本机驱动把结果回传那一轮放慢 800 毫秒，上游的 `waitForCollaborationTool` 下 2 次全过；框架自带的单元测试 53 项全过 |
| 持久化 | 这次没有改动持久化相关的文件，没有重跑 |
| 桌面端打包（含手机端 H5 导出）、macOS 与 Rust 车道 | 本机没有跑，交给 PR 的 CI |

## 4. 已知环境限制（非回归）

与上一份规格 §4 相同，不重复。

## 5. 后续事项

- **待 owner 决定：是否采用许可 1.1。** 采用的话再合并 `f24abcd1e` 及其后的 10 个提交（WhatsApp 默认授权目录、手机同步忽略已删除的团队评审会话、PR 自动分拣工作流的触发方式、拆分活动里的等待提示、分页提示、排队消息的草稿、Antigravity 测试的时序、启动前清理孤立的 sidecar 进程、IM 的越界项目提示、CLI 最后一轮对话丢失），许可文件原样采用上游的 1.1 文本；不采用就停在 1.0，等上游发 v0.9.7 后再议
- 上游发 v0.9.7 之后再看一次：那时许可问题会成为同步新版本的前提
- 上一份规格 §5 的其余事项不变：供应商预设里 7 家的推广链接、文档站首页截图、Google Fonts、`haha*OAuth` 内部模块名
