// Validates every world package in this repository with a Covel 0.1+ checkout's
// pack checker: `COVEL_DIR=/path/to/covel npm run check:covel`.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const covel = process.env.COVEL_DIR ? path.resolve(process.env.COVEL_DIR) : "";
if (!covel || !existsSync(path.join(covel, "cli/pack.ts"))) {
  console.error("Set COVEL_DIR to a Covel 0.1+ checkout with dependencies installed.");
  process.exit(2);
}

const worldsRoot = path.join(root, "worlds");
const worlds = readdirSync(worldsRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => path.join(worldsRoot, entry.name))
  .filter((dir) => existsSync(path.join(dir, "world.json")))
  .sort();

let failed = 0;
for (const dir of worlds) {
  const run = spawnSync(
    process.execPath,
    ["cli/pack.ts", "check", dir, "--packs", worldsRoot, "--games", ":memory:"],
    { cwd: covel, encoding: "utf8" },
  );
  const output = `${run.stdout}${run.stderr}`.trim();
  if (output) console.log(output);
  if (run.status !== 0) failed += 1;
}

console.log(`${worlds.length - failed}/${worlds.length} worlds pass Covel validation`);
process.exit(failed ? 1 : 0);
