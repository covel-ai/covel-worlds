---
name: create-world
description: Create or update a Covel world package and its directory entry, including localized lore, plugin selection and world-data sources. Use for world authoring and publishing in covel-worlds.
---

# Create a Covel world

Build the requested world under `worlds/<unique-id>/`. Read the compact `worlds/lantern-island` example first; use `worlds/clockwork-market` when the world includes structured v2 `content/*.yaml` records and localized content overlays. Scale lore and data to the requested experience.

Field tables, data contracts and the plugin catalogue are **not copied into this skill**. Query them from a Covel checkout of the version you target (`git clone https://github.com/ackness/covel`, check out the release tag, `pnpm install`), so this skill does not go stale when the framework changes. The current examples target Covel World Content v2 (`schemaVersion: 2`).

## 1. Ask the target Covel what a world can contain

In the Covel checkout:

```bash
pnpm describe:authoring          # files of a world package, data targets, plugin catalogue
pnpm describe:authoring --json   # the same, machine-readable
```

It lists every kind of content a world can preload, the plugin that receives it, its contract ID, visibility (`content/` public or `hidden/` private), `readMode` (`seed` or `readonly`), translatable paths, a valid example, and each plugin's ID, contracts and `pluginSettings`. Use only the plugin IDs, contracts and settings it prints; add `--plugins <dir>` to scan community plugins too. Authoritative references in that checkout: `docs/reference/schema/world-manifest.md`, `docs/reference/world-data.md`, `docs/reference/world-installation.md`.

## 2. Select gameplay and plugins

- Pick a built-in pack in `plugins` using `pack:<id>`: `traditional-story`, `dialogue-mode`, `low-cost`, or `narrative-only`. Worlds cannot define custom packs.
- Choose preloaded data types that match the concept; preloaded files infer unique qualifying receivers automatically, so do not redundantly list data plugins in `plugins`. Write `plugin:<id>` only when a plugin has no seeded data or you need to disambiguate among multiple candidates.
- The first `pack:` entry selects the initial pack, and subsequent `pack:` entries become alternatives; redundant duplicate references are rejected. Omitting `plugins` uses Covel's core defaults. Use `contract:<name>@<version>` for capability requests without hardcoding a specific plugin ID.
- Use `pluginPitch` (`label`, `description`, `reason`) only when overriding public card text; by default, Covel derives it from `name`, `summary`, and `tags`.
- For visual-novel worlds, set `defaultViewMode: stage`; portraits and scene backgrounds remain progressive enhancements.

## 3. Write the package

```
worlds/<id>/
├── world.yaml                  # schemaVersion: 2 manifest in defaultLocale only
├── WORLD.md                    # player-visible public lore in defaultLocale
├── narrator.md                 # optional narrator-only guidance & secrets (never shown to players)
├── content/
│   ├── dimensions.yaml         # world.dimensions@1 public records (with optional transitions / x-format)
│   └── *.yaml                  # public record lists: { contract, key, order?, value }
├── hidden/
│   └── *.yaml                  # optional hidden record lists (e.g. story.events@1, character.secrets@1)
├── assets/
│   └── manifest.yaml           # optional unified asset catalog referenced by assetId
├── locales/<locale>/
│   ├── world.yaml              # optional translated display text
│   ├── WORLD.md                # full lore in another language edition
│   ├── narrator.md             # optional translated narrator prose
│   ├── content/*.yaml          # optional translated public record overlays
│   └── hidden/*.yaml           # optional translated hidden record overlays
├── README.md
└── LICENSE
```

- Start `world.yaml` with `# yaml-language-server: $schema=https://raw.githubusercontent.com/ackness/covel/main/packages/shared/schemas/world-manifest.schema.json` and declare `schemaVersion: 2`, `name`, `version`, `summary`, and `defaultLocale`.
- Do **not** write obsolete `supportedLocales`, `pluginPolicy`, or `worldData`. Omit `id` in `world.yaml` (Covel derives the ID from the folder name).
- **One language per file.** Root files hold only `defaultLocale` text. Never write inline maps (`name: { en-US: ..., zh-CN: ... }`); Covel rejects them (`inline-locale-map`). Add other editions under `locales/<locale>/` (`locales/zh-CN/world.yaml`, `locales/zh-CN/WORLD.md`, `locales/zh-CN/content/*.yaml`), using full BCP 47 tags (`zh-CN`, not `zh` or `en`). Locale overlays may only override translatable fields, never structural enums or logic keys.
- **Record lists by visibility:** Put public records (`world.dimensions@1`, `world.lorebook@1`, `world.flow@1`, `quests@1`, `characters@1`, `world.conditions@1`, etc.) in `content/*.yaml` and hidden records (`story.events@1`, `character.secrets@1`, etc.) in `hidden/*.yaml`. Each item carries `contract`, `key`, optional `order`, and `value` (`value.id` must match `key` when present).
- Keep narrator-only spoilers and director guidance in `narrator.md` (and `locales/<locale>/narrator.md`) rather than inline `<!-- narrator-only -->` comments in `WORLD.md`.
- Optional metadata: `tags`, `author` (`name`, `url`, `about`, `links`), `license`, `homepage` (`https` URLs only; never invent attribution), `cover` (path under `assets/` indexed in `assets/manifest.yaml`), `accentColor`, `themeMusic` (path under `assets/` indexed in `assets/manifest.yaml`).
- Keep all IDs (`worlds/<id>/`, record `key`s, `assetId`s) lowercase kebab-case ASCII and keep every file path inside the world directory without symlinks, executable plugin code, or credentials. Document media licenses.

## 4. Register the world

Publish the package in a public repository and add either `covel-world` or `covel-worlds` to its GitHub Topics. The directory discovers both and reads `world.yaml`, file-derived language editions, and package paths automatically. No registration JSON or README table is required. Only configured Covel repositories receive the official designation; a package cannot declare itself official. Document compatibility evidence in the package README.

## 5. Validate

In this repository, use Node 26: `npm ci` once, then `npm run generate` and `npm test` (offline catalog, shared contracts, and layout checks).

Against the target Covel checkout (real manifest, lore, plugin IDs, contracts, translations, and per-record data validation):

```bash
pnpm validate:world --strict /path/to/covel-worlds/worlds/<id>
```

Or validate every official world in this repo from here with:

```bash
COVEL_DIR=/path/to/covel npm run check:covel
```

Fix every error and review any warnings. Report plainly which checks did not run, such as a live play session.

Follow [publishing and updates](../../../docs/publishing.md) for versions, release refs, and edited-world handling.
