import { definePlugin, view } from "#kernel";
import { changes } from "#contracts/changes";
import { facts } from "#contracts/facts";
import { values } from "#contracts/values";
import { runAction } from "./actions.ts";
import { applyElapsedPulse, handleSceneMove, hearthActions, scores, state, uses } from "./state.ts";
import { buildFacts, renderView } from "./views.ts";

export default definePlugin({ id: "cloudforge.hearth", uses, state })
  .provide(hearthActions, {
    act: (input, ctx) => runAction(ctx, input),
  })
  .provide(changes, {
    async changed({ id, now }, ctx) {
      if (id === "elapsed" && typeof now === "number") {
        await applyElapsedPulse(ctx, now);
      } else if (id === "place") {
        await handleSceneMove(ctx, now);
      }
      return null;
    },
  })
  .provide(values, {
    values: async (_, ctx) => scores(await ctx.state.get("sect")),
  })
  .provide(facts, {
    tell: (_, ctx) => buildFacts(ctx),
    check: async (_, ctx) => ctx.t("rule"),
  })
  .provide(view, {
    show: (_, ctx) => renderView(ctx),
  });
