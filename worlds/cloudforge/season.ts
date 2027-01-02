export const places = ["hearth", "terrace", "gorge", "market", "watch"] as const;
export type Place = (typeof places)[number];

export const decrees = ["hearth", "market", "inner"] as const;
export type Decree = (typeof decrees)[number];

export const artifacts = ["mist_sword", "cloud_mirror", "cloudforge_blade"] as const;
export type Artifact = (typeof artifacts)[number];

export const endings = [
  "ascendant",
  "compact",
  "charter",
  "sovereign",
  "pyrrhic",
  "vassal",
  "annexed",
  "banked",
] as const;
export type Ending = (typeof endings)[number];

export const seasonLimit = 10;
export const trialEarlyElapsed = 7; // elapsed 7 = Mist-Opening Day 8
export const rivalPulseElapsed = [2, 5, 8] as const; // Calendar Days 3, 6, 9

export const maxVitality = 4;
export const maxHeat = 6;
export const maxPressure = 8;
export const maxQi = 10;
export const maxTrust = 3;

export const envoyThreat = 8;
export const linDebtCost = 3;
export const breakthroughMinQi = 6;
export const breakthroughCleanTarget = 8;
export const foundationPeakQi = 4;

export const marketPrices = {
  coal: 2,
  dewPill: 4,
  frostVest: 5,
  ironSell: 2,
  lotusSell: 2,
} as const;

export const placeCast: Record<Place, string> = {
  hearth: "shen-yan",
  terrace: "su-qinghe",
  gorge: "lin-qiu",
  market: "gu-xuan",
  watch: "yan-mo",
};

export function isPlace(value: unknown): value is Place {
  return typeof value === "string" && (places as readonly string[]).includes(value);
}

export interface Trust {
  shen: number;
  su: number;
  lin: number;
}

export interface GearSnapshot {
  weaponPower: number;
  armorPower: number;
  hasMirror: boolean;
  hasSovereignBlade: boolean;
  hasFrostVest: boolean;
}

export interface SectSnapshot {
  decree: Decree | "none";
  realm: number;
  qi: number;
  vitality: number;
  heat: number;
  pressure: number;
  trust: Trust;
  wardMended: boolean;
  linDebtPaid: boolean;
  linSpooked: boolean;
  gorgeCleared: boolean;
  guildCharter: boolean;
  parleyed: boolean;
  envoyBeaten: boolean;
  forged: string[];
  trialOpen: boolean;
  ending: string;
}

export interface DecreeSpec {
  heat: number;
  qi: number;
  realm: number;
  vitality: number;
  pressure: number;
  trust: Trust;
  bonusStone: number;
  bonusIron: number;
  bonusPill: number;
}

export const decreeSpecs: Record<Decree, DecreeSpec> = {
  hearth: {
    heat: 4,
    qi: 3,
    realm: 0,
    vitality: 3,
    pressure: 2,
    trust: { shen: 1, su: 0, lin: 0 },
    bonusStone: 2,
    bonusIron: 1,
    bonusPill: 0,
  },
  market: {
    heat: 2,
    qi: 2,
    realm: 0,
    vitality: 4,
    pressure: 3,
    trust: { shen: 0, su: 0, lin: 1 },
    bonusStone: 6,
    bonusIron: 0,
    bonusPill: 1,
  },
  inner: {
    heat: 1,
    qi: 5,
    realm: 1,
    vitality: 4,
    pressure: 1,
    trust: { shen: 0, su: 1, lin: 0 },
    bonusStone: 0,
    bonusIron: 0,
    bonusPill: 0,
  },
};

export interface RecipeSpec {
  id: Artifact;
  iron: number;
  lotus: number;
  starSand: number;
  altEmberCore: boolean;
  minHeat: number;
  heatDrain: number;
  slot: "weapon" | "talisman";
}

export const forgeRecipes: Record<Artifact, RecipeSpec> = {
  mist_sword: {
    id: "mist_sword",
    iron: 2,
    lotus: 0,
    starSand: 0,
    altEmberCore: false,
    minHeat: 3,
    heatDrain: 1,
    slot: "weapon",
  },
  cloud_mirror: {
    id: "cloud_mirror",
    iron: 1,
    lotus: 1,
    starSand: 1,
    altEmberCore: false,
    minHeat: 3,
    heatDrain: 1,
    slot: "talisman",
  },
  cloudforge_blade: {
    id: "cloudforge_blade",
    iron: 2,
    lotus: 0,
    starSand: 2,
    altEmberCore: true,
    minHeat: 5,
    heatDrain: 2,
    slot: "weapon",
  },
};

export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function dayInfo(elapsed: number) {
  const isWinterSeal = elapsed >= seasonLimit;
  return {
    isWinterSeal,
    day: Math.min(seasonLimit, elapsed + 1),
    remaining: Math.max(0, seasonLimit - elapsed),
  };
}

export const isMarketSqueezed = (pressure: number) => pressure >= 5;
export const starSandPrice = (pressure: number) => (isMarketSqueezed(pressure) ? 4 : 3);
export const charterPrice = (pressure: number) => (isMarketSqueezed(pressure) ? 6 : 4);
export const gorgeThreat = (pressure: number) => 5 + Math.floor(pressure / 3);

export function combatPower(
  s: Pick<SectSnapshot, "realm" | "trust">,
  gear: Pick<GearSnapshot, "weaponPower" | "armorPower">,
): number {
  return 3 + s.realm * 2 + gear.weaponPower + gear.armorPower + (s.trust.lin >= 2 ? 1 : 0);
}

export function meditateGain(trustSu: number, hasMirror: boolean): number {
  return 2 + (trustSu >= 2 ? 1 : 0) + (hasMirror ? 1 : 0);
}

export function breakthroughReadiness(qi: number, trustSu: number, hasMirror: boolean, pills: number) {
  const base = qi + (trustSu >= 2 ? 1 : 0) + (hasMirror ? 2 : 0);
  const usePill = base < breakthroughCleanTarget && pills > 0;
  const total = base + (usePill ? 2 : 0);
  return { base, total, usePill, clean: total >= breakthroughCleanTarget };
}

export function mineYield(trustLin: number, hasFrostVest: boolean) {
  return {
    iron: trustLin >= 2 ? 3 : 2,
    vitalityCost: hasFrostVest || trustLin >= 2 ? 0 : 1,
  };
}

export function forgeHeatCost(recipe: RecipeSpec, trustShen: number): number {
  return Math.max(0, recipe.heatDrain - (trustShen >= 2 ? 1 : 0));
}

export function canForge(
  recipe: RecipeSpec,
  heat: number,
  inv: { iron: number; lotus: number; starSand: number; emberCore: number },
): { ok: boolean; usesEmberCore: boolean } {
  if (heat < recipe.minHeat || inv.iron < recipe.iron || inv.lotus < recipe.lotus) {
    return { ok: false, usesEmberCore: false };
  }
  if (recipe.altEmberCore && inv.emberCore > 0) {
    return { ok: true, usesEmberCore: true };
  }
  return { ok: inv.starSand >= recipe.starSand, usesEmberCore: false };
}

export function steadfastCount(trust: Trust): number {
  return Number(trust.shen >= 2) + Number(trust.su >= 2) + Number(trust.lin >= 2);
}

export function martialTrial(s: SectSnapshot, gear: GearSnapshot) {
  const score =
    s.realm * 3 +
    gear.weaponPower +
    gear.armorPower +
    s.vitality +
    (s.trust.shen >= 2 ? 2 : 0) +
    (s.trust.su >= 2 ? 1 : 0);
  const threshold = 8 + Math.floor(s.pressure / 2);
  let outcome: Ending = "annexed";
  if (score >= threshold + 3 && s.realm >= 2 && gear.hasSovereignBlade) outcome = "ascendant";
  else if (score >= threshold) outcome = "sovereign";
  else if (score >= threshold - 2) outcome = "pyrrhic";
  return { score, threshold, outcome };
}

export function charterTrial(s: SectSnapshot, gear: GearSnapshot, hasDeed: boolean) {
  const score =
    (hasDeed ? 4 : 0) +
    (s.guildCharter ? 3 : 0) +
    (s.trust.lin >= 2 ? 2 : 0) +
    (s.trust.su >= 2 ? 2 : 0) +
    (s.trust.shen >= 2 ? 1 : 0) +
    (gear.hasMirror ? 2 : 0);
  const threshold = 6 + Math.floor(s.pressure / 2);
  let outcome: Ending = "annexed";
  if (score >= threshold && hasDeed && s.guildCharter) outcome = "charter";
  else if (score >= threshold) outcome = "sovereign";
  else if (score >= threshold - 2) outcome = "pyrrhic";
  return { score, threshold, outcome };
}

export function compactEligible(s: SectSnapshot, gear: GearSnapshot): boolean {
  if (!s.parleyed) return false;
  return s.realm >= 2 || (s.heat >= 4 && gear.weaponPower >= 3) || s.guildCharter;
}

export function compactTrial(s: SectSnapshot, hasDeed: boolean) {
  const trustSum = s.trust.shen + s.trust.su + s.trust.lin;
  const score =
    (s.realm >= 2 ? 3 : s.realm) +
    (s.heat >= 4 ? 2 : 0) +
    (hasDeed ? 2 : 0) +
    (s.guildCharter ? 2 : 0) +
    trustSum;
  const threshold = 9 + (s.pressure >= 6 ? 1 : 0);
  const outcome: Ending = score >= threshold ? "compact" : "vassal";
  return { score, threshold, outcome };
}

export interface Trial {
  path: "martial" | "charter" | "compact";
  score: number;
  threshold: number;
  outcome: Ending;
}

export function availableTrials(s: SectSnapshot, gear: GearSnapshot, hasDeed: boolean): Trial[] {
  if (!isSeasonActive(s)) return [];
  const trials: Trial[] = [
    { path: "martial", ...martialTrial(s, gear) },
    { path: "charter", ...charterTrial(s, gear, hasDeed) },
  ];
  if (compactEligible(s, gear)) trials.push({ path: "compact", ...compactTrial(s, hasDeed) });
  return trials;
}

export type ScheduledEvent =
  | "day3_warded"
  | "day3_stakes"
  | "day6_squeeze"
  | "day6_rumor"
  | "day9_humbled"
  | "day9_writ"
  | "lin_tempted";

export function evaluateRivalPulse(
  s: Pick<SectSnapshot, "pressure" | "wardMended" | "envoyBeaten" | "linDebtPaid" | "linSpooked" | "trust" | "gorgeCleared">,
  elapsed: number,
  eventsSeen: number[],
): {
  pressure: number;
  linSpooked: boolean;
  eventsSeen: number[];
  notices: ScheduledEvent[];
} {
  let pressure = s.pressure;
  let linSpooked = s.linSpooked;
  const seen = [...eventsSeen];
  const notices: ScheduledEvent[] = [];
  // A single time skip can force the Audit before the last scheduled event.
  const due = (at: number) => pressure < maxPressure && elapsed >= at && !seen.includes(at);

  const maybeTemptLin = () => {
    if (pressure >= 6 && pressure < maxPressure && !s.linDebtPaid && !linSpooked && s.trust.lin === 0 && !s.gorgeCleared) {
      linSpooked = true;
      pressure++;
      notices.push("lin_tempted");
    }
  };

  const [day3, day6, day9] = rivalPulseElapsed;

  if (due(day3)) {
    seen.push(day3);
    if (s.wardMended) {
      notices.push("day3_warded");
    } else {
      pressure++;
      notices.push("day3_stakes");
    }
    maybeTemptLin();
  }

  if (due(day6)) {
    seen.push(day6);
    pressure++;
    notices.push(pressure >= 5 ? "day6_squeeze" : "day6_rumor");
    maybeTemptLin();
  }

  if (due(day9)) {
    seen.push(day9);
    if (s.envoyBeaten) {
      notices.push("day9_humbled");
    } else {
      pressure++;
      notices.push("day9_writ");
    }
  }

  maybeTemptLin();
  return { pressure, linSpooked, eventsSeen: seen, notices };
}

export function isSeasonActive(s: Pick<SectSnapshot, "decree" | "vitality" | "ending">): boolean {
  return s.decree !== "none" && !s.ending && s.vitality > 0;
}

export function isTrialForced(
  s: Pick<SectSnapshot, "decree" | "vitality" | "pressure" | "ending">,
  elapsed: number,
): boolean {
  return isSeasonActive(s) && (elapsed >= seasonLimit || s.pressure >= maxPressure);
}

export function canOpenEarlyTrial(
  s: Pick<SectSnapshot, "decree" | "vitality" | "pressure" | "ending">,
  elapsed: number,
): boolean {
  return isSeasonActive(s) && elapsed >= trialEarlyElapsed && !isTrialForced(s, elapsed);
}
