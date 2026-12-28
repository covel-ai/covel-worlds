import { z } from "zod";
import { defineContract, definePlugin, every, fail, view, type BlockInput } from "#kernel";
import { activity, requireUnlocked } from "#contracts/activity";
import { items } from "#contracts/items";
import { relations } from "#contracts/relations";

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

const requests = [
  { id: "rig", from: "bells", to: "loom" },
  { id: "intern", from: "eye", to: "roost" },
];
const rescue = defineContract("windpost-rescue@1", {
  methods: {
    board: {
      input: z.strictObject({ person: z.string(), at: z.int() }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

export default definePlugin({
  id: "windpost.lifeline",
  uses: { deck, locks: every(activity), items, relations },
  state: { passenger: z.string().default(""), saved: z.array(z.string()).default([]) },
})
  .provide(crew, {
    async status(_, ctx) {
      return { seats: Number(Boolean(await ctx.state.get("passenger"))), saved: (await ctx.state.get("saved")).length, lift: false };
    },
    async land({ place }, ctx) {
      const current = await ctx.state.get("passenger");
      const passenger = requests.find((r) => r.id === current && r.to === place);
      const saved = await ctx.state.get("saved");
      if (passenger) {
        saved.push(passenger.id);
        await ctx.state.set("saved", saved);
        await ctx.state.set("passenger", "");
        await ctx.show({ type: "text", text: { key: "arrived_" + passenger.id } });
        await ctx.use.items.gain({ name: "stamp", count: 2 });
        await ctx.use.relations.set({
          from: ctx.t("pilot"), to: ctx.t(passenger.id), label: ctx.t("rescued"), attitude: "ally", mutual: true,
        });
      }
      const next = requests.find((r) => r.from === place && !saved.includes(r.id));
      if (next && (!current || passenger)) await ctx.show({ type: "text", text: { key: "call_" + next.id } });
      return null;
    },
  })
  .provide(rescue, {
    async board({ person, at }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const flight = await ctx.use.deck.read(null);
      const request = requests.find((r) => r.id === person && r.from === flight.place);
      if (!request || flight.closed || at !== flight.elapsed || flight.mail >= flight.slots ||
          await ctx.state.get("passenger") || (await ctx.state.get("saved")).includes(person))
        throw fail("conflict", ctx.t("no_room"));
      await ctx.state.set("passenger", person);
      await ctx.show({ type: "text", text: { key: "riding_" + person } });
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx) {
      const flight = await ctx.use.deck.read(null);
      const rider = await ctx.state.get("passenger"), saved = await ctx.state.get("saved");
      const ready = requests.find((r) => r.from === flight.place && !saved.includes(r.id));
      const blocks: BlockInput[] = [{
        type: "card", title: { key: "title", values: { saved: saved.length } }, text: { key: "rule" },
        rows: requests.map((r) => ({
          name: { key: r.id }, value: { key: saved.includes(r.id) ? "home" : rider === r.id ? "riding_" + r.id : "route_" + r.id },
        })),
      }];
      if (ready && !rider && !flight.closed) {
        if (flight.mail >= flight.slots) blocks.push({ type: "text", text: { key: "no_room" } });
        else blocks.push({ type: "choices", options: [{
          label: { key: "board", values: { name: ctx.t(ready.id) } }, call: "windpost-rescue@1/board",
          input: { person: ready.id, at: flight.elapsed },
        }] });
      }
      return blocks.map((block) => ({ place: "panel" as const, block }));
    },
  });
