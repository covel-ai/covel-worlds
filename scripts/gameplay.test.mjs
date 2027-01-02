import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { examples } from "./check-worlds.mjs";
import { ending, letters, limit, routes, stations, weight } from "../worlds/windpost/routes.ts";
import { broadcast, deadline, evidence, incident, lines, needsCut, signOff, stories } from "../worlds/aircheck/broadcast.ts";
import {
  breakthroughReadiness,
  canForge,
  charterPrice,
  charterTrial,
  combatPower,
  compactEligible,
  compactTrial,
  dayInfo,
  decreeSpecs,
  endings,
  evaluateRivalPulse,
  forgeHeatCost,
  forgeRecipes,
  marketPrices,
  martialTrial,
  meditateGain,
  mineYield,
  places,
  rivalPulseElapsed,
  seasonLimit,
  starSandPrice,
} from "../worlds/cloudforge/season.ts";

const file = (name) => new URL("../worlds/" + name, import.meta.url);
const json = async (name) => JSON.parse(await readFile(file(name), "utf8"));

test("each world selects only its root plugin and needs no optional downloads", async () => {
  const worlds = await examples();
  for (const [slug, root, children] of [
    ["cloudforge", "hearth", []],
    ["aircheck", "console", ["delay", "relay", "switchboard"]],
    ["windpost", "dispatch", ["forecast", "lifeline", "postmarks"]],
  ]) {
    const world = await json(slug + "/world.json");
    const { plugins } = worlds.find(({ folder }) => folder === slug);
    assert.deepEqual(plugins.filter((p) => !p.nested).map((p) => p.id), [slug + "." + root]);
    assert.deepEqual(plugins.filter((p) => p.nested).map((p) => p.id).sort(), children.map((child) => slug + "." + child));
    assert.equal((await json(slug + "/plugin.json")).id, slug + "." + root);
    assert.deepEqual(world.plugins.filter((id) => !id.startsWith("official.")), [slug + "." + root]);
    for (const child of children) {
      const plugin = await json(slug + "/plugins/" + child + "/plugin.json");
      assert.equal(plugin.id, slug + "." + child);
      assert.ok(!world.plugins.includes(plugin.id));
    }
    for (const [id, source] of Object.entries(world.pluginSources ?? {})) {
      assert.ok(!world.plugins.includes(id));
      assert.match(source, /^covel-ai\/covel-plugins@[a-f0-9]{40}#examples\/[a-z-]+$/);
      assert.equal(id, "covel." + source.split("/").at(-1));
    }
  }
});

test("Windpost has a complete on-time route using only the Mule, ground fuel and the base weather", () => {
  // At each stop explore valid subsets of the waiting mail. Prune a branch when a deadline passes.
  const queue = [{ place: "roost", shift: 0, fuel: 7, hull: 4, stamps: 3, hold: [], signed: [] }];
  const seen = new Set();
  for (const run of queue) {
    const { place, shift, fuel, hull, stamps, hold, signed } = run;
    if (place === "roost" && signed.length === letters.length) {
      assert.equal(ending(place, hull, shift, signed, 0), "complete");
      return;
    }
    if (shift >= limit || letters.some((l) => l.due <= shift && !signed.includes(l.id))) continue;
    const key = JSON.stringify([place, shift, fuel, hull, stamps, hold.toSorted(), signed.toSorted()]);
    if (seen.has(key)) continue;
    seen.add(key);
    for (const l of letters) {
      if (l.from !== place || hold.includes(l.id) || signed.includes(l.id) || weight(hold) + l.weight > 4) continue;
      queue.push({ ...run, hold: [...hold, l.id] });
    }
    if (stamps >= 2 && fuel < 7) queue.push({ ...run, fuel: Math.min(7, fuel + 4), stamps: stamps - 2, shift: shift + 1 });
    for (const lane of routes(place, shift, false)) {
      if (hull <= lane.wear || fuel < lane.fuel) continue;
      const arrived = letters.filter((l) => l.to === lane.to && hold.includes(l.id));
      const ids = arrived.map((l) => l.id);
      queue.push({
        place: lane.to, shift: shift + 1, fuel: fuel - lane.fuel, hull: hull - lane.wear,
        stamps: stamps + weight(ids) + ids.length, hold: hold.filter((id) => !ids.includes(id)), signed: [...signed, ...ids],
      });
    }
  }
  assert.fail("No route delivers seven parcels and gets home before closure");
});

test("the forecast, alternate endings and every letter have consistent rules and bilingual copy", async () => {
  for (const port of stations) {
    assert.deepEqual(routes(port, limit, true), []);
    for (let shift = 0; shift < limit; shift++) {
      const basic = routes(port, shift, false);
      const lifted = routes(port, shift, true);
      assert.ok(basic.length);
      for (const [n, r] of lifted.entries()) {
        assert.equal(r.wear, 0);
        assert.equal(r.fuel, Math.max(1, basic[n].fuel - 1));
      }
    }
  }
  const ends = new Set();
  for (const id of ["grounded", "stranded", "rescue", "warning", "route", "quiet", "chain", "complete"]) {
    const cargo = { warning: ["log", "lens"], route: ["seed", "spool", "song"], chain: ["seed", "clapper", "spool", "log", "lens"],
      complete: letters.map((l) => l.id) }[id] ?? [];
    const result = ending(id === "stranded" ? "loom" : "roost", id === "grounded" ? 0 : 1, limit, cargo, id === "rescue" ? 2 : 0);
    assert.equal(result, id);
    ends.add(result);
  }
  for (const lang of ["en", "zh"]) {
    const copy = await json("windpost/texts/" + lang + "/texts.json");
    for (const { id } of letters) for (const k of ["mail", "load", "sent", "late"]) assert.ok(copy[k + "_" + id]);
    for (const id of ends) assert.ok(copy["end_" + id] && copy["epilogue_" + id]);
  }
});

test("radio answers need the right sources as well as a true claim, and the final minute is optional", async () => {
  for (const edition of ["east", "west"]) {
    let minutes = 0;
    for (let round = 0; round < 3; round++) {
      const story = incident(edition, round);
      const { pair, answer } = story;
      minutes += pair.length;
      assert.deepEqual(evidence([...pair].reverse()), [pair]);
      assert.equal(broadcast(story, pair, answer, true, false).verdict, "verified");
      for (const other of evidence(lines).filter((p) => p !== pair))
        assert.equal(broadcast(story, other, answer, true, false).verdict, "lucky");
      assert.equal(broadcast(story, pair, answer === "x" ? "y" : "x", false, false).verdict, "false");
      assert.equal(broadcast(story, pair, "hold", false, false).leak, false);
      assert.equal(broadcast(story, pair, answer, false, false).leak, needsCut(story, pair));
      assert.equal(broadcast(story, pair, answer, true, false).leak, false);
    }
    assert.equal(minutes, deadline - 1);
  }
  const clips = new Set(stories.flatMap((s) => s.sounds));
  for (const sound of clips) assert.ok((await stat(file("aircheck/" + sound + ".mp3"))).size > 0);
  for (const lang of ["en", "zh"]) {
    const copy = await json("aircheck/texts/" + lang + "/texts.json");
    for (const sound of clips) assert.ok(copy["sound_" + sound]);
    for (const { key } of stories) {
      for (const line of lines) for (const suffix of ["name", "hint", "tape", "detail"]) assert.ok(copy[[key, line, suffix].join("_")]);
      for (const suffix of ["title", "intro", "question", "x", "y", "proof", "right", "wrong", "held"]) assert.ok(copy[key + "_" + suffix]);
    }
  }
});

test("anonymity, editorial choices, volunteer relays and reach change the sign-off", () => {
  assert.equal(signOff(3, 0, 0, 3, 10, 2), "relay");
  assert.equal(signOff(3, 0, 0, 3, 10, 0), "city");
  assert.equal(signOff(3, 0, 0, 3, 7, 0), "archive");
  assert.equal(signOff(3, 0, 1, 3, 12, 0), "price");
  assert.equal(signOff(0, 2, 0, 2, -4, 0), "static");
  assert.equal(signOff(0, 0, 0, 0, 0, 0), "silence");
  assert.equal(signOff(1, 1, 0, 2, 2, 0), "correction");
  assert.equal(signOff(2, 0, 0, 2, 6, 0), "quiet");
  assert.equal(signOff(0, 0, 0, 2, 1, 0), "chance");
});

const placeholders = (text) => [...text.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();

test("Cloudforge matches single-plugin layout, ASCII source, prices, timings and spoiler-free copy", async () => {
  const world = await json("cloudforge/world.json");
  assert.equal(world.cover, "cover.webp");
  assert.equal(world.pluginSources, undefined);

  for (const mod of ["season.ts", "state.ts", "views.ts", "actions.ts", "index.ts"]) {
    const src = await readFile(file("cloudforge/" + mod), "utf8");
    assert.doesNotMatch(src, /[^\x00-\x7f]/, `non-ASCII character in cloudforge/${mod}`);
  }

  const en = await json("cloudforge/texts/en/texts.json");
  const zh = await json("cloudforge/texts/zh/texts.json");
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort());
  assert.equal(en.fact_secret, undefined, "secret fact belongs solely to official.plot");
  for (const key of Object.keys(en)) {
    assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `placeholder mismatch on ${key}`);
  }
  for (const place of places) {
    assert.ok(en["place_" + place] && en["cast_" + place] && en["back_" + place]);
    if (place !== "hearth") assert.ok(en["arrive_" + place] && en["advice_" + place]);
  }
  assert.ok(en.back_watch_humbled && zh.back_watch_humbled);
  for (const key of [
    "rel_lien",
    "ended_refresh",
    "crisis_pressure_open",
    "season_dusk_open",
    "status_decree",
    "status_collapsed",
    "status_forced",
    "status_trial_forced",
    "status_ended",
    "again",
  ]) {
    assert.ok(en[key] && zh[key], `missing bilingual key ${key}`);
  }
  assert.match(en.again, /Undo.*Fork.*new game/i);
  assert.match(zh.again, /撤销.*另存新档.*新开一局/);
  for (const end of endings) {
    assert.ok(en["end_" + end] && en["epilogue_" + end], `missing en ending copy for ${end}`);
    assert.ok(zh["end_" + end] && zh["epilogue_" + end], `missing zh ending copy for ${end}`);
  }

  for (const lang of ["en", "zh"]) {
    const start = await json(`cloudforge/items-start.${lang}.json`);
    const shop = await json(`cloudforge/items-shop.${lang}.json`);
    const clock = await json(`cloudforge/time-clock.${lang}.json`);
    const points = await json(`cloudforge/plot-points.${lang}.json`);
    assert.equal(start.find((i) => i.id === "iron")?.price, marketPrices.ironSell);
    assert.equal(start.find((i) => i.id === "lotus")?.price, marketPrices.lotusSell);
    assert.equal(shop.find((i) => i.id === "coal")?.price, marketPrices.coal);
    assert.equal(shop.find((i) => i.id === "dew_pill")?.price, marketPrices.dewPill);
    assert.equal(shop.find((i) => i.id === "frost_vest")?.price, marketPrices.frostVest);
    assert.equal(clock.months[0].days, seasonLimit);
    const secret = points.find((p) => p.id === "cinder-vein");
    assert.ok(secret && secret.tell && !secret.quest && !secret.goal);
    const verdict = points.find((p) => p.id === "tri-peak-verdict");
    assert.deepEqual(verdict?.cancels, ["first-forge", "disciple-oath", "golden-core"]);
  }
  const zhPoints = await json("cloudforge/plot-points.zh.json");
  const zhOath = zhPoints.find((p) => p.id === "disciple-oath");
  assert.ok(zhOath?.goal.includes(zh.trust_2) && !zhOath.goal.includes(zh.trust_3), "zh disciple-oath must reference trust_2");

  for (const fileName of [
    "cloudforge/world.en.md",
    "cloudforge/world.zh.md",
    "cloudforge/opening.en.md",
    "cloudforge/opening.zh.md",
    "cloudforge/README.md",
    "cloudforge/README.zh-CN.md",
    "cloudforge/lore-entries.en.json",
    "cloudforge/lore-entries.zh.json",
  ]) {
    const raw = await readFile(file(fileName), "utf8");
    assert.doesNotMatch(raw, /scorching dry|over-firing|\u67af\u71e5\u8fc7\u70ed|\u5e72\u67af\u8fc7\u70ed/i, `${fileName} leaked Cindercliff secret`);
  }
});

test("Cloudforge L1 rules cover decrees, forging, cultivation, trials and rival pulse jumps", () => {
  assert.equal(decreeSpecs.hearth.heat, 4);
  assert.equal(decreeSpecs.market.bonusStone, 6);
  assert.equal(decreeSpecs.inner.realm, 1);

  assert.deepEqual(rivalPulseElapsed, [2, 5, 8]);
  assert.deepEqual(dayInfo(0), { isWinterSeal: false, day: 1, remaining: 10 });
  assert.deepEqual(dayInfo(9), { isWinterSeal: false, day: 10, remaining: 1 });
  assert.deepEqual(dayInfo(10), { isWinterSeal: true, day: 10, remaining: 0 });

  assert.equal(forgeHeatCost(forgeRecipes.mist_sword, 1), 1);
  assert.equal(forgeHeatCost(forgeRecipes.mist_sword, 2), 0);
  assert.deepEqual(canForge(forgeRecipes.cloudforge_blade, 5, { iron: 2, lotus: 0, starSand: 0, emberCore: 1 }), { ok: true, usesEmberCore: true });
  assert.deepEqual(canForge(forgeRecipes.cloudforge_blade, 5, { iron: 2, lotus: 0, starSand: 2, emberCore: 0 }), { ok: true, usesEmberCore: false });
  assert.deepEqual(canForge(forgeRecipes.cloudforge_blade, 4, { iron: 2, lotus: 0, starSand: 2, emberCore: 1 }), { ok: false, usesEmberCore: false });

  assert.equal(meditateGain(1, false), 2);
  assert.equal(meditateGain(2, true), 4);
  assert.deepEqual(breakthroughReadiness(6, 2, false, 1), { base: 7, total: 9, usePill: true, clean: true });
  assert.deepEqual(breakthroughReadiness(8, 2, false, 1), { base: 9, total: 9, usePill: false, clean: true });
  assert.deepEqual(breakthroughReadiness(6, 0, false, 0), { base: 6, total: 6, usePill: false, clean: false });
  assert.deepEqual(mineYield(0, false), { iron: 2, vitalityCost: 1 });
  assert.deepEqual(mineYield(0, true), { iron: 2, vitalityCost: 0 });
  assert.deepEqual(mineYield(2, false), { iron: 3, vitalityCost: 0 });

  const baseSect = {
    decree: "hearth", realm: 2, qi: 6, vitality: 4, heat: 4, pressure: 2,
    trust: { shen: 2, su: 2, lin: 2 }, wardMended: true, linDebtPaid: true, linSpooked: false,
    gorgeCleared: true, guildCharter: true, parleyed: true, envoyBeaten: true,
    forged: ["cloudforge_blade"], trialOpen: true, ending: "",
  };
  const masterGear = { weaponPower: 5, armorPower: 2, hasMirror: true, hasSovereignBlade: true, hasFrostVest: true };
  assert.equal(combatPower(baseSect, masterGear), 15);
  assert.equal(martialTrial(baseSect, masterGear).outcome, "ascendant");
  assert.equal(martialTrial(baseSect, { ...masterGear, hasSovereignBlade: false, weaponPower: 3 }).outcome, "sovereign");
  assert.equal(martialTrial({ ...baseSect, realm: 0, pressure: 5, trust: { shen: 2, su: 0, lin: 0 } }, { weaponPower: 1, armorPower: 2, hasMirror: false, hasSovereignBlade: false, hasFrostVest: true }).outcome, "pyrrhic");
  assert.equal(martialTrial({ ...baseSect, realm: 0, vitality: 1, pressure: 6, trust: { shen: 0, su: 0, lin: 0 } }, { weaponPower: 1, armorPower: 0, hasMirror: false, hasSovereignBlade: false, hasFrostVest: false }).outcome, "annexed");

  assert.equal(charterTrial(baseSect, masterGear, true).outcome, "charter");
  assert.equal(charterTrial({ ...baseSect, guildCharter: false }, masterGear, true).outcome, "sovereign");
  assert.equal(compactEligible(baseSect, masterGear), true);
  assert.equal(compactEligible({ ...baseSect, parleyed: false }, masterGear), false);
  assert.equal(compactTrial(baseSect, true).outcome, "compact");
  assert.equal(compactTrial({ ...baseSect, realm: 0, heat: 2, guildCharter: false, trust: { shen: 1, su: 0, lin: 0 } }, false).outcome, "vassal");

  // Multi-day jump from Day 1 across Days 3, 6 and 9 triggers every scheduled pulse and Lin Qiu pressure in order.
  const jump = evaluateRivalPulse(
    { pressure: 4, wardMended: false, envoyBeaten: false, linDebtPaid: false, linSpooked: false, trust: { shen: 0, su: 0, lin: 0 }, gorgeCleared: false },
    8,
    [],
  );
  assert.deepEqual(jump.eventsSeen, [2, 5, 8]);
  assert.deepEqual(jump.notices, ["day3_stakes", "day6_squeeze", "lin_tempted", "day9_writ"]);
  assert.equal(jump.linSpooked, true);
  assert.equal(jump.pressure, 8);
  assert.equal(starSandPrice(jump.pressure), 4);
  assert.equal(charterPrice(jump.pressure), 6);

  // A jump can reach the forced Audit on Day 6. Day 9 must not report a fictitious increase.
  const crisis = { ...baseSect, pressure: 7, envoyBeaten: false };
  const forced = evaluateRivalPulse(crisis, 8, [2]);
  assert.deepEqual(forced.notices, ["day6_squeeze"]);
  assert.equal(forced.pressure, 8);
  assert.deepEqual(evaluateRivalPulse({ ...crisis, pressure: 8 }, 8, []).notices, []);

  // Warded Day 3 and defeated Han Lie on Day 9 block escalation.
  const calm = evaluateRivalPulse(
    { pressure: 1, wardMended: true, envoyBeaten: true, linDebtPaid: true, linSpooked: false, trust: { shen: 2, su: 2, lin: 2 }, gorgeCleared: true },
    8,
    [],
  );
  assert.deepEqual(calm.notices, ["day3_warded", "day6_rumor", "day9_humbled"]);
  assert.equal(calm.pressure, 2);
});
