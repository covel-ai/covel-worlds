// Runs real QuickJS sandbox playthroughs for worlds/cloudforge against a local Covel checkout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { endings } from "../worlds/cloudforge/season.ts";
import { worldsRoot } from "./check-worlds.mjs";

const covel = process.env.COVEL_DIR ? path.resolve(process.env.COVEL_DIR) : "";
if (!covel || !existsSync(path.join(covel, "cli/pack.ts"))) {
  console.error("Set COVEL_DIR to a Covel 0.1+ checkout with dependencies installed.");
  process.exit(2);
}

const covelImport = (rel) => import(pathToFileURL(path.join(covel, rel)).href);
const [{ z }, kernelMod, factsMod, valuesMod, timeMod, demoMod, memoryMod, sqliteMod, packsMod, pluginsMod, programMod] =
  await Promise.all([
    covelImport("node_modules/zod/index.js"),
    covelImport("kernel/index.ts"),
    covelImport("contracts/facts.ts"),
    covelImport("contracts/values.ts"),
    covelImport("contracts/time.ts"),
    covelImport("plugins/model-demo/index.ts"),
    covelImport("plugins/storage-memory/index.ts"),
    covelImport("plugins/storage-sqlite/index.ts"),
    covelImport("cli/packs.ts"),
    covelImport("cli/plugins.ts"),
    covelImport("cli/program.ts"),
  ]);

const { createKernel, defineContract, definePlugin, every } = kernelMod;
const { facts } = factsMod;
const { readValues, values } = valuesMod;
const { time } = timeMod;
const { modelDemo } = demoMod;
const { storageMemory } = memoryMod;
const { storageSqlite } = sqliteMod;
const { findPacks } = packsMod;
const { loadPlugins } = pluginsMod;
const { forkGame, loadWorld } = programMod;

const worldDir = path.join(worldsRoot, "cloudforge");
const profile = mkdtempSync(path.join(tmpdir(), "covel-cloudforge-quickjs-"));
const gamesFile = path.join(profile, "games.db");

// Disposable host helper to read facts, read values, and simulate multi-day time skips cleanly.
const probeContract = defineContract("cloudforge-probe@1", {
  scope: "host",
  methods: {
    facts: { input: z.null(), output: z.record(z.string(), z.string()), effect: "write", callers: ["player"] },
    vals: { input: z.null(), output: z.record(z.string(), z.union([z.number(), z.string()])), effect: "read", callers: ["player"] },
    skipDays: { input: z.strictObject({ parts: z.int().min(1) }), output: z.null(), effect: "write", callers: ["player"] },
  },
});

const probePlugin = definePlugin({
  id: "official.cloudforge-probe",
  scope: "host",
  uses: { facts: every(facts), providers: every(values), time },
}).provide(probeContract, {
  async facts(_, ctx) {
    const merged = {};
    for (const provider of ctx.use.facts) Object.assign(merged, await provider.tell({ before: "", news: "" }));
    return merged;
  },
  async vals(_, ctx) {
    return Object.fromEntries(await readValues(ctx.use.providers));
  },
  async skipDays({ parts }, ctx) {
    await ctx.use.time.skip({ parts });
    return null;
  },
});

function renderAllSteps(game) {
  for (const step of game.steps()) {
    for (const shown of step.shows) {
      game.render(shown, "en");
      game.render(shown, "zh");
    }
  }
}

async function offeredChoices(game) {
  const views = await game.views();
  for (const v of views) {
    game.render(v, "en");
    game.render(v, "zh");
  }
  return views
    .flatMap(({ block }) => (block.type === "choices" ? block.options : []))
    .filter((o) => o.call === "cloudforge@1/act");
}

const offeredActions = async (game) => (await offeredChoices(game)).map((o) => o.input.action);
const repeat = (action, count) => Array(count).fill(action);

async function click(game, action) {
  const opts = await offeredChoices(game);
  const found = opts.find((o) => o.input?.action === action);
  assert.ok(found, `Action "${action}" not offered. Available: ${opts.map((o) => o.input.action).join(", ")}`);
  const res = await game.call(found.call, found.input);
  assert.ok(res.ok, `Action "${action}" failed: ${res.ok ? "" : res.error.message}`);
  return res;
}

async function playRoute(game, actions) {
  for (const action of actions) await click(game, action);
}

async function chat(game, turns, forbidden) {
  for (let i = 0; i < turns; i++) {
    const result = await game.call("main@1/respond", { text: `Exchange ${i + 1}: checking the bellows.` });
    assert.ok(result.ok, result.error?.message);
    if (forbidden) assert.doesNotMatch(lastStepTexts(game).join("\n"), forbidden);
  }
}

async function undo(game) {
  const result = await game.call(kernelMod.kernel.name + "/undo", null);
  assert.ok(result.ok, result.error?.message);
}

const seasonGoals = (facts) => Object.keys(facts).filter((key) => key.startsWith("plot/goal/")).sort();

async function relation(game, from, to) {
  const { edges } = (await game.call("relations@1/list", null)).value;
  const edge = edges.find((e) => (e.from === from && e.to === to) || (e.from === to && e.to === from));
  assert.ok(edge, `Missing relation between ${from} and ${to}`);
  return edge;
}

async function readFacts(game) {
  const before = game.steps().length;
  const res = await game.call("cloudforge-probe@1/facts", null);
  assert.ok(res.ok, res.ok ? "" : res.error.message);
  if (game.steps().length > before) await undo(game);
  return res.value;
}

async function readVals(game) {
  const res = await game.call("cloudforge-probe@1/vals", null);
  assert.ok(res.ok, res.ok ? "" : res.error.message);
  return res.value;
}

function lastStepCards(game, lang = "en") {
  return game.steps().at(-1).shows
    .filter((s) => s.block.type === "card")
    .map((s) => game.render(s, lang));
}

function lastStepTexts(game, lang = "en") {
  return game.steps().at(-1).shows
    .filter((s) => s.block.type === "text")
    .map((s) => game.render(s, lang).text);
}

try {
  execFileSync(
    process.execPath,
    ["cli/pack.ts", "trust", "cloudforge.hearth", "--packs", worldsRoot, "--games", gamesFile],
    { cwd: covel, encoding: "utf8", input: "yes\n" },
  );

  const packs = findPacks({ packs: worldsRoot });
  // Load only the reviewed world and the built-ins it declares.
  const used = new Set(packs.worlds.get("cloudforge").plugins);
  const selected = new Map([...packs.plugins].filter(([id]) => used.has(id)));
  const { plugins, texts } = await loadPlugins({ ...packs, plugins: selected }, gamesFile);
  for (const entry of selected.values()) {
    assert.equal(entry.problem, undefined, `Plugin load problem on ${entry.id}: ${entry.problem}`);
  }

  let modelCalls = 0;
  async function startGame(id, language = "en") {
    modelCalls = 0;
    const { start } = await loadWorld(worldDir, language, []);
    const kernel = createKernel({
      plugins: [storageMemory(), modelDemo(() => modelCalls++), probePlugin, ...plugins],
      texts,
    });
    const game = await kernel.create({ id, ...start });
    const resumed = await game.resume();
    assert.ok(resumed.ok, resumed.ok ? "" : resumed.error.message);
    return game;
  }

  const reachedEndings = new Set();
  const titleToEnding = {
    "Ascendant Cloudforge": "ascendant",
    "The Twin-Furnace Compact": "compact",
    "Charter of the Three Peaks": "charter",
    "Sovereign Flame": "sovereign",
    "Embers Against the Gale": "pyrrhic",
    "Branch Hall Under Cindercliff": "vassal",
    "The Extinguished Hearth": "annexed",
    "Banked Embers in the Mist": "banked",
  };

  async function recordEnding(game, expected) {
    assert.equal(modelCalls, 0, "The offered choices must settle without model calls");
    const cardEn = lastStepCards(game, "en").at(-1);
    assert.ok(cardEn, `Expected ending card for ${expected}`);
    assert.equal(titleToEnding[cardEn.title], expected, `Expected ending ${expected}, got "${cardEn.title}"`);
    assert.match(cardEn.rows.at(-1).value, /keep talking/i);
    const scene = (await game.call("scene@1/current", null)).value;
    const cast = scene.present.map((actor) => actor.id);
    if (expected === "annexed") assert.deepEqual(cast, ["yan-mo"]);
    if (["ascendant", "sovereign", "pyrrhic"].includes(expected)) {
      assert.ok(!cast.includes("yan-mo"), "the elder left after the verdict");
      assert.ok(cast.includes("shen-yan"), "the disciples stayed");
    }
    reachedEndings.add(expected);
    renderAllSteps(game);
  }

  // 1. Ascendant Cloudforge (en): forging, plot reward once, Golden Core, Han Lie duel + humbled watch return.
  {
    const g = await startGame("ascendant-en", "en");
    await playRoute(g, ["decree.hearth", "forge.mist_sword"]);
    const bag = (await g.call("items@1/list", null)).value;
    assert.equal(bag.find((i) => i.id === "coal")?.count, 1, "first-forge reward must grant 1 Spirit Coal");
    assert.ok(bag.some((i) => i.name === "Mist-Quenched Sword" && i.equipped));

    await playRoute(g, [
      "go.terrace", "mend_ward", "meditate",
      "go.market", "buy.dew_pill",
      "go.terrace", "breakthrough",
      "go.watch", "duel_envoy",
      "go.gorge", "mine",
      "go.watch",
    ]);
    assert.match(lastStepTexts(g, "en").join(" "), /withdrawn from the bridgehead/i, "returning to watch after duel should not show stale Han Lie guard text");

    await playRoute(g, ["go.hearth", "stoke", "forge.cloudforge_blade", "open_trial", "trial.martial"]);
    await recordEnding(g, "ascendant");
    const endFacts = await readFacts(g);
    assert.match(endFacts["cloudforge/state"], /Ascendant Cloudforge/);
    assert.ok((await g.call("main@1/respond", { text: "Shen Yan, watch the dawn over Cloudforge Ridge." })).ok);
    console.log("PASS 1: ascendant (en)");
  }

  // 2. Charter of the Three Peaks (zh): trade, safe mining, patrol, Guild Charter, mirror, trial.back defer.
  {
    const g = await startGame("charter-zh", "zh");
    await playRoute(g, [
      "decree.market",
      "go.market", "buy.frost_vest", "buy.star_sand", "sell.iron",
      "go.terrace", "mend_ward",
      "go.gorge", "mine", "patrol",
      "go.market", "guild_charter",
      "go.hearth", "stoke",
      "go.gorge", "forage",
      "go.hearth", "forge.cloud_mirror",
      "open_trial", "trial.back", "open_trial", "trial.charter",
    ]);
    await recordEnding(g, "charter");
    const rels = (await g.call("relations@1/list", null)).value;
    assert.ok(rels.edges.some((e) => (e.from === "gu-xuan" || e.to === "gu-xuan") && e.attitude === "ally"));
    console.log("PASS 2: charter (zh) + trial.back");
  }

  // 3. Twin-Furnace Compact + Undo -> Branch Hall (vassal) + single secret owner + conflict guards.
  {
    const g = await startGame("compact-undo", "en");
    await click(g, "decree.inner");

    const pre = await readFacts(g);
    assert.equal(pre["plot/cinder-vein"], undefined);
    assert.equal(pre["cloudforge/secret"], undefined);
    assert.equal(pre["cloudforge/verdict"], undefined);

    const opts = await offeredChoices(g);
    const sample = opts[0].input;
    const badCost = await g.call("cloudforge@1/act", { action: "forge.mist_sword", revision: sample.revision, at: sample.at });
    assert.equal(badCost.ok, false);
    assert.equal(badCost.error.code, "conflict");
    const badRev = await g.call("cloudforge@1/act", { action: "stoke", revision: 999, at: sample.at });
    assert.equal(badRev.ok, false);
    assert.equal(badRev.error.code, "conflict");

    await playRoute(g, ["go.terrace", "mend_ward", "meditate", "breakthrough", "go.watch", "parley"]);
    const post = await readFacts(g);
    assert.match(post["plot/cinder-vein"] ?? "", /scorching dry/i);
    assert.equal(post["cloudforge/secret"], undefined, "secret must not be duplicated outside official.plot");

    await playRoute(g, ["go.gorge", "aid_lin", "patrol", "go.hearth", "stoke", "stoke", "open_trial", "trial.compact"]);
    await recordEnding(g, "compact");

    await undo(g);
    await click(g, "vassal_pact");
    await recordEnding(g, "vassal");
    console.log("PASS 3: compact + undo -> vassal + single secret owner + conflict guards");
  }

  // 4. Sovereign Flame (offered actions only, no Sovereign Blade / Golden Core).
  {
    const g = await startGame("sovereign-en", "en");
    await playRoute(g, [
      "decree.hearth",
      "forge.mist_sword",
      "go.market", "buy.frost_vest",
      "go.terrace", "mend_ward", "meditate",
      "go.hearth", ...repeat("stoke", 4),
      "open_trial", "trial.martial",
    ]);
    await recordEnding(g, "sovereign");
    console.log("PASS 4: sovereign (en)");
  }

  // 5. Pyrrhic Stand (just shy of full threshold).
  {
    const g = await startGame("pyrrhic-en", "en");
    await playRoute(g, [
      "decree.market",
      "go.market", "buy.frost_vest",
      "go.hearth", ...repeat("stoke", 7),
      "open_trial", "trial.martial",
    ]);
    await recordEnding(g, "pyrrhic");
    console.log("PASS 5: pyrrhic (en)");
  }

  // 6. Direct Vassal surrender at Cindercliff Watch.
  {
    const g = await startGame("vassal-watch", "en");
    assert.match((await readFacts(g))["cloudforge/state"], /Awaiting opening decree/);
    await playRoute(g, ["decree.market", "go.watch"]);
    const goals = seasonGoals(await readFacts(g));
    assert.equal(goals.length, 4);
    await click(g, "vassal_pact");
    await recordEnding(g, "vassal");
    const facts = await readFacts(g);
    assert.match(facts["cloudforge/state"], /Season concluded — Branch Hall Under Cindercliff/);
    assert.deepEqual(seasonGoals(facts), []);
    await undo(g);
    assert.deepEqual(seasonGoals(await readFacts(g)), goals);
    console.log("PASS 6: vassal direct at watch (en)");
  }

  // 7. Extinguished Hearth via forced Winter Seal after Day 10.
  {
    const g = await startGame("annexed-en", "en");
    await click(g, "decree.market");
    for (let day = 0; day < 10; day++) {
      const actions = await offeredActions(g);
      if (actions.includes("open_trial") && !actions.includes("stoke")) break;
      await click(g, "stoke");
    }
    const duskVals = await readVals(g);
    assert.equal(duskVals.elapsed, 10);
    await playRoute(g, ["open_trial", "trial.charter"]);
    await recordEnding(g, "annexed");
    console.log("PASS 7: annexed at forced Winter Seal (en)");
  }

  // 8. Banked Embers + direct official.items shop + consumables (coal, brew_pill, use_pill, rest).
  {
    const g = await startGame("banked-en", "en");
    await playRoute(g, ["decree.hearth", "go.market"]);
    assert.ok((await g.call("items@1/buy", { name: "coal", count: 1 })).ok);
    await playRoute(g, [
      "go.hearth", "use_coal",
      "go.gorge", "forage",
      "go.terrace", "brew_pill",
      "go.gorge", "mine", "use_pill", "mine", "rest",
      ...repeat("mine", 4),
    ]);
    assert.deepEqual(await offeredActions(g), ["seal_hearth"]);
    assert.match((await readFacts(g))["cloudforge/state"], /Meridians collapsed/i);
    const cards = (await g.views()).filter((v) => v.plugin === "cloudforge.hearth" && v.block.type === "card");
    assert.ok(cards.every((v) => g.render(v, "en").title !== "Tri-Peak Audit Readiness"));
    await click(g, "seal_hearth");
    await recordEnding(g, "banked");
    const scene = (await g.call("scene@1/current", null)).value;
    assert.equal(scene.place, "hearth");
    assert.deepEqual(scene.present.map((p) => p.id), ["shen-yan", "su-qinghe", "lin-qiu"]);
    const rival = await relation(g, "cloudforge", "cindercliff");
    assert.equal(rival.label, "Winter lien posted");
    assert.deepEqual(seasonGoals(await readFacts(g)), []);
    await undo(g);
    assert.equal((await g.call("scene@1/current", null)).value.place, "gorge");
    console.log("PASS 8: banked + direct shop + consumables (en)");
  }

  // 9. Passage-driven time advance (6 free narrative turns) + rollback + multi-day time jump.
  {
    const g = await startGame("passage-time", "en");
    await playRoute(g, ["decree.hearth", "stoke"]); // elapsed = 1 (Day 2), pressure = 2
    assert.equal((await readVals(g)).elapsed, 1);
    assert.equal((await readVals(g)).sectPressure, 2);

    // Six free narrative exchanges advance official.time from elapsed 1 -> 2 (Calendar Day 3).
    await chat(g, 6);
    const afterSix = await readVals(g);
    assert.equal(afterSix.elapsed, 2, "6 narrative turns should advance elapsed to 2 (Day 3)");
    assert.equal(afterSix.sectPressure, 3, "Day 3 rival stakes must fire immediately on passage-driven time tick");
    assert.match(lastStepTexts(g, "en").join(" "), /Day 3.*boundary stakes/i);

    // Undo the 6th narrative exchange: both clock and rival pulse roll back cleanly.
    await undo(g);
    const afterUndo = await readVals(g);
    assert.equal(afterUndo.elapsed, 1);
    assert.equal(afterUndo.sectPressure, 2);

    // Multi-day jump (elapsed 1 -> 8) must trigger Days 3, 6 and 9 in chronological order without skipping.
    assert.ok((await g.call("cloudforge-probe@1/skipDays", { parts: 7 })).ok);
    const afterJump = await readVals(g);
    assert.equal(afterJump.elapsed, 8);
    assert.equal(afterJump.sectPressure, 5, "Days 3 (+1), 6 (+1) and 9 (+1) should all apply across a multi-day jump");
    const jumpText = lastStepTexts(g, "en").join("\n");
    assert.match(jumpText, /Day 3/);
    assert.match(jumpText, /Day 6/);
    assert.match(jumpText, /Day 9/);
    renderAllSteps(g);
    console.log("PASS 9: passage-driven time advance, undo rollback, and multi-day jump");
  }

  // 10. Authoritative scene sync on external scene@1/move + rollback.
  {
    const g = await startGame("external-scene", "en");
    await click(g, "decree.market");
    const staleHearth = (await offeredChoices(g)).find((o) => o.input.action === "stoke");
    assert.ok(staleHearth);

    // External move directly to market via official.scene.
    assert.ok((await g.call("scene@1/move", { place: "market", present: ["gu-xuan"] })).ok);
    const staleAttempt = await g.call(staleHearth.call, staleHearth.input);
    assert.equal(staleAttempt.ok, false);
    assert.equal(staleAttempt.error.code, "conflict");

    const marketOpts = await offeredActions(g);
    assert.ok(marketOpts.includes("guild_charter"), "market actions must reflect official.scene immediately");
    assert.ok(marketOpts.includes("go.hearth"), "go.hearth must be offered while at market");
    assert.ok(!marketOpts.includes("go.market"), "go.market must not be offered while already at market");
    assert.ok((await g.call("items@1/buy", { name: "coal", count: 1 })).ok, "shop must be open at market");

    // Undo market buy and external scene@1/move: returns cleanly to hearth.
    await undo(g);
    await undo(g);
    const backOpts = await offeredActions(g);
    assert.ok(backOpts.includes("stoke"));
    assert.ok(!backOpts.includes("go.hearth"));
    renderAllSteps(g);
    console.log("PASS 10: authoritative official.scene sync + rollback");
  }

  // 11. Final-day (Day 10, elapsed = 9) qualifying forge scores before Winter Seal deadline once, with clean rollback.
  {
    const g = await startGame("final-day-forge", "en");
    // Starts with 2 iron, heat 4; mending the ward clears pressure before 8 stokes reach Day 10 (elapsed 9).
    await playRoute(g, ["decree.hearth", "go.terrace", "mend_ward", "go.hearth", ...repeat("stoke", 8)]);
    assert.equal((await readVals(g)).elapsed, 9);
    assert.equal((await readVals(g)).sectForged, 0);

    // Forge first artifact on Day 10: must complete first-forge BEFORE elapsed hits 10 and grant exactly 1 Spirit Coal.
    await click(g, "forge.mist_sword");
    const vals = await readVals(g);
    assert.equal(vals.elapsed, 10, "Day 10 forge should finish into Winter Seal (elapsed 10)");
    assert.equal(vals.sectForged, 1);
    const bag = (await g.call("items@1/list", null)).value;
    assert.equal(bag.find((i) => i.id === "coal")?.count, 1, "Day 10 qualifying forge must earn first-forge Spirit Coal once before deadline");
    const texts10 = lastStepTexts(g, "en").join("\n");
    assert.match(texts10, /Winter Seal/i);
    assert.doesNotMatch(texts10, /expired.*Forge your first spirit artifact/i);
    assert.deepEqual(await offeredActions(g), ["open_trial"]);

    // Undo rolls back Day 10 forge, plot reward, and Winter Seal transition cleanly.
    await undo(g);
    assert.equal((await readVals(g)).elapsed, 9);
    assert.equal((await readVals(g)).sectForged, 0);
    const bagAfterUndo = (await g.call("items@1/list", null)).value;
    assert.equal(bagAfterUndo.find((i) => i.id === "coal"), undefined);
    renderAllSteps(g);
    console.log("PASS 11: Day 10 final-day qualifying action before deadline + single reward + rollback");
  }

  // 12. Keep the original verdict while another save takes a different route.
  {
    async function withDatabase(play) {
      const storage = storageSqlite(path.join(profile, "branch.db"));
      try {
        const kernel = createKernel({ plugins: [storage, modelDemo(() => modelCalls++), probePlugin, ...plugins], texts });
        return await play(kernel);
      } finally {
        await storage.close();
      }
    }

    modelCalls = 0;
    const { original, fork } = await withDatabase(async (kernel) => {
      const { start } = await loadWorld(worldDir, "en", []);
      const g = await kernel.create({ id: "orig-compact", ...start });
      assert.ok((await g.resume()).ok);
      await playRoute(g, [
        "decree.inner", "go.terrace", "mend_ward", "meditate", "breakthrough",
        "go.watch", "parley", "go.gorge", "aid_lin", "go.hearth", ...repeat("stoke", 3), "open_trial",
      ]);
      const step = g.steps().at(-1).seq;
      await click(g, "trial.compact");
      await recordEnding(g, "compact");
      const original = { id: g.id, steps: await kernel.save(g.id) };

      const { game: f } = await forkGame(kernel, packs, g.id, { step });
      const day = (await readVals(f)).elapsed;
      await click(f, "trial.back");
      assert.equal((await readVals(f)).elapsed, day, "deferring the trial must cost no days");
      const scene = (await f.call("scene@1/current", null)).value;
      assert.deepEqual(scene.present.map((p) => p.id), ["shen-yan"]);
      await playRoute(f, ["go.gorge", "mine", "go.hearth", "forge.mist_sword", "open_trial", "trial.martial"]);
      await recordEnding(f, "sovereign");
      return { original, fork: { id: f.id, steps: await kernel.save(f.id) } };
    });

    await withDatabase(async (kernel) => {
      for (const [snapshot, title] of [[original, "The Twin-Furnace Compact"], [fork, "Sovereign Flame"]]) {
        const g = await kernel.open(snapshot.id);
        assert.deepEqual(await kernel.save(g.id), snapshot.steps);
        assert.deepEqual(await offeredChoices(g), []);
        const card = (await g.views()).find((v) => v.plugin === "cloudforge.hearth");
        assert.equal(g.render(card, "en").title, title);
      }

      const g = await kernel.open(original.id);
      const verdict = lastStepCards(g).at(-1);
      const facts = await readFacts(g);
      assert.match(facts["cloudforge/state"], /Season concluded — The Twin-Furnace Compact/);
      assert.deepEqual(seasonGoals(facts), []);
      assert.equal(facts["cloudforge/verdict"], verdict.text);
      const stale = await g.call("cloudforge@1/act", { action: "stoke", revision: 0, at: 7 });
      assert.equal(stale.error.code, "conflict");
      assert.match(stale.error.message, /already concluded/i);
      const { sectPressure } = await readVals(g);
      await chat(g, 18, /Deadline passed|Rival Pressure|Winter Seal arrives/i);
      const after = await readVals(g);
      assert.equal(after.elapsed, 10, "epilogue dialogue still advances the clock");
      assert.equal(after.sectPressure, sectPressure);

      const f = await kernel.open(fork.id);
      await undo(f);
      const cast = (await f.call("scene@1/current", null)).value.present;
      assert.ok(cast.some((actor) => actor.id === "yan-mo"));
      assert.equal((await readFacts(f))["cloudforge/verdict"], undefined);
      const restored = await offeredActions(f);
      assert.ok(restored.includes("trial.martial") && restored.includes("trial.compact"));
      renderAllSteps(g);
      renderAllSteps(f);
    });
    console.log("PASS 12: independent SQLite saves, non-combat Compact, epilogue and undo");
  }

  // 13. A voluntary Audit becomes mandatory if free dialogue reaches Winter Seal.
  {
    const g = await startGame("open-trial-dusk");
    await playRoute(g, ["decree.market", ...repeat("stoke", 7), "open_trial"]);
    const canDefer = async () => (await offeredActions(g)).includes("trial.back");
    assert.ok(await canDefer());
    await chat(g, 18);
    const notice = lastStepTexts(g).join("\n");
    assert.match(notice, /can no longer be deferred/i);
    assert.doesNotMatch(notice, /convene the Tri-Peak Crucible Audit/i);
    assert.equal(await canDefer(), false);
    assert.match((await readFacts(g))["cloudforge/state"], /cannot be deferred/i);
    renderAllSteps(g);
    console.log("PASS 13: winter arrives during an open Audit");
  }

  // 14. Law & Covenants can secure independence without patrol or combat.
  {
    const g = await startGame("noncombat-law");
    await playRoute(g, [
      "decree.market", "go.market", "guild_charter", "buy.star_sand", "go.terrace", "mend_ward",
      "go.gorge", "forage", "go.hearth", "stoke", "forge.cloud_mirror", "stoke", "stoke",
      "open_trial", "trial.charter",
    ]);
    await recordEnding(g, "sovereign");
    const lin = await relation(g, "master", "lin-qiu");
    assert.equal(lin.label, "Steadfast pillar");
    assert.doesNotMatch(lin.note, /freed from debt/i);
    console.log("PASS 14: non-combat Law & Covenants");
  }

  // 15. A duel pushes pressure to 8 just before the Day 6 event.
  {
    const g = await startGame("pressure-cap");
    await playRoute(g, ["decree.market", "go.watch", "duel_envoy", "duel_envoy", "rest", "duel_envoy", "duel_envoy"]);
    const notices = lastStepTexts(g).join("\n");
    assert.match(notices, /Rival Pressure peaks at 8/i);
    assert.doesNotMatch(notices, /Day 6 .*Rival Pressure \+1/i);
    assert.deepEqual(await offeredActions(g), ["open_trial"]);
    assert.match((await readFacts(g))["cloudforge/state"], /Audit forced/i);
    renderAllSteps(g);
    console.log("PASS 15: pressure cap on Day 6");
  }

  // 16. Exhaustion before a scheduled event stops escalation even with medicine in the bag.
  {
    const g = await startGame("collapse-day-five");
    await playRoute(g, ["decree.market", "go.gorge", ...repeat("mine", 4)]);
    assert.deepEqual(await offeredActions(g), ["seal_hearth"]);
    const before = await readVals(g);
    await chat(g, 6, /Rival Pressure \+1/i);
    const after = await readVals(g);
    assert.equal(after.elapsed, 5);
    assert.equal(after.sectPressure, before.sectPressure);
    renderAllSteps(g);
    console.log("PASS 16: no Day 6 escalation while collapsed");
  }

  assert.deepEqual([...reachedEndings].sort(), [...endings].sort());
  console.log(`ALL ${reachedEndings.size} ENDINGS AND 16 QUICKJS SANDBOX SCENARIOS PASSED`);
} finally {
  rmSync(profile, { recursive: true, force: true });
}
