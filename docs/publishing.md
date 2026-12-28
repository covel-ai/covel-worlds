# Publishing and updates / 发布与更新

A world directory contains `world.json` and the flat local files it references (`world.<lang>.md`, localized JSON data files, optional images, and optional paired `theme.json` + `theme.css`). Every referenced filename must stay inside the package directory without subdirectories or symlinks. No build or install scripts run during import.

世界包目录包含 `world.json` 及它引用的同级本地文件（`world.<lang>.md`、多语言 JSON 数据、可选图片与成对的 `theme.json` + `theme.css`）。所有引用文件都必须位于世界目录内部，不能越出目录或使用符号链接。导入时不会执行任何构建或安装脚本。

Each world has its own SemVer `version`, independent of Covel. Indexed directory entries expose `key`, `github`, `ref`, and `path` so Covel's **Settings → Packs** and `node cli/pack.ts install` can install from a GitHub spec (`owner/repo[@ref][#subpath]`), the live catalog API (`https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`), a self-hosted static `catalog.json`, or a local ZIP (`<world-id>.zip`, up to 500 files, 10 MiB per file, 25 MiB unpacked, 20 MiB compressed).

每个世界独立维护 SemVer `version`。已索引条目附带 `key`、`github`、`ref` 与 `path`，供 Covel 的 **设置 → 扩展包** 或 `node cli/pack.ts install` 通过 GitHub 路径（`owner/repo[@ref][#subpath]`）、在线目录 API（`https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`）、自托管 `catalog.json` 或本地 ZIP（`<world-id>.zip`，上限 500 文件、单文件 10 MiB、解压 25 MiB、压缩包 20 MiB）安装。

Check for updates in **Settings → Packs**. Files with local edits are protected from unintended overwrite; updates swap the package directory atomically and roll back on failure while preserving saved games.

可在 **设置 → 扩展包** 检查更新；本地修改会受到保护，更新过程原子替换目录并在失败时自动回滚，不会损坏既有存档。

For complete validation, run `node /path/to/covel/cli/pack.ts check <path-to-world> --packs <parent-dir> --games :memory:` (or `COVEL_DIR=/path/to/covel npm run check:covel` in this repository). It validates manifests, plugin settings, translations, references, and runs an opening turn in every declared language.
