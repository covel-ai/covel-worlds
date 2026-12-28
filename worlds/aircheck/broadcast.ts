export const lines = ["a", "b", "c"];
export const deadline = 7;

export const stories = [
  { key: "bus", pair: "ab", answer: "x", sounds: ["bus", "gym", "water"], privateLines: "b", live: "ab" },
  { key: "passes", pair: "ac", answer: "y", sounds: ["press", "bus", "water"], privateLines: "c", live: "ac" },
  { key: "blackout", pair: "bc", answer: "y", sounds: ["gym", "press", "press"], privateLines: "", live: "a" },
  { key: "books", pair: "bc", answer: "y", sounds: ["gym", "water", "bus"], privateLines: "c", live: "bc" },
  { key: "names", pair: "ab", answer: "x", sounds: ["gym", "press", "water"], privateLines: "a", live: "ab" },
  { key: "voices", pair: "ac", answer: "x", sounds: ["water", "bus", "gym"], privateLines: "", live: "abc" },
];
export type Story = typeof stories[number];
export type Verdict = "verified" | "lucky" | "false" | "held";

export function incident(edition: string, round: number) {
  return stories[(edition === "east" ? 3 : 0) + round]!;
}

export function evidence(heard: string[]) {
  return ["ab", "ac", "bc"].filter((pair) => [...pair].every((id) => heard.includes(id)));
}

export function needsCut(story: Story, pair: string) {
  return [...pair].some((id) => story.privateLines.includes(id));
}

export function broadcast(story: Story, pair: string, answer: string, masked: boolean, lamp: boolean) {
  const verdict: Verdict = answer === "hold" ? "held" : answer !== story.answer ? "false" :
    pair === story.pair ? "verified" : "lucky";
  const leak = verdict !== "held" && needsCut(story, pair) && !masked;
  const reach = verdict === "held" ? 0 : verdict === "false" ? -2 :
    (verdict === "verified" ? 3 : 1) + Number(lamp) - Number(masked);
  return { verdict, leak, reach };
}

export function signOff(verified: number, errors: number, leaks: number, count: number, reach: number, helped: number) {
  if (errors >= 2) return "static";
  if (leaks) return "price";
  if (!count) return "silence";
  if (verified === 3 && helped >= 2) return "relay";
  if (verified === 3 && reach >= 9) return "city";
  if (verified === 3) return "archive";
  if (errors) return "correction";
  if (verified >= 2) return "quiet";
  return "chance";
}
