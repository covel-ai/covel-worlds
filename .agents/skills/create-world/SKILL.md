---
name: create-world
description: Create or update a Covel 0.1+ world pack (`world.json`) in covel-worlds, validate with Covel's cli/pack.ts check, and verify catalog indexing.
---

# Create a Covel world

Build the requested world under `worlds/<id>/` (lowercase ASCII slug matching `/^[a-z0-9][a-z0-9_-]{0,63}$/`). Inspect `worlds/windpost/` for cargo and route mechanics and `worlds/aircheck/` for branching evidence and accessible local sound clips. Keep Covel's `docs/authors.md` and `docs/reference/plugins.md` as the single source of truth for official plugins, settings fields, visibility, secrets, semantic plugin order (`official.plot` → `official.time` → `official.watch` → `official.actors`), and localization.

## 1. Layout

```text
worlds/<id>/
├── world.json         # version, covel, license, title, summary, main, plugins, settings
├── world.en.md        # English setting prose
├── world.zh.md        # Chinese setting prose (optional additional languages)
├── lore.en.json       # optional localized data files referenced via `{ "file": { "en": "...", "zh": "..." } }`
├── lore.zh.json
├── theme.json         # optional paired theme pack (requires theme.css)
├── theme.css
├── plugin.json        # optional root game plugin with index.ts and texts/
├── plugins/<name>/    # additional independent plugins on bundle-aware clients
├── README.zh-CN.md
├── README.md
└── LICENSE
```

- Every referenced file (`cover`, `style`, `cast[].image`, and `{ "file": { "<lang>": "<filename>" } }` entries under `settings`) must be a flat filename in the world directory (no `/` or `..`, no symlinks).
- Include `version` (SemVer), `covel` (e.g. `">=0.1.0-0"`), `license` (SPDX), `tags`, `title` (`{ en, zh, ... }`), `summary` (`{ en, zh, ... }`), and either `extends` or `main` + `plugins`.
- Keep IDs, structure, numbers, and stage counts identical across every language file. Put spoilers only in hidden `official.plot` points (`tell`), never in lore, titles, or opening prose.

## 2. Validate

From this repository (Node 26):

```sh
npm ci
npm run generate
npm test
COVEL_DIR=/path/to/covel npm run check:covel
```

Review the examples before running the sandbox check. It uses a disposable profile for trust. For manual play, use a fresh temporary games database, inspect each discovered plugin, then trust it in that profile with the same `--packs` and `--games` flags as the play command. Test both languages. Verify that optional external sources stay offline until the player confirms the download. See [publishing](../../../docs/publishing.md) for root-only client semantics.

## 3. Publish

Publish in a public GitHub repository and add `covel-world` or `covel-worlds` to repository Topics. No directory PR is required; see [publishing](../../../docs/publishing.md).
