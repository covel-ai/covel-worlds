import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { examples } from "./check-worlds.mjs";
import { ending, letters, limit, routes, stations, weight } from "../worlds/windpost/routes.ts";
import { broadcast, deadline, evidence, incident, lines, needsCut, signOff, stories } from "../worlds/aircheck/broadcast.ts";

const file = (name) => new URL("../worlds/" + name, import.meta.url);
const json = async (name) => JSON.parse(await readFile(file(name), "utf8"));

test("the released client can start both worlds without optional downloads", async () => {
  const worlds = await examples();
  for (const [slug, root, children] of [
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
    for (const [id, source] of Object.entries(world.pluginSources)) {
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
