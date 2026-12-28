import { z } from "zod";
import { defineContract, definePlugin, every, fail, view, type BlockInput, type Ctx } from "#kernel";
import { activity, requireUnlocked } from "#contracts/activity";
import { changes } from "#contracts/changes";
import { facts } from "#contracts/facts";
import { items } from "#contracts/items";
import { relations } from "#contracts/relations";
import { scene } from "#contracts/scene";
import { time } from "#contracts/time";
import { values } from "#contracts/values";
import { broadcast, deadline, evidence, incident, lines, needsCut, signOff, type Story } from "./broadcast.ts";

const desk = defineContract("aircheck-desk@1", {
  methods: {
    read: {
      input: z.null(), effect: "read", callers: ["plugin", "player"],
      output: z.strictObject({
        edition: z.string(), round: z.int(), elapsed: z.int(), available: z.array(z.string()), screened: z.boolean(),
        bulletins: z.int(), verified: z.int(), errors: z.int(), leaks: z.int(), reach: z.int(), ending: z.string(),
      }),
    },
    screen: {
      input: z.strictObject({ round: z.int(), line: z.string() }),
      output: z.null(), effect: "write", callers: ["plugin"],
    },
  },
});

const delay = defineContract("aircheck-delay@1", {
  methods: {
    armed: { input: z.null(), output: z.boolean(), effect: "read", callers: ["plugin"] },
    cut: { input: z.null(), output: z.null(), effect: "write", callers: ["plugin"] },
  },
});

const audience = defineContract("aircheck-audience@1", {
  methods: {
    respond: {
      input: z.strictObject({
        story: z.string(), verdict: z.enum(["verified", "lucky", "false", "held"]), leak: z.boolean(),
      }),
      output: z.null(), effect: "write", callers: ["plugin"],
    },
    helped: { input: z.null(), output: z.int(), effect: "read", callers: ["plugin"] },
  },
});

const recipe = z.strictObject({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(60),
  materials: z.array(z.strictObject({
    id: z.string().trim().min(1).max(60), name: z.string().min(1).max(60), count: z.int().min(1).max(999),
  })).min(1).max(8),
  yield: z.int().min(1).max(999),
  place: z.string().min(1).optional(),
  station: z.string().min(1).optional(),
});

const blueprints = defineContract("field-recipes@1", {
  methods: {
    list: { input: z.null(), output: z.array(recipe), effect: "read", callers: ["plugin"] },
  },
});

const consoleActions = defineContract("aircheck@1", {
  methods: {
    act: {
      input: z.strictObject({ action: z.string(), revision: z.int(), at: z.int() }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

const uses = {
  locks: every(activity), time, items, scene, relations, listeners: every(changes),
  delays: every(delay), audience: every(audience),
};
const settings = z.strictObject({ west: z.string(), east: z.string(), dawn: z.string() });
const cue = z.strictObject({
  edition: z.enum(["none", "west", "east"]), round: z.int(), revision: z.int(),
  heard: z.array(z.string()), pair: z.string(), claim: z.string(), screened: z.boolean(), razor: z.boolean(),
  verified: z.int(), errors: z.int(), leaks: z.int(), bulletins: z.int(), reach: z.int(),
  log: z.array(z.strictObject({ story: z.string(), claim: z.string(), verdict: z.string(), leak: z.boolean() })),
  ending: z.string(),
});
const state = { cue: cue.default({
  edition: "none", round: 0, revision: 0, heard: [], pair: "", claim: "", screened: false, razor: false,
  verified: 0, errors: 0, leaks: 0, bulletins: 0, reach: 0, log: [], ending: "",
}) };
type C = Ctx<typeof uses, typeof state, typeof settings>;
type Cue = z.infer<typeof cue>;
const scores = (s: Cue) => ({ radioReports: s.bulletins, radioProof: s.verified, radioErrors: s.errors, radioLeaks: s.leaks, radioRounds: s.round });
const caller = (ctx: C, story: Story, line: string) => ctx.t(story.key + "_" + line + "_name");
const sound = (story: Story, line: string) => story.sounds[lines.indexOf(line)]!;
const available = (s: Cue) => s.edition === "none" || s.ending || s.pair || s.claim ? [] : lines.filter((id) => !s.heard.includes(id));
const needsPrivacy = (s: Cue, story: Story) => s.claim !== "hold" && needsCut(story, s.pair);

function clip(ctx: C, story: Story, line: string): BlockInput {
  const cue = sound(story, line);
  const title = caller(ctx, story, line);
  // The host resolves the image using the installed folder name, including a custom ZIP slug.
  const owner = ctx.settings.dawn.split("/")[0];
  return {
    type: "card", title, text: { key: story.key + "_" + line + "_tape" },
    media: { kind: "audio", src: owner + "/" + cue + ".mp3", title: { key: "sound_" + cue } },
    rows: [
      { name: { key: "background" }, value: { key: "sound_" + cue } },
      { name: { key: "credit" }, value: { key: story.privateLines.includes(line) ? "private" : "public" } },
    ],
  };
}

async function hear(ctx: C, s: Cue, line: string, offAir: boolean) {
  const clock = await ctx.use.time.now(null);
  if (!available(s).includes(line) || (offAir && s.screened) || (!offAir && clock.elapsed >= deadline))
    throw fail("conflict", ctx.t("refresh"));
  s.heard.push(line);
  if (offAir) s.screened = true;
  else await ctx.use.time.skip({ to: clock.parts[(clock.parts.indexOf(clock.part) + 1) % clock.parts.length]! });
  await ctx.show(clip(ctx, incident(s.edition, s.round), line));
}

async function segment(ctx: C, s: Cue) {
  const story = incident(s.edition, s.round);
  await ctx.use.scene.move({ place: "desk" + s.round, present: ["producer"] });
  await ctx.show({
    type: "card", title: { key: story.key + "_title" }, text: { key: story.key + "_intro" },
    ...(s.round === 0 && s.edition !== "none" && { image: ctx.settings[s.edition] }),
    rows: lines.map((id) => ({ name: caller(ctx, story, id), value: { key: story.key + "_" + id + "_hint" } })),
  });
}

async function ready(ctx: C) {
  const s = await ctx.state.get("cue");
  const story = incident(s.edition, Math.min(2, s.round));
  const { elapsed: at } = await ctx.use.time.now(null);
  const bag = await ctx.use.items.list(null);
  const equipped = (id: string) => bag.some((i) => i.id === id && i.equipped);
  const tape = bag.find((i) => i.id === "leader")?.count ?? 0;
  const razor = !s.razor && equipped("razor");
  const lamp = equipped("lamp");
  const meter = equipped("meter"), cans = equipped("cans");
  const delay = ctx.use.delays[0];
  const armed = delay && await delay.armed(null);
  const choices: { action: string; label: string }[] = [];
  const add = (action: string, label: string) => choices.push({ action, label });
  if (!s.ending) {
    if (s.edition === "none") {
      add("west", ctx.t("west"));
      add("east", ctx.t("east"));
    } else if (s.claim) {
      if (s.claim === "hold") add("silence", ctx.t("silence"));
      else {
        const sensitive = needsPrivacy(s, story);
        if (sensitive && (tape || razor)) add(razor ? "blade" : "splice", ctx.t(razor ? "blade" : "splice"));
        const mode = !sensitive ? "live" : armed ? "safe" : "risk";
        add(mode, ctx.t(mode));
      }
      add("back", ctx.t("back"));
    } else if (s.pair) {
      for (const id of ["x", "y"]) add("say." + id, ctx.t(story.key + "_" + id));
      add("hold", ctx.t("hold"));
      add("reset", ctx.t("compare_again"));
    } else {
      if (at < deadline) for (const line of available(s)) add("hear." + line, ctx.t("hear", { name: caller(ctx, story, line) }));
      for (const pair of evidence(s.heard)) add("pair." + pair, ctx.t("compare", { pair: pair.toUpperCase() }));
      add("hold", ctx.t("hold"));
    }
  }
  return { s, story, choices, at, tape, razor, lamp, meter, cans, armed, delay };
}

async function transmit(ctx: C, info: Awaited<ReturnType<typeof ready>>, action: string) {
  const { s, story, lamp, razor, armed, delay } = info;
  const edited = action === "blade" || action === "splice";
  const automatic = Boolean(action === "safe" && armed && needsPrivacy(s, story));
  if (automatic) await delay!.cut(null);
  if (edited) {
    if (razor) s.razor = true;
    else await ctx.use.items.lose({ id: "leader", count: 1 });
  }
  const impact = broadcast(story, s.pair, s.claim, edited || automatic, lamp);
  const { verdict, leak } = impact;
  if (verdict !== "held") s.bulletins++;
  if (verdict === "verified") s.verified++;
  if (verdict === "false") s.errors++;
  if (leak) s.leaks++;
  s.reach += impact.reach;
  s.log.push({ story: story.key, claim: s.claim, verdict, leak });
  await ctx.show({
    type: "card", title: { key: "verdict_" + verdict },
    text: { key: story.key + (verdict === "false" ? "_wrong" : verdict === "held" ? "_held" : "_right") },
    rows: [
      { name: { key: "broadcast" }, value: { key: s.claim === "hold" ? "hold" : story.key + "_" + s.claim } },
      { name: { key: "evidence" }, value: { key: story.key + "_proof" } },
      { name: { key: "outcome" }, value: { key: leak ? "leak" : edited || automatic ? "masked" : "clean" } },
    ],
  });
  const first = s.pair[0];
  if (first && verdict !== "held") {
    const source = [...s.pair].find((line) => story.privateLines.includes(line)) ?? first;
    await ctx.use.relations.set({
      from: ctx.t("host"), to: caller(ctx, story, source), label: ctx.t(leak ? "exposed" : "contact"),
      attitude: leak || verdict === "false" ? "tense" : "friendly", mutual: true, note: ctx.t(story.key + "_title"),
    });
  }
  for (const listener of ctx.use.audience) await listener.respond({ story: story.key, verdict, leak });
  s.round++;
  s.claim = "";
  s.pair = "";
  s.heard = [];
  if (s.round < 3) return segment(ctx, s);
  const help = await ctx.use.audience[0]?.helped(null) ?? 0;
  s.ending = signOff(s.verified, s.errors, s.leaks, s.bulletins, s.reach, help);
  await ctx.use.scene.move({ place: "roof", present: ["producer"] });
  await ctx.show({
    type: "card", title: { key: "end_" + s.ending }, text: { key: "story_" + s.ending },
    image: ctx.settings.dawn,
    rows: [
      { name: { key: "proof" }, value: s.verified + " / 3" },
      { name: { key: "mistakes" }, value: String(s.errors) },
      { name: { key: "privacy" }, value: String(s.leaks) },
      { name: { key: "signal" }, value: String(s.reach) },
    ],
  });
}

export default definePlugin({ id: "aircheck.console", uses, settings, state })
  .provide(consoleActions, {
    async act({ action, revision, at }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const info = await ready(ctx);
      const { s, story, choices } = info;
      if (s.revision !== revision || at !== info.at || !choices.some((o) => o.action === action))
        throw fail("conflict", ctx.t("refresh"));
      const previous = scores(s);
      s.revision++;
      if (action === "west" || action === "east") {
        s.edition = action;
        await segment(ctx, s);
      } else if (action.startsWith("hear.")) {
        await hear(ctx, s, action.slice(5), false);
      } else if (action.startsWith("pair.")) {
        s.pair = action.slice(5);
        await ctx.show({
          type: "card", title: { key: "sources", values: { pair: s.pair.toUpperCase() } },
          text: { key: story.key + "_question" },
          rows: [...s.pair].map((line) => ({ name: caller(ctx, story, line), value: { key: story.key + "_" + line + "_tape" } })),
        });
      } else if (action.startsWith("say.") || action === "hold") {
        s.claim = action === "hold" ? action : action.slice(4);
        await ctx.show({ type: "text", text: {
          key: s.claim === "hold" ? "hold_tip" : needsPrivacy(s, story) ? "draft_private" : "draft",
          values: { claim: s.claim === "hold" ? "" : ctx.t(story.key + "_" + s.claim) },
        } });
      } else if (action === "back" || action === "reset") {
        s.claim = "";
        if (action === "reset") s.pair = "";
        await ctx.show({ type: "text", text: { key: "rewind" } });
      } else await transmit(ctx, info, action);
      await ctx.state.set("cue", s);
      const next = scores(s);
      for (const id of Object.keys(next) as (keyof typeof next)[]) {
        if (next[id] !== previous[id]) for (const l of ctx.use.listeners)
          await l.changed({ id, before: previous[id], now: next[id] });
      }
      return null;
    },
  })
  .provide(desk, {
    async read(_, ctx) {
      const s = await ctx.state.get("cue");
      const { elapsed } = await ctx.use.time.now(null);
      return {
        edition: s.edition, round: s.round, elapsed, available: available(s), screened: s.screened, bulletins: s.bulletins,
        verified: s.verified, errors: s.errors, leaks: s.leaks, reach: s.reach, ending: s.ending,
      };
    },
    async screen({ round, line }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const s = await ctx.state.get("cue");
      if (round !== s.round) throw fail("conflict", ctx.t("refresh"));
      s.revision++;
      await hear(ctx, s, line, true);
      await ctx.state.set("cue", s);
      return null;
    },
  })
  .provide(blueprints, {
    async list(_, ctx) {
      const s = await ctx.state.get("cue");
      if (s.ending || (await ctx.use.time.now(null)).elapsed >= deadline) return [];
      return [{
        id: "aircheck-splice", name: ctx.t("leader"), yield: 1,
        materials: [{ id: "offcut", name: ctx.t("offcut"), count: 2 }],
      }];
    },
  })
  .provide(values, { values: async (_, ctx) => scores(await ctx.state.get("cue")) })
  .provide(facts, {
    async tell(_, ctx) {
      const s = await ctx.state.get("cue");
      const result: Record<string, string> = {
        "aircheck/status": ctx.t("fact", { round: s.round, verified: s.verified, errors: s.errors, leaks: s.leaks }),
      };
      if (s.ending) result["aircheck/end"] = ctx.t("end_" + s.ending);
      else if (s.edition !== "none") {
        const story = incident(s.edition, s.round);
        result["aircheck/question"] = ctx.t(story.key + "_question");
        for (const line of s.heard) result["aircheck/" + line] = ctx.t(story.key + "_" + line + "_tape");
      }
      return result;
    },
    async check(_, ctx) { return ctx.t("rule"); },
  })

  .provide(view, {
    async show(_, ctx): Promise<{ place: "ideas" | "panel"; block: BlockInput }[]> {
      const { s, story, choices, at, tape, razor, lamp, meter, cans } = await ready(ctx);
      const blocks: { place: "ideas" | "panel"; block: BlockInput }[] = [];
      if (s.edition !== "none" && !s.ending) {
        const subject = s.claim ? ctx.t(s.claim === "hold" ? "hold" : story.key + "_" + s.claim) : ctx.t(story.key + "_question");
        blocks.push({ place: "ideas", block: {
          type: "text", text: { key: "line", values: { round: s.round + 1, remaining: Math.max(0, deadline - at), subject } },
        } });
      }
      if (choices.length) blocks.push({ place: "ideas", block: {
        type: "choices", options: choices.map(({ action, label }) => ({ label, call: "aircheck@1/act", input: { action, revision: s.revision, at } })),
      } });
      const panel = (block: BlockInput) => blocks.push({ place: "panel", block });
      if (!s.ending) panel({
        type: "card", title: { key: "title" }, text: { key: "instructions" }, rows: [
          { name: { key: "monitor" }, value: { key: meter ? "delay_meter" : cans ? "headphones" : "no_monitor" } },
          { name: { key: "edit" }, value: { key: razor ? "free" : "roll", values: { count: tape } } },
          { name: { key: "signal" }, value: { key: lamp ? "lit" : "normal", values: { reach: s.reach } } },
        ],
      });
      if (s.edition !== "none" && !s.ending) {
        for (const id of s.heard) {
          const block = clip(ctx, story, id);
          if ((meter || cans) && block.type === "card") block.rows?.push({
            name: { key: meter ? "timecode" : "listen" },
            value: { key: meter ? story.live.includes(id) ? "fresh" : "old" : story.key + "_" + id + "_detail" },
          });
          panel(block);
        }
      }
      if (s.log.length) panel({
        type: "card", title: { key: "log" }, text: { key: s.ending ? "again" : "log_tip" },
        rows: s.log.map((b) => ({
          name: { key: b.story + "_title" },
          value: ctx.t("verdict_" + b.verdict) + (b.leak ? " · " + ctx.t("leak") : ""),
        })),
      });
      return blocks;
    },
  });
