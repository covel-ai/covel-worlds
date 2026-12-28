# Publishing and updates / 发布与更新

A world directory contains `world.json` and the flat local files it references (`world.<lang>.md`, localized JSON data files, optional images, and optional paired `theme.json` + `theme.css`). Every referenced filename must stay inside the package directory without subdirectories or symlinks. No build or install scripts run during import.

世界包目录包含 `world.json` 及它引用的同级本地文件（`world.<lang>.md`、多语言 JSON 数据、可选图片与成对的 `theme.json` + `theme.css`）。所有引用文件都必须位于世界目录内部，不能越出目录或使用符号链接。导入时不会执行任何构建或安装脚本。

Each world has its own SemVer `version`, independent of Covel. Indexed directory entries expose `key`, `github`, `ref`, and `path` so Covel's **Settings → Install packs** and `node cli/pack.ts install` can install from a GitHub spec (`owner/repo[@ref][#subpath]`), the live catalog API (`https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`), a self-hosted static `catalog.json`, or a local ZIP (`<world-id>.zip`, up to 500 files, 10 MiB per file, 25 MiB unpacked, 20 MiB compressed).

每个世界独立维护 SemVer `version`。已索引条目附带 `key`、`github`、`ref` 与 `path`，供 Covel 的 **设置 → 安装扩展包** 或 `node cli/pack.ts install` 通过 GitHub 路径（`owner/repo[@ref][#subpath]`）、在线目录 API（`https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`）、自托管 `catalog.json` 或本地 ZIP（`<world-id>.zip`，上限 500 文件、单文件 10 MiB、解压 25 MiB、压缩包 20 MiB）安装。

Check for updates in **Settings → Install packs**. Files with local edits are protected from unintended overwrite; updates swap the package directory atomically and roll back on failure while preserving saved games.

可在 **设置 → 安装扩展包** 检查更新；本地修改会受到保护，更新过程原子替换目录并在失败时自动回滚，不会损坏既有存档。

## Plugins in a world / 世界中的插件

A world may include a root `plugin.json`, `index.ts` and `texts/`. For a multi-plugin client, put each additional plugin in `plugins/<folder>/` with its own manifest, entry and texts. Only the root may contain `world.json`. Additional plugins are automatically included in the starting selection on supporting clients. To keep the main game playable on `0.1.0-rc1`, list only the root plugin and built-ins in `world.json.plugins` and use optional contracts for crew interactions. Players still review every plugin before it runs.

世界根目录可带 `plugin.json`、`index.ts` 和 `texts/`。支持随包多插件的客户端还会把 `plugins/<目录名>/` 中每个独立插件加入该世界的默认开局组合。每个子插件都要有清单、入口和翻译文件，只有根目录能放 `world.json`。若要在 `0.1.0-rc1` 中也能玩核心内容，请只把根插件和内置插件列入 `world.json.plugins`，并通过可选契约与子插件通信。每个插件运行前仍需玩家授权。

`pluginSources` can map plugin ids to pinned GitHub sources such as `covel-ai/covel-plugins@<commit>#examples/shift-bell`. On clients with this feature, an id also present in `plugins` is required. Other sources are optional. The player confirms each external download before any network request, then grants separate execution consent. Earlier clients can install add-ons individually.

`pluginSources` 可以将插件 ID 指向固定提交的 GitHub 来源，例如 `covel-ai/covel-plugins@<commit>#examples/shift-bell`。支持此功能的客户端会把同时列在 `plugins` 中的项标为必需，其他来源标为可选。玩家确认后才会发起外部下载，运行还需单独授权。早期客户端可以手动安装单个插件。

Run `COVEL_DIR=/path/to/covel npm run check:covel` only after reviewing the examples. The checker validates archive layouts and grants temporary test permissions to bundled plugins recognized by that checkout. It runs one turn per language without downloading add-ons.

请先审查示例，再运行 `COVEL_DIR=/path/to/covel npm run check:covel`。检查器验证压缩包结构，仅为指定客户端能识别的随包插件临时授权，逐种语言试跑一回合，不会下载外部扩展。
