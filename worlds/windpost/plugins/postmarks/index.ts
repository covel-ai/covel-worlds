import { z } from "zod";
import { defineContract, definePlugin, view, type BlockInput } from "#kernel";
import { items } from "#contracts/items";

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

const stops = ["glass", "bells", "loom", "eye"];

export default definePlugin({
  id: "windpost.postmarks",
  uses: { items },
  state: { stamps: z.array(z.strictObject({ port: z.string(), shift: z.int() })).default([]) },
})
  .provide(crew, {
    async status() { return { seats: 0, lift: false, saved: 0 }; },
    async land({ place, elapsed }, ctx) {
      const stamps = await ctx.state.get("stamps");
      if (!stops.includes(place) || stamps.some((s) => s.port === place)) return null;
      stamps.push({ port: place, shift: elapsed });
      await ctx.state.set("stamps", stamps);
      await ctx.show({ type: "text", text: { key: "stamp", values: { name: ctx.t(place), clue: ctx.t("line_" + place) } } });
      if (stamps.length === 4) {
        await ctx.use.items.gain({ name: "flask", count: 1 });
        await ctx.show({ type: "card", title: { key: "promise" }, text: { key: "full" } });
      }
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx): Promise<{ place: "panel"; block: BlockInput }[]> {
      const stamps = await ctx.state.get("stamps");
      return [{ place: "panel", block: {
        type: "card", title: { key: "title", values: { count: stamps.length } },
        text: { key: stamps.length < 4 ? "tip" : "full" },
        rows: stops.map((port) => {
          const stamp = stamps.find((s) => s.port === port);
          return {
            name: { key: port }, value: stamp ? { key: "impression", values: { at: stamp.shift, line: ctx.t("line_" + port) } } : { key: "blank" },
          };
        }),
      } }];
    },
  });
