---
name: create-world
description: Create or update a Covel 0.1+ world pack (`world.json`) in covel-worlds, validate with Covel's cli/pack.ts check, and verify catalog indexing.
---

# Create a Covel world

Build the requested world under `worlds/<id>/` (lowercase ASCII slug matching `/^[a-z0-9][a-z0-9_-]{0,63}$/`). Inspect `worlds/lantern-island/` for a minimal bilingual world and `worlds/clockwork-market/` for a world with localized `official.lore` entries. Keep Covel's `docs/authors.md` as the single source of truth for official plugins, settings fields, visibility, secrets, and localization.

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

And play one trial turn with fixed answers in each language (using `--games :memory:` so user saves are untouched):

```sh
node /path/to/covel/cli/play.ts --demo --new --world worlds/<id> --packs worlds --games :memory: --language en
node /path/to/covel/cli/play.ts --demo --new --world worlds/<id> --packs worlds --games :memory: --language zh
```

## 3. Publish

Publish in a public GitHub repository and add `covel-world` or `covel-worlds` to repository Topics. No directory PR is required; see [publishing](../../../docs/publishing.md).
