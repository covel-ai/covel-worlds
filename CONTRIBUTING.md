# Contributing

Publish a world in your own public GitHub repository and add **`covel-world` or `covel-worlds`** to its Topics (About → settings). Either topic joins the automatic directory; no registration PR or JSON entry is needed. Multiple world directories in one repository are supported.

Each package needs a valid `world.json` and the flat local files it references (`world.<lang>.md`, `lore.<lang>.json`, `plot.<lang>.json`, `items.<lang>.json`, optional cover/cast images, and optional paired `theme.json` + `theme.css`). Include localized `title` and `summary`, a SemVer `version`, `covel` compatibility range (e.g. `">=0.1.0-0"`), `license`, and either `extends` or `main` + `plugins`. The world ID defaults to the folder name. See the examples in `worlds/`. Give media and third-party content their own attribution and license. Only configured repositories receive the official designation.

A root `plugin.json` and `index.ts` can carry the central mechanic. Additional plugins can live under `plugins/<name>/` on clients with bundle support. Give each a distinct id, its own translations and entry point. Keep child worlds out of the archive. Explain optional downloads, gameplay and limitations in the package README. Keep credentials, personal exports and unverifiable claims out of packages.

For pure data, run `node cli/pack.ts check <world-folder> --packs <parent-dir> --games :memory:` in a Covel checkout. For code, use a temporary games file and review each plugin before running `node cli/pack.ts trust <id>` with the same `--packs` and `--games` options. For reviewed examples in this repository, run `COVEL_DIR=/path/to/covel npm run check:covel`. Its grants expire with the temporary profile.

A directory entry alone does not certify content safety or compatibility. See [publishing](docs/publishing.md).

Collection is scheduled every six hours; large resumable runs and GitHub search indexing can take longer. Invalid metadata stays visible as pending with diagnostics. To leave, remove both topics; archived repositories are hidden by default. Report incorrect listings or content through [GitHub Issues](https://github.com/covel-ai/covel-worlds/issues).

For changes to this directory, use Node 26, `npm ci`, `npm run generate`, `npm test`, and `npm run build`. Shared collection/UI/service changes belong in the canonical kit in [covel-catalog](https://github.com/covel-ai/covel-catalog); consumers update by a pinned commit rather than editing vendor files. See [catalog operations](docs/catalog.md).
