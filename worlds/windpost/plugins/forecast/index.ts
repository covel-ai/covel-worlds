import { z } from "zod";
import { defineContract, definePlugin, every, fail, view, type BlockInput } from "#kernel";
import { activity, requireUnlocked } from "#contracts/activity";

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

const chart = defineContract("windpost-chart@1", {
  methods: {
    pin: {
      input: z.strictObject({ at: z.int(), armed: z.boolean() }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

export default definePlugin({
  id: "windpost.forecast",
  uses: { deck, locks: every(activity) },
  state: { charts: z.int().min(0).default(2), armed: z.boolean().default(false) },
})
  .provide(crew, {
    async status(_, ctx) { return { seats: 0, saved: 0, lift: await ctx.state.get("armed") }; },
    async land(_, ctx) {
      if (await ctx.state.get("armed")) {
        await ctx.state.set("charts", (await ctx.state.get("charts")) - 1);
        await ctx.state.set("armed", false);
      }
      return null;
    },
  })
  .provide(chart, {
    async pin({ at, armed }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const flight = await ctx.use.deck.read(null);
      if (flight.closed || at !== flight.elapsed || !await ctx.state.get("charts") || armed === await ctx.state.get("armed"))
        throw fail("conflict", ctx.t("refresh"));
      await ctx.state.set("armed", armed);
      await ctx.show({ type: "text", text: { key: armed ? "pinned" : "unpinned" } });
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx) {
      const flight = await ctx.use.deck.read(null);
      if (flight.closed) return [];
      const count = await ctx.state.get("charts"), armed = await ctx.state.get("armed");
      const blocks: BlockInput[] = [{
        type: "card", title: { key: "title", values: { count } }, text: { key: armed ? "on" : "tip" },
        rows: flight.forecast.map((key, index) => ({
          name: index ? { key: "later", values: { count: index } } : { key: "now" }, value: { key },
        })),
      }];
      if (count) blocks.push({ type: "choices", options: [{
        label: { key: armed ? "cancel" : "pin" }, call: "windpost-chart@1/pin", input: { at: flight.elapsed, armed: !armed },
      }] });
      return blocks.map((block) => ({ place: "panel" as const, block }));
    },
  });
