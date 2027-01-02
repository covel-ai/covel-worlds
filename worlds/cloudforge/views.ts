import type { BlockInput } from "#kernel";
import {
  artifacts,
  availableTrials,
  breakthroughCleanTarget,
  breakthroughMinQi,
  breakthroughReadiness,
  canForge,
  canOpenEarlyTrial,
  charterPrice,
  combatPower,
  dayInfo,
  decrees,
  envoyThreat,
  forgeRecipes,
  gorgeThreat,
  isMarketSqueezed,
  isTrialForced,
  linDebtCost,
  marketPrices,
  maxHeat,
  maxQi,
  maxVitality,
  meditateGain,
  mineYield,
  places,
  starSandPrice,
  steadfastCount,
  type Artifact,
  type Place,
  type Trial,
} from "./season.ts";
import {
  currentPlace,
  formatDay,
  placeName,
  readInventory,
  realmName,
  trustName,
  type C,
  type InventorySnapshot,
  type Sect,
} from "./state.ts";

export interface ActionChoice {
  action: string;
  label: string;
}

export type PreparedTurn = Awaited<ReturnType<typeof prepare>>;

function forgeLabelKey(id: Artifact, usesEmberCore: boolean): string {
  if (id === "cloudforge_blade") {
    return usesEmberCore ? "act_forge_blade_ember" : "act_forge_blade_sand";
  }
  return "act_forge_" + id;
}

function breakthroughLabelKey(clean: boolean, usePill: boolean, vitality: number): string {
  if (clean) return usePill ? "act_breakthrough_pill" : "act_breakthrough_clean";
  return vitality <= 1 ? "act_breakthrough_danger" : "act_breakthrough_strain";
}

function trialPreviewValues(ctx: C, result: Trial) {
  return { score: result.score, need: result.threshold, verdict: ctx.t("end_" + result.outcome) };
}

export function trialPreviewRow(ctx: C, trial: Trial) {
  return { name: { key: "row_" + trial.path }, value: ctx.t("row_trial_preview", trialPreviewValues(ctx, trial)) };
}

export function endingSummaryRows(ctx: C, s: Sect) {
  return [
    { name: { key: "row_realm" }, value: realmName(ctx, s.realm) },
    { name: { key: "row_forged" }, value: s.forged.map((id) => ctx.t("item_" + id)).join(" / ") || ctx.t("none") },
    { name: { key: "row_bonds" }, value: `${steadfastCount(s.trust)} / 3` },
  ];
}

function statusLabel(ctx: C, s: Sect, forcedTrial: boolean): string {
  if (s.ending) return ctx.t("status_ended", { ending: ctx.t("end_" + s.ending) });
  if (s.decree === "none") return ctx.t("status_decree");
  if (s.vitality <= 0) return ctx.t("status_collapsed");
  if (s.trialOpen) return ctx.t(forcedTrial ? "status_trial_forced" : "status_trial");
  if (forcedTrial) return ctx.t("status_forced");
  return ctx.t("status_active");
}

async function readTurnState(ctx: C) {
  const [s, place, clock, bag] = await Promise.all([
    ctx.state.get("sect"),
    currentPlace(ctx),
    ctx.use.time.now(null),
    ctx.use.items.list(null),
  ]);
  return {
    s,
    place,
    clock,
    inv: readInventory(bag, s.itemIds),
    forcedTrial: isTrialForced(s, clock.elapsed),
  };
}

function addSiteActions(
  ctx: C,
  s: Sect,
  place: Place,
  inv: InventorySnapshot,
  power: number,
  earlyTrial: boolean,
  add: (action: string, label: string, side?: boolean) => void,
) {
  if (place === "hearth") {
    add("stoke", ctx.t("act_stoke", { heat: Math.min(maxHeat, s.heat + 2) }));
    for (const id of artifacts) {
      if (s.forged.includes(id)) continue;
      const check = canForge(forgeRecipes[id], s.heat, inv);
      if (check.ok) add("forge." + id, ctx.t(forgeLabelKey(id, check.usesEmberCore)));
    }
    if (inv.coal > 0 && s.heat < maxHeat) add("use_coal", ctx.t("act_use_coal"), true);
    if (earlyTrial) add("open_trial", ctx.t("act_open_trial_early"));
    return;
  }

  if (place === "terrace") {
    const gain = meditateGain(s.trust.su, inv.gear.hasMirror);
    add("meditate", ctx.t("act_meditate", { gain }));
    if (s.realm < 2 && s.qi >= breakthroughMinQi) {
      const br = breakthroughReadiness(s.qi, s.trust.su, inv.gear.hasMirror, inv.dewPill);
      const key = breakthroughLabelKey(br.clean, br.usePill, s.vitality);
      add("breakthrough", ctx.t(key, { ready: br.total, need: breakthroughCleanTarget }));
    }
    if (!s.wardMended && inv.lotus >= 1) add("mend_ward", ctx.t("act_mend_ward"));
    if (inv.lotus >= 2 && inv.stone >= 1) add("brew_pill", ctx.t("act_brew_pill"), true);
    return;
  }

  if (place === "gorge") {
    const yieldInfo = mineYield(s.trust.lin, inv.gear.hasFrostVest);
    const mineKey = yieldInfo.vitalityCost ? "act_mine_cost" : "act_mine_safe";
    add("mine", ctx.t(mineKey, { count: yieldInfo.iron }));
    add("forage", ctx.t("act_forage"));
    if (!s.gorgeCleared) {
      add("patrol", ctx.t("act_patrol", { power, need: gorgeThreat(s.pressure) }));
    }
    if (!s.linDebtPaid && inv.stone >= linDebtCost) {
      add("aid_lin", ctx.t("act_aid_lin", { cost: linDebtCost }));
    }
    return;
  }

  if (place === "market") {
    const sandCost = starSandPrice(s.pressure);
    const guildCost = charterPrice(s.pressure);
    if (!s.guildCharter && inv.stone >= guildCost) add("guild_charter", ctx.t("act_guild_charter", { cost: guildCost }));
    if (inv.stone >= sandCost) add("buy.star_sand", ctx.t("act_buy_sand", { cost: sandCost }));
    if (!inv.hasFrostVestOwned && inv.stone >= marketPrices.frostVest) {
      add("buy.frost_vest", ctx.t("act_buy_vest", { cost: marketPrices.frostVest }));
    }
    if (inv.stone >= marketPrices.dewPill) add("buy.dew_pill", ctx.t("act_buy_pill", { cost: marketPrices.dewPill }), true);
    if (inv.stone >= marketPrices.coal) add("buy.coal", ctx.t("act_buy_coal", { cost: marketPrices.coal }), true);
    if (inv.iron >= 1) add("sell.iron", ctx.t("act_sell_iron", { gain: marketPrices.ironSell }), true);
    if (inv.lotus >= 1) add("sell.lotus", ctx.t("act_sell_lotus", { gain: marketPrices.lotusSell }), true);
    return;
  }

  if (!s.parleyed) add("parley", ctx.t("act_parley"));
  if (!s.envoyBeaten) add("duel_envoy", ctx.t("act_duel_envoy", { power, need: envoyThreat }));
  add("vassal_pact", ctx.t("act_vassal_pact"), true);
}

export async function prepare(ctx: C) {
  const state = await readTurnState(ctx);
  const { s, place, clock, inv, forcedTrial } = state;
  const trials = availableTrials(s, inv.gear, inv.hasDeed);
  const power = combatPower(s, inv.gear);
  const primary: ActionChoice[] = [];
  const secondary: ActionChoice[] = [];
  const add = (action: string, label: string, side = false) => {
    (side ? secondary : primary).push({ action, label });
  };

  const turn = { ...state, power, trials, primary, secondary };
  if (s.ending) return turn;

  if (s.decree === "none") {
    for (const id of decrees) add("decree." + id, ctx.t("decree_" + id));
  } else if (s.vitality <= 0) {
    add("seal_hearth", ctx.t("act_seal_hearth"));
  } else if (s.trialOpen) {
    for (const trial of trials) {
      add("trial." + trial.path, ctx.t("act_trial_" + trial.path, trialPreviewValues(ctx, trial)));
    }
    add("vassal_pact", ctx.t("act_vassal_pact"), true);
    if (!forcedTrial) add("trial.back", ctx.t("act_trial_back"), true);
  } else if (forcedTrial) {
    add("open_trial", ctx.t("act_open_trial_forced"));
  } else {
    addSiteActions(ctx, s, place, inv, power, canOpenEarlyTrial(s, clock.elapsed), add);
    if (s.vitality < maxVitality) {
      add("rest", ctx.t("act_rest"), s.vitality > 1);
      if (inv.dewPill > 0) add("use_pill", ctx.t("act_use_pill"), s.vitality > 1);
    }
    for (const dest of places) {
      if (dest !== place) add("go." + dest, ctx.t("act_go", { place: placeName(ctx, dest) }));
    }
  }

  return turn;
}

export async function buildFacts(ctx: C): Promise<Record<string, string>> {
  const { s, place, clock, inv, forcedTrial } = await readTurnState(ctx);
  const forgedNames = s.forged.map((id) => ctx.t("item_" + id)).join(", ") || ctx.t("none");
  return {
    ...(s.ending ? { "cloudforge/verdict": ctx.t("epilogue_" + s.ending) } : {}),
    "cloudforge/state": ctx.t("fact_state", {
      place: placeName(ctx, place),
      day: formatDay(ctx, clock.elapsed),
      realm: realmName(ctx, s.realm),
      qi: s.qi,
      vitality: s.vitality,
      heat: s.heat,
      pressure: s.pressure,
      stone: inv.stone,
      forged: forgedNames,
      status: statusLabel(ctx, s, forcedTrial),
    }),
    "cloudforge/disciples": ctx.t("fact_disciples", {
      shen: trustName(ctx, s.trust.shen),
      su: trustName(ctx, s.trust.su),
      lin: trustName(ctx, s.trust.lin, s.linSpooked),
      ward: ctx.t(s.wardMended ? "yes" : "no"),
      deed: ctx.t(inv.hasDeed ? "yes" : "no"),
      charter: ctx.t(s.guildCharter ? "yes" : "no"),
      envoy: ctx.t(s.envoyBeaten ? "yes" : "no"),
    }),
  };
}

export async function renderView(ctx: C): Promise<{ place: "ideas" | "panel"; block: BlockInput }[]> {
  const { s, place, clock, inv, power, trials, primary, secondary } = await prepare(ctx);
  const at = clock.elapsed;
  const buttons = (opts: ActionChoice[]): BlockInput => ({
    type: "choices",
    options: opts.map(({ action, label }) => ({
      label,
      call: "cloudforge@1/act",
      input: { action, revision: s.revision, at },
    })),
  });

  if (s.ending) {
    return [{
      place: "panel",
      block: {
        type: "card",
        title: { key: "end_" + s.ending },
        text: { key: "again" },
        rows: endingSummaryRows(ctx, s),
      },
    }];
  }

  if (s.decree === "none") {
    return [
      { place: "ideas", block: { type: "text", text: { key: "prompt_decree" } } },
      { place: "ideas", block: buttons(primary) },
      {
        place: "panel",
        block: {
          type: "card",
          title: { key: "panel_title" },
          text: { key: "panel_decree_hint" },
          rows: [
            { name: { key: "decree_name_hearth" }, value: { key: "decree_detail_hearth" } },
            { name: { key: "decree_name_market" }, value: { key: "decree_detail_market" } },
            { name: { key: "decree_name_inner" }, value: { key: "decree_detail_inner" } },
          ],
        },
      },
    ];
  }

  const info = dayInfo(at);
  const headline = ctx.t("headline", {
    place: placeName(ctx, place),
    day: formatDay(ctx, at),
    remaining: info.remaining,
    realm: realmName(ctx, s.realm),
    qi: s.qi,
    vitality: s.vitality,
    heat: s.heat,
    pressure: s.pressure,
    stone: inv.stone,
  });

  const suRow = s.wardMended
    ? ctx.t("row_with_tag", { head: trustName(ctx, s.trust.su), tag: ctx.t("tag_ward") })
    : trustName(ctx, s.trust.su);
  const linRow = inv.hasDeed
    ? ctx.t("row_with_tag", { head: trustName(ctx, s.trust.lin, s.linSpooked), tag: ctx.t("tag_deed") })
    : trustName(ctx, s.trust.lin, s.linSpooked);

  const blocks: { place: "ideas" | "panel"; block: BlockInput }[] = [
    { place: "ideas", block: { type: "text", text: headline } },
    { place: "ideas", block: buttons(primary) },
    {
      place: "panel",
      block: {
        type: "card",
        title: { key: "ledger_title", values: { day: formatDay(ctx, at) } },
        text: ctx.t(isMarketSqueezed(s.pressure) ? "ledger_squeezed" : "ledger_note", {
          iron: inv.iron,
          lotus: inv.lotus,
          sand: inv.starSand,
          ember: inv.emberCore,
        }),
        rows: [
          { name: { key: "row_realm" }, value: ctx.t("val_realm_qi", { realm: realmName(ctx, s.realm), qi: s.qi, max: maxQi }) },
          { name: { key: "row_vitals" }, value: ctx.t("val_vitals", { vitality: s.vitality, heat: s.heat, pressure: s.pressure }) },
          { name: { key: "cast_hearth" }, value: trustName(ctx, s.trust.shen) },
          { name: { key: "cast_terrace" }, value: suRow },
          { name: { key: "cast_gorge" }, value: linRow },
          { name: { key: "cast_market" }, value: ctx.t(s.guildCharter ? "tag_charter" : "tag_neutral") },
        ],
      },
    },
  ];

  if (trials.length) {
    const rows = trials.map((trial) => trialPreviewRow(ctx, trial));
    if (!trials.some((trial) => trial.path === "compact")) {
      rows.push({ name: { key: "row_compact" }, value: ctx.t(s.parleyed ? "compact_needs_weight" : "compact_unknown") });
    }
    blocks.push({
      place: "panel",
      block: {
        type: "card",
        title: { key: "audit_title" },
        text: { key: "audit_tip" },
        rows: [
          { name: { key: "row_combat" }, value: String(power) },
          ...rows,
        ],
      },
    });
  }

  if (secondary.length) blocks.push({ place: "panel", block: buttons(secondary) });
  return blocks;
}
