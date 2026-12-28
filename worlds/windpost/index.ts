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
import { ending, letters, limit, routes, stations, weather, weight, type Port } from "./routes.ts";

const deck = defineContract("windpost-deck@1", {
  methods: {
    read: {
      input: z.null(), effect: "read", callers: ["plugin", "player"],
      output: z.strictObject({
        place: z.string(), elapsed: z.int(), slots: z.int(), mail: z.int(), fuel: z.int(), hull: z.int(),
        closed: z.boolean(), forecast: z.array(z.string()),
      }),
    },
  },
});

const crew = defineContract("windpost-crew@1", {
  methods: {
    status: {
      input: z.null(), output: z.strictObject({ seats: z.int(), lift: z.boolean(), saved: z.int() }),
      effect: "read", callers: ["plugin"],
    },
    land: {
      input: z.strictObject({ place: z.string(), elapsed: z.int() }),
      output: z.null(), effect: "write", callers: ["plugin"],
    },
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

const job = z.strictObject({
  id: z.string().min(1).max(64), title: z.string().min(1).max(80),
  place: z.string().min(1), destination: z.string().min(1).max(60),
  person: z.string().min(1), recipient: z.string().min(1).max(60),
  item: z.string().min(1), cargo: z.string().min(1).max(60), count: z.int().min(1).max(9999),
  reward: z.string().min(1).max(60), amount: z.int().min(1).max(9999),
  deadline: z.int().min(0), after: z.string().min(1).optional(),
});

const localJobs = defineContract("local-jobs@1", {
  methods: {
    list: { input: z.null(), output: z.array(job), effect: "read", callers: ["plugin"] },
  },
});

const dispatch = defineContract("windpost@1", {
  methods: {
    act: {
      input: z.strictObject({ action: z.string(), revision: z.int(), at: z.int() }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

const uses = { locks: every(activity), items, time, scene, graph: relations, listeners: every(changes), staff: every(crew) };
const settings = z.strictObject({
  views: z.strictObject({ glass: z.string(), bells: z.string(), loom: z.string(), eye: z.string() }),
});
const flight = z.strictObject({
  plane: z.enum(["swift", "mule", "none"]), place: z.enum(stations), fuel: z.int(), hull: z.int(),
  hold: z.array(z.string()), delivered: z.array(z.string()), timely: z.array(z.string()),
  visited: z.array(z.string()), revision: z.int(), result: z.string(),
});
const state = {
  run: flight.default({
    plane: "none", place: "roost", fuel: 0, hull: 0, hold: [], delivered: [], timely: [],
    visited: ["roost"], revision: 0, result: "",
  }),
};
type C = Ctx<typeof uses, typeof state, typeof settings>;
type Run = z.infer<typeof flight>;
const capacity = (s: Run) => s.plane === "mule" ? 4 : s.plane === "swift" ? 3 : 0;
const tank = (s: Run) => s.plane === "mule" ? 7 : 9;
const strength = (s: Run) => s.plane === "mule" ? 4 : 3;
const scores = (s: Run) => ({ mailSigned: s.delivered.length, mailTimely: s.timely.length, skyStations: s.visited.length - 1 });
const show = (ctx: C, key: string, values: Record<string, string | number> = {}) => ctx.show({ type: "text", text: { key, values } });
const name = (ctx: C, id: string) => ctx.t("port_" + id);
const cargo = (ctx: C, id: string) => ctx.t("mail_" + id);
const clerk = (ctx: C, id: string) => ctx.t("person_" + id);

async function prepare(ctx: C) {
  const run = await ctx.state.get("run");
  const clock = await ctx.use.time.now(null);
  const statuses = [];
  for (const staff of ctx.use.staff) statuses.push(await staff.status(null));
  const seats = statuses.reduce((n, s) => n + s.seats, 0);
  const saved = statuses.reduce((n, s) => n + s.saved, 0);
  const lift = statuses.some((s) => s.lift);
  const bag = await ctx.use.items.list(null);
  const count = (id: string) => bag.find((i) => i.id === id)?.count ?? 0;
  const load = weight(run.hold) + seats;
  const room = capacity(run) - load;
  const lanes = routes(run.place, clock.elapsed, lift);
  const primary: { action: string; label: string }[] = [], service: typeof primary = [];
  const option = (action: string, label: string, side = false) => (side ? service : primary).push({ action, label });
  if (!run.result) {
    if (run.plane === "none") {
      for (const id of ["swift", "mule"]) option(id, ctx.t(id));
    } else if (run.hull > 0 && clock.elapsed < limit) {
      for (const l of letters) {
        if (l.from !== run.place || run.delivered.includes(l.id)) continue;
        if (run.hold.includes(l.id)) option("leave." + l.id, ctx.t("leave", { mail: cargo(ctx, l.id) }), true);
        else if (l.weight <= room) option("load." + l.id, ctx.t("load", {
          mail: cargo(ctx, l.id), to: name(ctx, l.to), weight: l.weight, due: l.due,
        }));
      }
      for (const lane of lanes) if (lane.fuel <= run.fuel) {
        option("fly." + lane.to, ctx.t(lane.wear ? "hazard" : "fly", { to: name(ctx, lane.to), fuel: lane.fuel }));
      }
      if (count("stamp") >= 2 && run.fuel < tank(run)) option("fuel", ctx.t("fuel"));
      if (run.hull < strength(run)) {
        if (count("patch")) option("patch", ctx.t("patch"));
        if (count("stamp") >= 2) option("repair", ctx.t("repair"), true);
      }
      if (count("flask") && run.fuel < tank(run)) option("flask", ctx.t("flask"));
      option("wait", ctx.t("wait"), true);
    }
    const forced = run.plane !== "none" && (run.hull <= 0 || clock.elapsed >= limit);
    if (forced || (run.place === "roost" && run.visited.length > 1)) option("finish", ctx.t("finish"));
    else if (run.plane !== "none") option("finish", ctx.t("stop"), primary.length > 0);
  }
  return { run, clock, primary, service, lanes, seats, saved, lift, load, room, stamps: count("stamp") };
}

async function advance(ctx: C, clock: { parts: string[]; part: string }) {
  await ctx.use.time.skip({ to: clock.parts[(clock.parts.indexOf(clock.part) + 1) % clock.parts.length]! });
}

async function land(ctx: C, s: Run, port: Port, elapsed: number) {
  await ctx.use.scene.move({ place: port, present: [port + "-clerk"] });
  if (!s.hull) {
    await show(ctx, "forced_landing");
    return;
  }
  const first = !s.visited.includes(port);
  if (first) s.visited.push(port);
  if (first && port !== "roost") {
    await ctx.show({
      type: "card", title: name(ctx, port), image: ctx.settings.views[port],
      text: { key: "arrive_" + port }, rows: [{ name: clerk(ctx, port), value: { key: "advice_" + port } }],
    });
  } else await show(ctx, "back_" + port);

  for (const l of letters) {
    if (l.to !== port || !s.hold.includes(l.id)) continue;
    const early = elapsed <= l.due;
    s.hold = s.hold.filter((id) => id !== l.id);
    s.delivered.push(l.id);
    if (early) s.timely.push(l.id);
    await show(ctx, (early ? "sent_" : "late_") + l.id);
    if (early) await ctx.use.items.gain({ name: "stamp", count: l.weight + 1 });
    await ctx.use.graph.set({
      from: ctx.t("pilot"), to: clerk(ctx, port), label: ctx.t(early ? "ally" : "debt"),
      attitude: early ? "friendly" : "neutral", mutual: true, note: cargo(ctx, l.id),
    });
  }
  for (const staff of ctx.use.staff) await staff.land({ place: port, elapsed });
}

async function finish(ctx: C, s: Run, elapsed: number, saved: number) {
  s.result = ending(s.place, s.hull, elapsed, s.timely, saved);
  await ctx.show({
    type: "card", title: { key: "end_" + s.result }, text: { key: "epilogue_" + s.result },
    rows: [
      { name: { key: "signed" }, value: { key: "totals", values: { all: s.delivered.length, onTime: s.timely.length } } },
      { name: { key: "passengers" }, value: String(saved) },
      { name: { key: "left" }, value: letters.filter((l) => !s.delivered.includes(l.id)).map((l) => cargo(ctx, l.id)).join(" / ") || ctx.t("empty") },
    ],
  });
}

export default definePlugin({ id: "windpost.dispatch", uses, state, settings })
  .provide(dispatch, {
    async act({ action, revision, at }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const { run: s, clock, primary, service, lanes, saved, lift } = await prepare(ctx);
      if (s.revision !== revision || at !== clock.elapsed || ![...primary, ...service].some((o) => o.action === action))
        throw fail("conflict", ctx.t("refresh"));
      const before = scores(s);
      s.revision++;
      if (action === "swift" || action === "mule") {
        s.plane = action;
        s.fuel = tank(s);
        s.hull = strength(s);
        await show(ctx, "pick_" + action);
      } else if (action.startsWith("load.")) {
        const id = action.slice(5);
        s.hold.push(id);
        await show(ctx, "load_" + id);
      } else if (action.startsWith("leave.")) {
        const id = action.slice(6);
        s.hold = s.hold.filter((held) => held !== id);
        await show(ctx, "returned", { mail: cargo(ctx, id) });
      } else if (action.startsWith("fly.")) {
        const lane = lanes.find((r) => r.to === action.slice(4))!;
        s.fuel -= lane.fuel;
        s.hull -= lane.wear;
        s.place = lane.to;
        await show(ctx, lift ? "flight_lift" : "flight_" + weather[at], { to: name(ctx, lane.to), burn: lane.fuel, wear: lane.wear });
        await advance(ctx, clock);
        await land(ctx, s, lane.to, at + 1);
      } else if (action === "finish") {
        await finish(ctx, s, at, saved);
      } else if (action === "wait") {
        await show(ctx, "wait_" + s.place);
        await advance(ctx, clock);
      } else {
        const quick = action === "patch" || action === "flask";
        await ctx.use.items.lose({ id: quick ? action : "stamp", count: quick ? 1 : 2 });
        if (action === "fuel" || action === "flask") s.fuel = Math.min(tank(s), s.fuel + (quick ? 2 : 4));
        else s.hull = Math.min(strength(s), s.hull + (quick ? 1 : 2));
        if (!quick) await advance(ctx, clock);
        await show(ctx, "service_" + action);
      }
      await ctx.state.set("run", s);
      const now = scores(s);
      for (const id of Object.keys(now) as (keyof typeof now)[]) {
        if (now[id] !== before[id]) for (const listener of ctx.use.listeners)
          await listener.changed({ id, before: before[id], now: now[id] });
      }
      return null;
    },
  })
  .provide(deck, {
    async read(_, ctx) {
      const s = await ctx.state.get("run");
      const { elapsed } = await ctx.use.time.now(null);
      return {
        place: s.place, elapsed, slots: capacity(s), mail: weight(s.hold), fuel: s.fuel, hull: s.hull,
        closed: Boolean(s.result) || elapsed >= limit || s.hull <= 0, forecast: weather.slice(elapsed, elapsed + 3),
      };
    },
  })
  .provide(blueprints, {
    async list(_, ctx) {
      const s = await ctx.state.get("run");
      if (s.result || s.plane === "none" || !s.hull || (await ctx.use.time.now(null)).elapsed >= limit) return [];
      const silk = { id: "silk", name: ctx.t("silk"), count: 1 };
      return [
        { id: "windpost-patch", name: ctx.t("patch_item"), materials: [silk], yield: 1 },
        { id: "windpost-flask", name: ctx.t("flask_item"), materials: [silk, { id: "oil", name: ctx.t("oil"), count: 1 }], yield: 1 },
      ];
    },
  })
  .provide(localJobs, {
    async list(_, ctx) {
      const s = await ctx.state.get("run");
      if (s.result || s.plane === "none" || !s.hull) return [];
      const posting = (id: string, place: Port, deadline: number, item: string, reward: string) => ({
        id, title: ctx.t("job_" + id), place, destination: name(ctx, place), person: place + "-clerk",
        recipient: clerk(ctx, place), item, cargo: ctx.t(item), count: 1, reward: ctx.t(reward), amount: 1, deadline,
      });
      return [posting("awning", "glass", 4, "silk", "flask_item"), posting("axle", "loom", 6, "oil", "patch_item")];
    },
  })
  .provide(values, { values: async (_, ctx) => scores(await ctx.state.get("run")) })
  .provide(facts, {
    async tell(_, ctx) {
      const s = await ctx.state.get("run");
      return { "windpost/flight": ctx.t("fact", {
        port: name(ctx, s.place), fuel: s.fuel, hull: s.hull,
        picked: s.hold.map((id) => cargo(ctx, id)).join(", ") || ctx.t("empty"),
        done: s.delivered.map((id) => cargo(ctx, id)).join(", ") || ctx.t("empty"),
        result: s.result ? ctx.t("end_" + s.result) : ctx.t("active"),
      }) };
    },
    async check(_, ctx) { return ctx.t("rule"); },
  })
  .provide(view, {
    async show(_, ctx): Promise<{ place: "ideas" | "panel"; block: BlockInput }[]> {
      const { run: s, clock, primary, service, load, seats, stamps, lanes, lift } = await prepare(ctx);
      const at = clock.elapsed;
      const buttons = (actions: typeof primary): BlockInput => ({
        type: "choices", options: actions.map(({ action, label }) => ({ label, call: "windpost@1/act", input: { action, revision: s.revision, at } })),
      });
      if (s.result) return [{ place: "panel", block: {
        type: "card", title: { key: "end_" + s.result }, text: { key: "again" },
        rows: s.delivered.map((id) => ({ name: cargo(ctx, id), value: { key: s.timely.includes(id) ? "in_time" : "delayed" } })),
      } }];
      if (s.plane === "none") return [{ place: "ideas", block: buttons(primary) }];
      const headline = ctx.t("flight", {
        port: name(ctx, s.place), remaining: Math.max(0, limit - at), weather: ctx.t(weather[at] ?? "closed"),
        load, slots: capacity(s), fuel: s.fuel, hull: s.hull, stamps,
      });
      const blocks: { place: "panel" | "ideas"; block: BlockInput }[] = [
        { place: "ideas", block: { type: "text", text: headline } },
        { place: "ideas", block: buttons(primary) },
        { place: "panel", block: {
          type: "card", title: { key: "ledger", values: { at, total: s.delivered.length } },
          text: ctx.t("manifest", { seats, stamp: stamps }) + (lift ? " " + ctx.t("armed") : ""),
          rows: letters.map((l) => ({
            name: cargo(ctx, l.id),
            value: s.delivered.includes(l.id) ? { key: s.timely.includes(l.id) ? "in_time" : "delayed" } : {
              key: "address", values: { from: s.hold.includes(l.id) ? ctx.t("aboard") : name(ctx, l.from), to: name(ctx, l.to), weight: l.weight, due: l.due },
            },
          })),
        } },
      ];
      if (service.length) blocks.push({ place: "panel", block: buttons(service) });
      if (lanes.length) blocks.push({ place: "panel", block: {
        type: "card", title: { key: "lanes" }, text: { key: "guidance" },
        rows: lanes.map((lane) => ({ name: name(ctx, lane.to), value: { key: "cost", values: { burn: lane.fuel, wear: lane.wear } } })),
      } });
      return blocks;
    },
  });
