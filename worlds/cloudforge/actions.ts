import { fail } from "#kernel";
import { requireUnlocked } from "#contracts/activity";
import {
  breakthroughReadiness,
  canForge,
  charterPrice,
  clamp,
  decreeSpecs,
  envoyThreat,
  forgeHeatCost,
  forgeRecipes,
  foundationPeakQi,
  gorgeThreat,
  linDebtCost,
  maxHeat,
  maxPressure,
  maxQi,
  maxTrust,
  maxVitality,
  meditateGain,
  mineYield,
  placeCast,
  starSandPrice,
  type Artifact,
  type Decree,
  type Ending,
  type Place,
} from "./season.ts";
import {
  applyElapsedPulse,
  commitSect,
  consumeTracked,
  grantTracked,
  placeName,
  scores,
  show,
  syncDiscipleRelation,
  syncRivalRelation,
  type C,
  type ScoreMap,
  type Sect,
} from "./state.ts";
import { endingSummaryRows, prepare, trialPreviewRow, type PreparedTurn } from "./views.ts";

const disciples = ["shen-yan", "su-qinghe", "lin-qiu"];

async function finishDay(ctx: C, s: Sect, before: ScoreMap, collapsedVitality = false) {
  await commitSect(ctx, s, before);
  if (collapsedVitality) await show(ctx, "crisis_vitality");
  await ctx.use.time.skip({ parts: 1 });
}

async function conclude(ctx: C, s: Sect, before: ScoreMap, ending: Ending, detail: string) {
  s.ending = ending;
  s.trialOpen = false;
  await commitSect(ctx, s, before);
  await syncRivalRelation(ctx, ending);
  if (ending === "banked") await ctx.use.scene.move({ place: "hearth", present: disciples });
  else if (ending === "annexed") await ctx.use.scene.cast({ leave: disciples });
  else if (ending === "ascendant" || ending === "sovereign" || ending === "pyrrhic") {
    await ctx.use.scene.cast({ leave: ["yan-mo"] });
  }
  await ctx.show({
    type: "card",
    title: { key: "end_" + ending },
    text: { key: "epilogue_" + ending },
    rows: [
      { name: { key: "row_outcome" }, value: detail },
      ...endingSummaryRows(ctx, s),
      { name: { key: "row_epilogue" }, value: { key: "epilogue_hint" } },
    ],
  });
}

async function applyDecree(ctx: C, turn: PreparedTurn, before: ScoreMap, chosen: Decree) {
  const { s, clock } = turn;
  const spec = decreeSpecs[chosen];
  s.decree = chosen;
  s.heat = spec.heat;
  s.qi = spec.qi;
  s.realm = spec.realm;
  s.vitality = spec.vitality;
  s.pressure = spec.pressure;
  s.trust = { ...spec.trust };

  if (spec.bonusStone) await ctx.use.items.gain({ name: "stone", count: spec.bonusStone });
  if (spec.bonusIron) await ctx.use.items.gain({ name: "iron", count: spec.bonusIron });
  if (spec.bonusPill) await ctx.use.items.gain({ name: "dew_pill", count: spec.bonusPill });

  await commitSect(ctx, s, before);
  if (spec.trust.shen > 0) await syncDiscipleRelation(ctx, "shen", spec.trust.shen);
  if (spec.trust.su > 0) await syncDiscipleRelation(ctx, "su", spec.trust.su);
  if (spec.trust.lin > 0) await syncDiscipleRelation(ctx, "lin", spec.trust.lin);
  await show(ctx, "picked_" + chosen);

  if (clock.elapsed > 0) await applyElapsedPulse(ctx, clock.elapsed);
}

async function applyTravel(ctx: C, s: Sect, dest: Place) {
  const first = !s.visited.includes(dest);
  if (first) s.visited.push(dest);
  await ctx.state.set("sect", s);
  await ctx.use.scene.move({ place: dest, present: [placeCast[dest]] });

  if (first) {
    await ctx.show({
      type: "card",
      title: placeName(ctx, dest),
      text: { key: "arrive_" + dest },
      rows: [{ name: { key: "cast_" + dest }, value: { key: "advice_" + dest } }],
    });
    return;
  }
  const backKey = dest === "watch" && s.envoyBeaten ? "back_watch_humbled" : "back_" + dest;
  await show(ctx, backKey);
}

async function applyForge(ctx: C, turn: PreparedTurn, before: ScoreMap, id: Artifact) {
  const { s, inv } = turn;
  const recipe = forgeRecipes[id];
  const check = canForge(recipe, s.heat, inv);
  if (!check.ok) throw fail("conflict", ctx.t("refresh"));

  if (recipe.iron > 0) await ctx.use.items.lose({ id: "iron", count: recipe.iron });
  if (recipe.lotus > 0) await ctx.use.items.lose({ id: "lotus", count: recipe.lotus });
  if (check.usesEmberCore) await consumeTracked(ctx, s, "ember_core", 1);
  else if (recipe.starSand > 0) await consumeTracked(ctx, s, "star_sand", recipe.starSand);

  s.heat = clamp(s.heat - forgeHeatCost(recipe, s.trust.shen), 0, maxHeat);
  const prevShen = s.trust.shen;
  s.trust.shen = clamp(s.trust.shen + 1, 0, maxTrust);
  s.forged.push(id);
  await grantTracked(ctx, s, id, { slot: recipe.slot, equip: true });

  await show(ctx, "done_forge_" + id, { heat: s.heat });
  if (s.trust.shen !== prevShen) await syncDiscipleRelation(ctx, "shen", s.trust.shen);
  await finishDay(ctx, s, before);
}

async function applyMarketTrade(ctx: C, turn: PreparedTurn, before: ScoreMap, action: string) {
  const { s } = turn;
  if (action === "guild_charter") {
    const cost = charterPrice(s.pressure);
    await ctx.use.items.lose({ id: "stone", count: cost });
    s.guildCharter = true;
    s.pressure = clamp(s.pressure - 1, 0, maxPressure);
    await ctx.use.relations.set({
      from: "master",
      to: "gu-xuan",
      label: ctx.t("rel_witness"),
      attitude: "ally",
      mutual: true,
      note: ctx.t("note_guild_charter"),
    });
    await show(ctx, "done_guild_charter", { cost, pressure: s.pressure });
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "buy.star_sand") {
    const cost = starSandPrice(s.pressure);
    await ctx.use.items.lose({ id: "stone", count: cost });
    await grantTracked(ctx, s, "star_sand");
    await commitSect(ctx, s, before);
    await show(ctx, "done_buy_sand", { cost });
    return;
  }

  if (action === "buy.coal") {
    await ctx.use.items.buy({ name: "coal", count: 1 });
    await commitSect(ctx, s, before);
    await show(ctx, "done_buy_coal");
    return;
  }

  if (action === "buy.dew_pill") {
    await ctx.use.items.buy({ name: "dew_pill", count: 1 });
    await commitSect(ctx, s, before);
    await show(ctx, "done_buy_pill");
    return;
  }

  if (action === "buy.frost_vest") {
    await ctx.use.items.buy({ name: "frost_vest", count: 1 });
    const after = await ctx.use.items.list(null);
    const vest = after.find((i) => i.id === "frost_vest");
    if (vest && !vest.equipped) await ctx.use.items.equip({ id: vest.id });
    await commitSect(ctx, s, before);
    await show(ctx, "done_buy_vest");
    return;
  }

  if (action === "sell.iron") {
    await ctx.use.items.sell({ id: "iron", count: 1 });
    await commitSect(ctx, s, before);
    await show(ctx, "done_sell_iron");
    return;
  }

  await ctx.use.items.sell({ id: "lotus", count: 1 });
  await commitSect(ctx, s, before);
  await show(ctx, "done_sell_lotus");
}

async function applyTrialAction(ctx: C, turn: PreparedTurn, before: ScoreMap, action: string) {
  const { s, trials, forcedTrial } = turn;

  if (action === "open_trial") {
    s.trialOpen = true;
    await ctx.state.set("sect", s);
    const attendees = [...disciples, "yan-mo", ...(s.guildCharter ? ["gu-xuan"] : [])];
    await ctx.use.scene.move({ place: "hearth", present: attendees });

    await ctx.show({
      type: "card",
      title: { key: "trial_title" },
      text: { key: forcedTrial ? "trial_intro_forced" : "trial_intro_early" },
      rows: trials.map((trial) => trialPreviewRow(ctx, trial)),
    });
    return;
  }

  if (action === "trial.back") {
    s.trialOpen = false;
    await ctx.state.set("sect", s);
    await ctx.use.scene.move({ place: "hearth", present: ["shen-yan"] });
    await show(ctx, "trial_deferred");
    return;
  }

  const trial = trials.find(({ path }) => action === "trial." + path);
  if (trial) {
    const { path, score, threshold, outcome } = trial;
    await conclude(ctx, s, before, outcome, ctx.t("summary_" + path, { score, need: threshold }));
    return;
  }

  if (action === "vassal_pact") {
    await conclude(ctx, s, before, "vassal", ctx.t("summary_vassal"));
    return;
  }

  if (action === "seal_hearth") {
    await conclude(ctx, s, before, "banked", ctx.t("summary_banked"));
  }
}

async function applyFieldAction(ctx: C, turn: PreparedTurn, before: ScoreMap, action: string) {
  const { s, inv, power } = turn;

  if (action === "stoke") {
    s.heat = clamp(s.heat + 2, 0, maxHeat);
    const prev = s.trust.shen;
    s.trust.shen = clamp(s.trust.shen + 1, 0, maxTrust);
    await show(ctx, "done_stoke", { heat: s.heat });
    if (s.trust.shen !== prev) await syncDiscipleRelation(ctx, "shen", s.trust.shen);
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "use_coal") {
    await ctx.use.items.lose({ id: "coal", count: 1 });
    s.heat = clamp(s.heat + 2, 0, maxHeat);
    await commitSect(ctx, s, before);
    await show(ctx, "done_use_coal", { heat: s.heat });
    return;
  }

  if (action === "use_pill") {
    await ctx.use.items.lose({ id: "dew_pill", count: 1 });
    s.vitality = clamp(s.vitality + 2, 0, maxVitality);
    await commitSect(ctx, s, before);
    await show(ctx, "done_use_pill", { vitality: s.vitality });
    return;
  }

  if (action === "rest") {
    s.vitality = clamp(s.vitality + 2, 0, maxVitality);
    await show(ctx, "done_rest", { vitality: s.vitality });
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "meditate") {
    const gain = meditateGain(s.trust.su, inv.gear.hasMirror);
    s.qi = clamp(s.qi + gain, 0, maxQi);
    let promoted = false;
    if (s.realm === 0 && s.qi >= foundationPeakQi) {
      s.realm = 1;
      promoted = true;
    }
    await show(ctx, promoted ? "done_meditate_peak" : "done_meditate", { gain, qi: s.qi });
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "breakthrough") {
    const br = breakthroughReadiness(s.qi, s.trust.su, inv.gear.hasMirror, inv.dewPill);
    if (br.usePill) await ctx.use.items.lose({ id: "dew_pill", count: 1 });
    s.realm = 2;
    s.pressure = clamp(s.pressure - 2, 0, maxPressure);
    if (br.clean) {
      s.vitality = clamp(s.vitality + 1, 0, maxVitality);
      const prev = s.trust.su;
      s.trust.su = clamp(s.trust.su + 1, 0, maxTrust);
      await show(ctx, br.usePill ? "done_breakthrough_pill" : "done_breakthrough_clean");
      if (s.trust.su !== prev) await syncDiscipleRelation(ctx, "su", s.trust.su);
    } else {
      s.vitality = clamp(s.vitality - 1, 0, maxVitality);
      await show(ctx, "done_breakthrough_strain", { vitality: s.vitality });
    }
    await finishDay(ctx, s, before, s.vitality <= 0);
    return;
  }

  if (action === "mend_ward") {
    await ctx.use.items.lose({ id: "lotus", count: 1 });
    s.wardMended = true;
    s.pressure = clamp(s.pressure - 2, 0, maxPressure);
    s.trust.su = clamp(s.trust.su + 2, 0, maxTrust);
    await syncDiscipleRelation(ctx, "su", s.trust.su);
    await show(ctx, "done_mend_ward", { pressure: s.pressure });
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "brew_pill") {
    await ctx.use.items.lose({ id: "lotus", count: 2 });
    await ctx.use.items.lose({ id: "stone", count: 1 });
    await ctx.use.items.gain({ name: "dew_pill", count: 1 });
    const prev = s.trust.su;
    s.trust.su = clamp(s.trust.su + 1, 0, maxTrust);
    if (s.trust.su !== prev) await syncDiscipleRelation(ctx, "su", s.trust.su);
    await show(ctx, "done_brew_pill");
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "mine") {
    const y = mineYield(s.trust.lin, inv.gear.hasFrostVest);
    await ctx.use.items.gain({ name: "iron", count: y.iron });
    s.vitality = clamp(s.vitality - y.vitalityCost, 0, maxVitality);
    await show(ctx, y.vitalityCost ? "done_mine_cost" : "done_mine_safe", { count: y.iron, vitality: s.vitality });
    await finishDay(ctx, s, before, s.vitality <= 0);
    return;
  }

  if (action === "forage") {
    await ctx.use.items.gain({ name: "lotus", count: 2 });
    const prev = s.trust.lin;
    if (s.trust.lin < 2) s.trust.lin = clamp(s.trust.lin + 1, 0, maxTrust);
    if (s.trust.lin !== prev) {
      s.linSpooked = false;
      await syncDiscipleRelation(ctx, "lin", s.trust.lin);
    }
    await show(ctx, "done_forage");
    await finishDay(ctx, s, before);
    return;
  }

  if (action === "patrol") {
    const need = gorgeThreat(s.pressure);
    if (power >= need) {
      s.gorgeCleared = true;
      s.pressure = clamp(s.pressure - 2, 0, maxPressure);
      s.linSpooked = false;
      const prev = s.trust.lin;
      s.trust.lin = clamp(s.trust.lin + 1, 0, maxTrust);
      await grantTracked(ctx, s, "deed");
      await ctx.use.items.gain({ name: "stone", count: 2 });
      if (s.trust.lin !== prev) await syncDiscipleRelation(ctx, "lin", s.trust.lin);
      await show(ctx, "done_patrol_win", { power, need, pressure: s.pressure });
    } else {
      s.vitality = clamp(s.vitality - 1, 0, maxVitality);
      s.pressure = clamp(s.pressure - 1, 0, maxPressure);
      await show(ctx, "done_patrol_loss", { power, need, vitality: s.vitality });
    }
    await finishDay(ctx, s, before, s.vitality <= 0);
    return;
  }

  if (action === "aid_lin") {
    await ctx.use.items.lose({ id: "stone", count: linDebtCost });
    s.linDebtPaid = true;
    s.linSpooked = false;
    s.trust.lin = clamp(s.trust.lin + 2, 0, maxTrust);
    await commitSect(ctx, s, before);
    await syncDiscipleRelation(ctx, "lin", s.trust.lin);
    await show(ctx, "done_aid_lin");
    return;
  }

  if (action === "parley") {
    s.parleyed = true;
    s.pressure = clamp(s.pressure - 1, 0, maxPressure);
    await show(ctx, "done_parley", { pressure: s.pressure });
    await finishDay(ctx, s, before);
    return;
  }

  if (power >= envoyThreat) {
    s.envoyBeaten = true;
    s.pressure = clamp(s.pressure - 3, 0, maxPressure);
    const prev = s.trust.shen;
    s.trust.shen = clamp(s.trust.shen + 1, 0, maxTrust);
    await grantTracked(ctx, s, "ember_core");
    if (s.trust.shen !== prev) await syncDiscipleRelation(ctx, "shen", s.trust.shen);
    await show(ctx, "done_duel_win", { power, need: envoyThreat, pressure: s.pressure });
  } else {
    s.vitality = clamp(s.vitality - 1, 0, maxVitality);
    s.pressure = clamp(s.pressure + 1, 0, maxPressure);
    await show(ctx, "done_duel_loss", { power, need: envoyThreat, vitality: s.vitality, pressure: s.pressure });
  }
  await finishDay(ctx, s, before, s.vitality <= 0);
}

export async function runAction(
  ctx: C,
  { action, revision, at }: { action: string; revision: number; at: number },
): Promise<null> {
  await requireUnlocked(ctx.use.locks);
  const turn = await prepare(ctx);
  const { s, clock, primary, secondary } = turn;
  if (s.ending) throw fail("conflict", ctx.t("ended_refresh"));
  const offered = [...primary, ...secondary].some((o) => o.action === action);
  if (s.revision !== revision || at !== clock.elapsed || !offered) {
    throw fail("conflict", ctx.t("refresh"));
  }

  const before = scores(s);
  s.revision += 1;

  if (action.startsWith("decree.")) {
    await applyDecree(ctx, turn, before, action.slice(7) as Decree);
  } else if (action.startsWith("go.")) {
    await applyTravel(ctx, s, action.slice(3) as Place);
  } else if (action.startsWith("forge.")) {
    await applyForge(ctx, turn, before, action.slice(6) as Artifact);
  } else if (action === "guild_charter" || action.startsWith("buy.") || action.startsWith("sell.")) {
    await applyMarketTrade(ctx, turn, before, action);
  } else if (action === "open_trial" || action.startsWith("trial.") || action === "vassal_pact" || action === "seal_hearth") {
    await applyTrialAction(ctx, turn, before, action);
  } else {
    await applyFieldAction(ctx, turn, before, action);
  }
  return null;
}
