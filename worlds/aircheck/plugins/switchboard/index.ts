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

const patch = defineContract("aircheck-patch@1", {
  methods: {
    take: {
      input: z.strictObject({ round: z.int(), line: z.string() }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

export default definePlugin({
  id: "aircheck.switchboard",
  uses: { desk, locks: every(activity) },
})
  .provide(patch, {
    async take(input, ctx) {
      await requireUnlocked(ctx.use.locks);
      await ctx.use.desk.screen(input);
      await ctx.show({ type: "text", text: { key: "patched", values: { line: input.line.toUpperCase() } } });
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx) {
      const current = await ctx.use.desk.read(null);
      if (current.ending) return [];
      const panels: BlockInput[] = [{
        type: "card", title: { key: "title" }, text: { key: current.screened ? "used" : "tip" },
      }];
      if (!current.screened && current.available.length) panels.push({
        type: "choices", options: current.available.map((line) => ({
          label: { key: "take", values: { line: line.toUpperCase() } }, call: "aircheck-patch@1/take",
          input: { round: current.round, line },
        })),
      });
      return panels.map((block) => ({ place: "panel" as const, block }));
    },
  });
