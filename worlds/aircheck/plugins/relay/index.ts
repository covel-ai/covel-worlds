import { z } from "zod";
import { defineContract, definePlugin, every, fail, view, type BlockInput } from "#kernel";
import { activity, requireUnlocked } from "#contracts/activity";
import { items } from "#contracts/items";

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

const network = defineContract("aircheck-network@1", {
  methods: {
    send: {
      input: z.strictObject({ round: z.int(), task: z.enum(["relay", "supply"]) }),
      output: z.null(), effect: "write", callers: ["player"],
    },
  },
});

const response = z.strictObject({ story: z.string(), verdict: z.string(), leak: z.boolean() });

export default definePlugin({
  id: "aircheck.relay",
  uses: { desk, locks: every(activity), items },
  state: {
    calls: z.array(response).default([]), ready: z.boolean().default(false), blocks: z.int().default(0),
  },
})
  .provide(audience, {
    async respond(input, ctx) {
      const calls = [...await ctx.state.get("calls"), input];
      await ctx.state.set("calls", calls);
      const ready = calls.length < 3 && !input.leak && input.verdict === "verified";
      await ctx.state.set("ready", ready);
      await ctx.show({ type: "text", text: { key: input.leak ? "lost" : input.verdict !== "verified" ? input.verdict : "call_" + input.story } });
      if (ready) await ctx.show({ type: "text", text: { key: "offer" } });
      return null;
    },
    async helped(_, ctx) { return ctx.state.get("blocks"); },
  })
  .provide(network, {
    async send({ round, task }, ctx) {
      await requireUnlocked(ctx.use.locks);
      const current = await ctx.use.desk.read(null);
      if (current.ending || current.round !== round || !await ctx.state.get("ready"))
        throw fail("conflict", ctx.t("gone"));
      await ctx.state.set("ready", false);
      if (task === "relay") await ctx.state.set("blocks", (await ctx.state.get("blocks")) + 1);
      else await ctx.use.items.gain({ name: "leader", count: 1 });
      await ctx.show({ type: "text", text: { key: "sent_" + task } });
      return null;
    },
  })
  .provide(view, {
    async show(_, ctx) {
      const calls = await ctx.state.get("calls");
      const panels: BlockInput[] = [{
        type: "card", title: { key: "title", values: { count: await ctx.state.get("blocks") } },
        text: { key: calls.length < 3 ? "tip" : "closed" },
        rows: calls.map((item, index) => ({
          name: { key: "slot", values: { number: index + 1 } },
          value: { key: item.leak ? "lost" : item.verdict === "verified" ? "call_" + item.story : item.verdict },
        })),
      }];
      if (await ctx.state.get("ready")) panels.push({ type: "choices", options: ["relay", "supply"].map((task) => ({
        label: { key: task }, call: "aircheck-network@1/send", input: { task, round: calls.length },
      })) });
      return panels.map((block) => ({ place: "panel" as const, block }));
    },
  });
