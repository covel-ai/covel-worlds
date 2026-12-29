# Windpost -demo

**English** · [简体中文](README.zh-CN.md)

> **Test build. This world, its rules and its bundled plugins may change at any time.**

Seven pieces of mail are waiting on five peaks. The pollen tin has two shifts to reach Glass Orchard. The bronze clapper takes up two slots. The storm chart is still on the other side of the ridge. Which promise will you keep first?

## Fly a route

1. Choose the **Swift** for extra fuel or the **Mule** for more cargo and a stronger frame. Load parcels before taking off. At their origin you can put them back for free from **Flight Desk**.
2. Each flight costs one shift. The controls show fuel and damage before you commit. A sound landing delivers all mail for the stop automatically. An on-time delivery pays its weight plus one stamp. Late mail still has a reader.
3. Three on-time receipts keep the line open. Visit all four outposts to find the return mail. In **Flight Desk**, check the deadlines, wait for a better forecast or pay two stamps to fix two hull points. A ground refuel restores up to four fuel. Each ground service takes one shift. A patch or flask from your bag costs no time.
4. Return to Roost by shift 12 and close the run. Returning early leaves the option to fly again. Zero hull forces a landing before delivery. You can also shelter away from home. Try undoing the last step to explore a different outcome.

Eight endings include one for the rescue crew. The main route, seven letters, weather, art, receipts, repairs and seven endings work with just the root plugin. You can finish offline with the action buttons. Free conversation uses the host's narrator and may advance time.

## Installation

Install the world in **Settings → Install packs** and review each bundled plugin in **Permissions**. To install and inspect from the CLI, run these commands.

```sh
node cli/pack.ts install covel-ai/covel-worlds#worlds/windpost
node cli/pack.ts list
```

Check the ids and contracts in `list`. Run `node cli/pack.ts trust <id>` for each version you approve. Covel `0.1.0-rc1` sees only the root plugin `windpost.dispatch`. Clients supporting `plugins/<folder>/` also discover the other plugins below. Downloading the world grants no permission to run code.

| Role | ID | What it does |
| --- | --- | --- |
| Flight Desk | `windpost.dispatch` | Loads, flights, delivery, repairs, receipts and endings |
| Wind Reader | `windpost.forecast` | Forecast three shifts and pin a chart to reduce fuel and avoid damage twice |
| Jump Seat | `windpost.lifeline` | Reserve a slot at the quarry or observatory to take someone home |
| Postmark Album | `windpost.postmarks` | Reveal a promise across four stamps and earn a fuel flask |

After consent, run `node cli/play.ts --demo --new --world windpost --language en` or select the world in the web client. Use Read mode for the action buttons. On a phone, open the panel at the top right to access the plugins.

## Optional library plugins

**Field Workshop** turns silk into a patch or silk and oil into reserve fuel. **Supply Guard** protects the ingredients you set aside. **Courier Board** adds two station-specific trades for those same materials. **Shift Bell** can remind you of a deadline. Crafting and waiting use the same twelve shifts as flying.

Clients supporting `pluginSources` list missing add-ons. Review the source, confirm each download, grant separate consent in **Permissions**, then select the extra plugins when starting a game. On earlier clients, install them individually from the [directory](https://plugins.covel.cc/). You can finish without these downloads.

## Credits and license

The text, code and media in this package are distributed under [MIT](LICENSE). Cover and scene illustrations were generated for this world with OpenAI ImageGen.
