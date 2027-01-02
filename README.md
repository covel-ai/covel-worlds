# Covel Worlds

Official world examples and an automatically collected community directory for [Covel](https://github.com/ackness/covel) (`>=0.1.0-rc1`).

<!-- languages:start -->
**English** · [简体中文](README.zh-CN.md)
<!-- languages:end -->

## Install

In Covel, open **Settings → Install packs**, paste `covel-ai/covel-worlds#worlds/windpost` (or query the live catalog API `https://api.covel.cc/v1/catalog?kind=worlds&status=indexed&limit=100`), preview the package, and confirm installation—or run from the CLI:

```sh
node cli/pack.ts install covel-ai/covel-worlds --subpath worlds/windpost
node cli/pack.ts list
```

You can also install from the live catalog API (`--entry <id-or-key>`) or import a ZIP containing `world.json` at its root (`<world-id>.zip`). Worlds contain story content, settings, and optional theme/media assets; any external plugins require explicit consent before running. Read [publishing and updates](docs/publishing.md).

## Directory

[Browse worlds](https://worlds.covel.cc/) · [Browse plugins](https://plugins.covel.cc/)

Add **`covel-world` or `covel-worlds`** to the Topics in your public repository's About section. Either topic is sufficient; both are deduplicated. The collector reads `world.json` and its localized fields/files, supports multiple worlds per repository, and runs every six hours, on main-branch pushes, or manually.

Repositories without valid `world.json` metadata remain visible as pending entries. Archived repositories are filterable. Removing both topics removes a community repository unless it is a migration seed. Public visibility and moderation rules always apply.

> **These three worlds and their bundled plugins are test builds. Content and rules may change at any time.**

| World | First decision | More to discover |
| --- | --- | --- |
| [Cloudforge Ridge -demo](worlds/cloudforge/README.md) | Spend the ten days before the winter seal cultivating, forging or winning witnesses. | Five mountain sites, three disciples, a rival hall and eight verdicts. |
| [Windpost -demo](worlds/windpost/README.md) | Choose a plane and load mail for five peaks before a storm. | Seven letters, optional rescue flights, four illustrated destinations and eight endings. |
| [Seven Minutes on Air -demo](worlds/aircheck/README.md) | Choose a frequency and decide whose call gets a minute of airtime. | Two shifts, eighteen call transcripts, four playable sound clues and nine sign-offs. |

All three games have fixed openings and can be finished using the action buttons without a model. After installing, review each plugin under **Settings → Permissions**. Covel `0.1.0-rc1` recognizes the root plugin and runs the core game. Clients with bundle support also discover three crew plugins each for Windpost and Seven Minutes on Air. Cloudforge Ridge needs only its root plugin. Separate library add-ons are optional. Confirm each download and its execution permissions independently.

The older example worlds have been retired. Keep their files for existing saves.

## Contribute

Worlds stay in their authors' repositories. No registration PR is needed; see [CONTRIBUTING.md](CONTRIBUTING.md) for the `world.json` metadata and Topics requirements.

Use Node 26 and `npm ci`. `npm run generate` produces an offline catalog from the examples; `npm run collect` queries GitHub. `npm test` checks the shared kit and world adapter, `COVEL_DIR=/path/to/covel npm run check:covel` validates every example against Covel's `cli/pack.ts check`, and `npm run build` builds the site. See [catalog operations](docs/catalog.md) for API configuration, deployment, and shared-code upgrades.

Run `COVEL_DIR=/path/to/covel npm run test:showcase` to play all eight Cloudforge endings through the sandbox using the choices offered to the player. The test uses an isolated profile and the demo model.

The worlds and plugins directories consume the same versioned catalog kit, UI, and service protocols. [Shared specification](vendor/catalog-kit/SPEC.md) · [World authoring skill](.agents/skills/create-world/SKILL.md).
