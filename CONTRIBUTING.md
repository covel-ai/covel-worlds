# Contributing

Publish a world in your own public GitHub repository and add **`covel-world` or `covel-worlds`** to its Topics (About → settings). Either topic joins the automatic directory; no registration PR or JSON entry is needed. Multiple world directories in one repository are supported.

Each package needs a valid `world.json` and the flat local files it references (`world.<lang>.md`, `lore.<lang>.json`, `plot.<lang>.json`, `items.<lang>.json`, optional cover/cast images, and optional paired `theme.json` + `theme.css`). Include localized `title` and `summary`, a SemVer `version`, `covel` compatibility range (e.g. `">=0.1.0-0"`), `license`, and either `extends` or `main` + `plugins`. The world ID defaults to the folder name. See the examples in `worlds/`. Give media and third-party content their own attribution and license. Only configured repositories receive the official designation.

Keep executable plugins in their own packages (or pair `plugin.json` + `index.ts` carefully). Never include credentials, personal exports, or unverifiable quality claims. Explain gameplay, plugins, installation, and limitations in the package README.

Before publishing, validate against a Covel 0.1+ checkout:

```sh
node /path/to/covel/cli/pack.ts check <path-to-world> --packs <parent-dir> --games :memory:
```

A directory entry alone does not certify content safety or compatibility. See [publishing](docs/publishing.md).

Collection is scheduled every six hours; large resumable runs and GitHub search indexing can take longer. Invalid metadata stays visible as pending with diagnostics. To leave, remove both topics; archived repositories are hidden by default. Report incorrect listings or content through [GitHub Issues](https://github.com/covel-ai/covel-worlds/issues).

For changes to this directory, use Node 26, `npm ci`, `npm run generate`, `npm test`, and `npm run build`. Shared collection/UI/service changes belong in the canonical kit in [covel-catalog](https://github.com/covel-ai/covel-catalog); consumers update by a pinned commit rather than editing vendor files. See [catalog operations](docs/catalog.md).
