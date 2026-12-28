import { z } from "zod";
import { defineContract, definePlugin, every, fail, view, type BlockInput } from "#kernel";
import { activity, requireUnlocked } from "#contracts/activity";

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

const fader = defineContract("aircheck-fader@1", {
  methods: {
    set: {
      input: z.strictObject({ armed: z.boolean() }), output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

export default definePlugin({
  id: "aircheck.delay",
  uses: { desk, locks: every(activity) },
  state: { armed: z.boolean().default(false), used: z.boolean().default(false) },
})
  .provide(delay, {
    async armed(_, ctx) { return ctx.state.get("armed"); },
    async cut(_, ctx) {
      if (!await ctx.state.get("armed") || await ctx.state.get("used")) throw fail("conflict", ctx.t("used"));
      await ctx.state.set("armed", false);
      await ctx.state.set("used", true);
      await ctx.show({ type: "text", text: { key: "cut" } });
      return null;
    },
  })
  .provide(fader, {
    async set({ armed }, ctx) {
      await requireUnlocked(ctx.use.locks);
      if ((await ctx.use.desk.read(null)).ending || await ctx.state.get("used") || await ctx.state.get("armed") === armed)
        throw fail("conflict", ctx.t("refresh"));
      await ctx.state.set("armed", armed);
      await ctx.show({ type: "text", text: { key: armed ? "on" : "off" } });
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx) {
      if ((await ctx.use.desk.read(null)).ending) return [];
      const used = await ctx.state.get("used"), armed = await ctx.state.get("armed");
      const panels: BlockInput[] = [{
        type: "card", title: { key: "title" }, text: { key: used ? "used" : armed ? "on" : "intro" },
      }];
      if (!used) panels.push({ type: "choices", options: [{
        label: { key: armed ? "cancel" : "arm" }, call: "aircheck-fader@1/set", input: { armed: !armed },
      }] });
      return panels.map((block) => ({ place: "panel" as const, block }));
    },
  });
