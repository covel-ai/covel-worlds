import { z } from "zod";
import { defineContract, every, fail, type Ctx } from "#kernel";
import { activity } from "#contracts/activity";
import { changes } from "#contracts/changes";
import { items, type ItemView } from "#contracts/items";
import { relations } from "#contracts/relations";
import { scene } from "#contracts/scene";
import { time } from "#contracts/time";
import {
  dayInfo,
  decrees,
  evaluateRivalPulse,
  isPlace,
  isSeasonActive,
  isTrialForced,
  maxHeat,
  maxPressure,
  maxQi,
  maxTrust,
  maxVitality,
  places,
  seasonLimit,
  steadfastCount,
  type Ending,
  type GearSnapshot,
  type Place,
} from "./season.ts";

export const hearthActions = defineContract("cloudforge@1", {
  methods: {
    act: {
      input: z.strictObject({ action: z.string(), revision: z.int(), at: z.int() }),
      output: z.null(),
      effect: "write",
      callers: ["player"],
    },
  },
});

export const uses = {
  locks: every(activity),
  items,
  time,
  scene,
  relations,
  listeners: every(changes),
};

export const trackedKeys = [
  "mist_sword",
  "cloud_mirror",
  "cloudforge_blade",
  "star_sand",
  "ember_core",
  "deed",
] as const;
export type TrackedKey = (typeof trackedKeys)[number];

export const sectSchema = z.strictObject({
  decree: z.enum(["none", ...decrees]),
  visited: z.array(z.enum(places)),
  realm: z.int().min(0).max(2),
  qi: z.int().min(0).max(maxQi),
  vitality: z.int().min(0).max(maxVitality),
  heat: z.int().min(0).max(maxHeat),
  pressure: z.int().min(0).max(maxPressure),
  trust: z.strictObject({
    shen: z.int().min(0).max(maxTrust),
    su: z.int().min(0).max(maxTrust),
    lin: z.int().min(0).max(maxTrust),
  }),
  wardMended: z.boolean(),
  linDebtPaid: z.boolean(),
  linSpooked: z.boolean(),
  gorgeCleared: z.boolean(),
  guildCharter: z.boolean(),
  parleyed: z.boolean(),
  envoyBeaten: z.boolean(),
  forged: z.array(z.string()),
  itemIds: z.record(z.string(), z.string()),
  eventsSeen: z.array(z.int()),
  duskNoticed: z.boolean(),
  pressureNoticed: z.boolean(),
  trialOpen: z.boolean(),
  revision: z.int().min(0),
  ending: z.string(),
});

export const state = {
  sect: sectSchema.default({
    decree: "none",
    visited: ["hearth"],
    realm: 0,
    qi: 2,
    vitality: 4,
    heat: 2,
    pressure: 2,
    trust: { shen: 0, su: 0, lin: 0 },
    wardMended: false,
    linDebtPaid: false,
    linSpooked: false,
    gorgeCleared: false,
    guildCharter: false,
    parleyed: false,
    envoyBeaten: false,
    forged: [],
    itemIds: {},
    eventsSeen: [],
    duskNoticed: false,
    pressureNoticed: false,
    trialOpen: false,
    revision: 0,
    ending: "",
  }),
};

export type C = Ctx<typeof uses, typeof state>;
export type Sect = z.infer<typeof sectSchema>;
export type ScoreMap = ReturnType<typeof scores>;

export const show = (ctx: C, key: string, vals: Record<string, string | number> = {}) =>
  ctx.show({ type: "text", text: { key, values: vals } });

export const placeName = (ctx: C, id: Place) => ctx.t("place_" + id);
export const realmName = (ctx: C, realm: number) => ctx.t("realm_" + realm);

export function trustName(ctx: C, level: number, spooked = false): string {
  if (spooked && level === 0) return ctx.t("trust_shaken");
  return ctx.t("trust_" + level);
}

export function formatDay(ctx: C, elapsed: number): string {
  const info = dayInfo(elapsed);
  if (info.isWinterSeal) return ctx.t("winter_seal");
  return ctx.t("day_of", { day: info.day, limit: seasonLimit });
}

export async function currentPlace(ctx: C): Promise<Place> {
  const cur = await ctx.use.scene.current(null);
  return isPlace(cur.place) ? cur.place : "hearth";
}

export function scores(s: Sect) {
  return {
    sectRealm: s.realm,
    sectHeat: s.heat,
    sectPressure: s.pressure,
    sectForged: s.forged.length,
    sectBonds: steadfastCount(s.trust),
    sectDeed: Number(s.gorgeCleared),
    sectCharter: Number(s.guildCharter),
    sectParley: Number(s.parleyed),
    sectEnded: Number(Boolean(s.ending)),
  };
}

export interface InventorySnapshot {
  stone: number;
  iron: number;
  lotus: number;
  coal: number;
  dewPill: number;
  hasFrostVestOwned: boolean;
  starSand: number;
  emberCore: number;
  hasDeed: boolean;
  gear: GearSnapshot;
}

function weaponRating(sovereign: ItemView | undefined, mist: ItemView | undefined, iron: ItemView | undefined): number {
  if (sovereign?.equipped) return 5;
  if (mist?.equipped) return 3;
  if (iron?.equipped) return 1;
  return 0;
}

export function readInventory(bag: ItemView[], itemIds: Record<string, string>): InventorySnapshot {
  const byId = (id: string) => bag.find((i) => i.id === id);
  const countPreset = (id: string) => byId(id)?.count ?? 0;
  const tracked = (key: TrackedKey) => {
    const id = itemIds[key];
    return id ? byId(id) : undefined;
  };
  const sovereign = tracked("cloudforge_blade");
  const mistSword = tracked("mist_sword");
  const ironBlade = byId("iron_blade");
  const mirror = tracked("cloud_mirror");
  const vest = byId("frost_vest");

  const hasFrostVest = Boolean(vest?.equipped);
  return {
    stone: countPreset("stone"),
    iron: countPreset("iron"),
    lotus: countPreset("lotus"),
    coal: countPreset("coal"),
    dewPill: countPreset("dew_pill"),
    hasFrostVestOwned: Boolean(vest),
    starSand: tracked("star_sand")?.count ?? 0,
    emberCore: tracked("ember_core")?.count ?? 0,
    hasDeed: (tracked("deed")?.count ?? 0) > 0,
    gear: {
      weaponPower: weaponRating(sovereign, mistSword, ironBlade),
      armorPower: hasFrostVest ? 2 : 0,
      hasMirror: Boolean(mirror?.equipped),
      hasSovereignBlade: Boolean(sovereign?.equipped),
      hasFrostVest,
    },
  };
}

export async function grantTracked(
  ctx: C,
  s: Sect,
  key: TrackedKey,
  opts: { count?: number; slot?: string; equip?: boolean } = {},
) {
  const before = await ctx.use.items.list(null);
  const prevId = s.itemIds[key];
  const existing = prevId ? before.find((i) => i.id === prevId) : undefined;
  const name = existing?.name ?? ctx.t("item_" + key);
  await ctx.use.items.gain({
    name,
    about: ctx.t("about_" + key),
    count: opts.count ?? 1,
    ...(opts.slot ? { slot: opts.slot } : {}),
  });
  const after = await ctx.use.items.list(null);
  const beforeIds = new Set(before.map((i) => i.id));
  const target = existing
    ? after.find((i) => i.id === existing.id)
    : after.find((i) => !beforeIds.has(i.id)) ?? after.find((i) => i.name.toLowerCase() === name.toLowerCase());
  if (target) {
    s.itemIds[key] = target.id;
    if (opts.equip && !target.equipped) await ctx.use.items.equip({ id: target.id });
  }
}

export async function consumeTracked(ctx: C, s: Sect, key: TrackedKey, count: number) {
  const id = s.itemIds[key];
  if (!id) throw fail("conflict", ctx.t("refresh"));
  const bag = await ctx.use.items.list(null);
  const item = bag.find((i) => i.id === id);
  if (!item || item.count < count) throw fail("conflict", ctx.t("refresh"));
  await ctx.use.items.lose({ id, count });
  if (item.count <= count) delete s.itemIds[key];
}

export async function syncDiscipleRelation(ctx: C, who: "shen" | "su" | "lin", level: number, spooked = false) {
  const entities = { shen: "shen-yan", su: "su-qinghe", lin: "lin-qiu" } as const;
  let attitude: "tense" | "ally" | "friendly" | "neutral" = "neutral";
  let labelKey = "rel_warming";
  let noteSuffix = "mid";

  if (spooked && level === 0) {
    attitude = "tense";
    labelKey = "rel_shaken";
    noteSuffix = "shaken";
  } else if (level >= 2) {
    attitude = "ally";
    labelKey = "rel_steadfast";
    noteSuffix = "high";
  } else if (level >= 1) {
    attitude = "friendly";
  }

  await ctx.use.relations.set({
    from: "master",
    to: entities[who],
    label: ctx.t(labelKey),
    attitude,
    mutual: true,
    note: ctx.t("note_" + who + "_" + noteSuffix),
  });
}

export async function syncRivalRelation(ctx: C, ending: Ending) {
  let attitude: "friendly" | "hostile" | "tense" = "tense";
  let labelKey = "rel_checked";
  if (ending === "compact") {
    attitude = "friendly";
    labelKey = "rel_compact";
  } else if (ending === "annexed") {
    attitude = "hostile";
    labelKey = "rel_usurper";
  } else if (ending === "vassal") {
    labelKey = "rel_overlord";
  } else if (ending === "banked") {
    labelKey = "rel_lien";
  }
  await ctx.use.relations.set({
    from: "cloudforge",
    to: "cindercliff",
    label: ctx.t(labelKey),
    attitude,
    mutual: true,
    note: ctx.t("end_" + ending),
  });
}

export async function notifyScoreChanges(ctx: C, before: ScoreMap, after: ScoreMap) {
  for (const id of Object.keys(after) as (keyof ScoreMap)[]) {
    if (after[id] !== before[id]) {
      for (const listener of ctx.use.listeners) {
        await listener.changed({ id, before: before[id], now: after[id] });
      }
    }
  }
}

/** Stages sect state before notifying listeners so nested callbacks always read fresh state and never get overwritten. */
export async function commitSect(ctx: C, s: Sect, before: ScoreMap) {
  await ctx.state.set("sect", s);
  await notifyScoreChanges(ctx, before, scores(s));
}

/** Applies rival pulses and season-end crises whenever official.time advances elapsed, including free-narrative ticks and jumps. */
export async function applyElapsedPulse(ctx: C, elapsed: number) {
  const s = await ctx.state.get("sect");
  if (!isSeasonActive(s)) return;

  const pulse = evaluateRivalPulse(s, elapsed, s.eventsSeen);
  const pressureHit = pulse.pressure >= maxPressure && !s.pressureNoticed;
  const duskHit = !pressureHit && !s.pressureNoticed && elapsed >= seasonLimit && !s.duskNoticed;
  const changed =
    pulse.pressure !== s.pressure ||
    pulse.linSpooked !== s.linSpooked ||
    pulse.eventsSeen.length !== s.eventsSeen.length ||
    pressureHit ||
    duskHit;
  if (!changed) return;

  const before = scores(s);
  const linNewlySpooked = pulse.linSpooked && !s.linSpooked;
  s.pressure = pulse.pressure;
  s.linSpooked = pulse.linSpooked;
  s.eventsSeen = pulse.eventsSeen;
  if (pressureHit) s.pressureNoticed = true;
  if (duskHit) s.duskNoticed = true;
  s.revision += 1;

  await ctx.state.set("sect", s);
  for (const notice of pulse.notices) await show(ctx, "event_" + notice);
  if (linNewlySpooked) await syncDiscipleRelation(ctx, "lin", s.trust.lin, true);
  if (pressureHit) await show(ctx, s.trialOpen ? "crisis_pressure_open" : "crisis_pressure");
  if (duskHit) await show(ctx, s.trialOpen ? "season_dusk_open" : "season_dusk");
  await notifyScoreChanges(ctx, before, scores(s));
}

/** Keeps revision, visited sites and voluntary trial state synchronized when official.scene moves externally. */
export async function handleSceneMove(ctx: C, dest: unknown) {
  if (!isPlace(dest)) return;
  const s = await ctx.state.get("sect");
  if (s.ending) return;

  let changed = false;
  if (!s.visited.includes(dest)) {
    s.visited.push(dest);
    changed = true;
  }
  if (s.trialOpen && dest !== "hearth") {
    const { elapsed } = await ctx.use.time.now(null);
    if (!isTrialForced(s, elapsed)) {
      s.trialOpen = false;
      changed = true;
    }
  }
  // Always bump revision on external or internal place change so stale location buttons are rejected.
  s.revision += 1;
  if (changed || s.decree !== "none") await ctx.state.set("sect", s);
}
