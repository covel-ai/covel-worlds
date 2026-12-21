# Publishing and updates / 发布与更新

A world directory contains `world.yaml` (`schemaVersion: 2`), `WORLD.md` in the world's `defaultLocale`, optional `narrator.md`, structured records under `content/*.yaml` (public) and `hidden/*.yaml` (hidden), and unified media under `assets/` with `assets/manifest.yaml`. Each file holds one language: other editions live under `locales/<locale>/` (`locales/<locale>/world.yaml`, `locales/<locale>/WORLD.md`, `locales/<locale>/narrator.md`, `locales/<locale>/content/*.yaml`, `locales/<locale>/hidden/*.yaml`) using full BCP 47 locale tags such as `zh-CN` (never bare language codes like `en`). All paths remain inside the package. No build/install scripts run during import.

世界包目录包含 `world.yaml`（`schemaVersion: 2`）、`defaultLocale` 语言的 `WORLD.md`、可选的 `narrator.md`、结构化记录（公开 `content/*.yaml`、隐藏 `hidden/*.yaml`）以及 `assets/` 下的统一媒体与 `assets/manifest.yaml`。每个文件只写一种语言，其他语言版本放在 `locales/<locale>/` 下对应相对路径，使用完整 BCP 47 标签（如 `zh-CN`，勿使用 `en`）。路径不可越出包目录。导入时不会执行构建或安装脚本。

Each world has its own version, independent of Covel. Branch installs track that branch; repository URLs track the default branch. Tags/commits are pinned. To choose another tag, paste the same repository and world directory with a new ref, for example `https://github.com/covel-ai/covel-worlds/tree/lantern-island%2Fv1.0.0/worlds/lantern-island` after publishing that tag. This is a URL example, not an existing release.

每个世界独立版本化。分支安装跟踪分支，仓库链接跟踪默认分支；标签和 commit 固定版本。切换版本需提供同一仓库、同一目录的新 ref 链接。

Check updates in Settings → Packages. Compare versions, commits and changed files; consent stages an update for backend restart. Files with local changes and worlds edited in Covel are protected from replacement. Export and resolve changes first. Update application publishes a new immutable world revision while preserving existing sessions pinned to their original revision; to test a new revision mid-play, fork an independent Trial-R2 session from a snapshot. A failed file promotion restores the previous package; this does not undo gameplay or data migrations.

在设置中检查更新，查看版本、commit 与文件变化，确认后将在后端重启时应用。本地修改的文件及在 Covel 中编辑过的世界会阻止覆盖，请先导出并处理修改。更新会发布新的不可变世界修订，现有会话继续固定在原修订上；如需中途试跑新修订，可从存档快照分叉独立的 Trial-R2 试跑会话。文件替换失败可恢复旧包，不代表可以撤销玩法或数据迁移。

For complete validation, run `pnpm validate:world --strict <path-to-world>` in a Covel checkout of the targeted release; it checks the manifest, lore, visibility boundaries, plugin IDs, contracts, translations, assets and every data record. This repository's checks validate registry consistency and the shipped examples' portable v2 file layout; they do not replace gameplay verification or compatibility tests. Record test evidence in PRs, not promotional descriptions.
