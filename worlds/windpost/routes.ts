export const stations = ["roost", "glass", "bells", "loom", "eye"] as const;
export type Port = typeof stations[number];
export const limit = 12;

export const letters = [
  { id: "seed", from: "roost", to: "glass", weight: 1, due: 2 },
  { id: "clapper", from: "roost", to: "bells", weight: 2, due: 3 },
  { id: "spool", from: "roost", to: "loom", weight: 1, due: 4 },
  { id: "lens", from: "glass", to: "eye", weight: 2, due: 7 },
  { id: "glove", from: "bells", to: "loom", weight: 1, due: 7 },
  { id: "song", from: "loom", to: "glass", weight: 1, due: 9 },
  { id: "log", from: "eye", to: "roost", weight: 1, due: 12 },
] as const;

export const weather = ["blue", "gust", "blue", "squall", "fog", "blue", "gust", "squall", "blue", "fog", "gust", "squall"] as const;
const lanes: [Port, Port, number][] = [
  ["roost", "glass", 1], ["roost", "bells", 1], ["roost", "loom", 2],
  ["glass", "bells", 1], ["glass", "loom", 2], ["glass", "eye", 2],
  ["bells", "loom", 1], ["bells", "eye", 2], ["loom", "eye", 1],
];

export function routes(from: Port, elapsed: number, lift: boolean) {
  const sky = weather[elapsed];
  if (!sky) return [];
  return lanes.flatMap(([a, b, cost]) => {
    if (a !== from && b !== from) return [];
    const to = a === from ? b : a;
    const exposed = a === "eye" || b === "eye" || cost === 2;
    const burn = cost + Number(sky === "gust" || (sky === "fog" && exposed));
    const wear = sky === "squall" || (sky === "fog" && exposed);
    return [{ to, fuel: Math.max(1, burn - Number(lift)), wear: Number(wear && !lift) }];
  });
}

export function weight(ids: string[]) {
  return letters.reduce((total, l) => total + (ids.includes(l.id) ? l.weight : 0), 0);
}

export function ending(place: Port, hull: number, elapsed: number, timely: string[], saved: number) {
  if (hull <= 0) return "grounded";
  if (place !== "roost" || elapsed > limit) return "stranded";
  if (timely.length === letters.length) return "complete";
  if (["seed", "clapper", "spool", "lens", "log"].every((id) => timely.includes(id))) return "chain";
  if (saved === 2) return "rescue";
  if (timely.includes("lens") && timely.includes("log")) return "warning";
  if (timely.length >= 3) return "route";
  return "quiet";
}
