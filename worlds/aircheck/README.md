# Seven Minutes on Air -demo

**English** · [简体中文](README.zh-CN.md)

> **Test build. This world, its rules and its bundled plugins may change at any time.**

Seven minutes of power. Three bulletins. One of two frequencies. The west side needs a shuttle and bread tickets. The east side needs reading lamps and a way to leave messages. In both editions someone would like to decide your last headline for you.

## Work the desk

1. Choose **88.4 West** or **103.2 East**. Look at all three line descriptions before picking up. Each call costs a minute. Read the transcript and background description or play the short sound sample. Replays in **Broadcast Console** are free.
2. Compare two lines and choose a finding. Listen for signs of independent evidence. A right answer on flimsy evidence gets less reach. You can retract a draft or leave the slot empty. With no minutes left you may still use the tapes already on the desk.
3. Check each caller's consent. A blank leader removes a name. The editing blade can do it once for free. Switch equipment in **Inventory**. The meter dates a tape, the headphones add listening notes and the cue lamp extends the audience of a correct broadcast.
4. Three decisions end the show. Your evidence, reach, errors, confidentiality and volunteer work decide between nine sign-offs. Try the other frequency for three different stories.

All six stories and eight of the endings work with the root plugin alone. There is no need to use a model, hear the sound or have network access to finish. Audio samples capture the surroundings. Both languages have full transcripts for the dialogue. Nothing plays until you press play. Each live call advances the clock by one minute; free conversation outside console actions uses the host's narrator and follows the studio clock's 20-turn pacing per minute.

## Installation

Install the world in **Settings → Install packs** and review each bundled plugin in **Permissions**. To install and inspect from the CLI, run these commands.

```sh
node cli/pack.ts install covel-ai/covel-worlds#worlds/aircheck
node cli/pack.ts list
```

Check the ids and contracts in `list`. Run `node cli/pack.ts trust <id>` for each version you approve. Covel `0.1.0-rc1` sees only the root plugin `aircheck.console`. Clients supporting `plugins/<folder>/` also discover the other plugins below. Downloading the world grants no permission to run code.

| Role | ID | What it does |
| --- | --- | --- |
| Broadcast Console | `aircheck.console` | Receive calls, compare sources, edit and broadcast |
| Switchboard | `aircheck.switchboard` | One free call per game, including at midnight |
| Seven-Second Delay | `aircheck.delay` | Arm the delay and use it to mask a caller without tape |
| Listener Network | `aircheck.relay` | Send volunteers between reports to repeat a verified story or collect more tape |

After consent, run `node cli/play.ts --demo --new --world aircheck --language en` or select the world in the web client. Use Read mode for the action buttons. On a phone, open the panel at the top right to access the plugins.

## Optional library plugins

**Loadout Rack** saves a listening set and an editing set. **Field Workshop** turns two tape offcuts into a blank leader at the cost of one minute. **Shift Bell** can signal your last minute. Waiting advances the same countdown.

Clients supporting `pluginSources` list missing add-ons. Review the source, confirm each download, grant separate consent in **Permissions**, then select the extra plugins when starting a game. On earlier clients, install them individually from the [directory](https://plugins.covel.cc/). You can finish without these downloads.

## Credits and license

The text, code and media in this package are distributed under [MIT](LICENSE). Cover and scene illustrations were generated for this world with OpenAI ImageGen. The four location sounds were generated for this world with OpenAI Sound, faded at the ends and encoded as MP3.
