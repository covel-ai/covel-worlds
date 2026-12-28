// Run only on reviewed examples. Test grants live in a temporary profile, never a player's settings.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { examples, worldsRoot } from "./check-worlds.mjs";

const covel = process.env.COVEL_DIR ? path.resolve(process.env.COVEL_DIR) : "";
if (!covel || !existsSync(path.join(covel, "cli/pack.ts"))) {
  console.error("Set COVEL_DIR to a Covel 0.1+ checkout with dependencies installed.");
  process.exit(2);
}

const worlds = await examples();
const profile = mkdtempSync(path.join(tmpdir(), "covel-world-check-"));
const run = (args, input = "") => execFileSync(process.execPath, [
  "cli/pack.ts", ...args, "--packs", worldsRoot, "--games", path.join(profile, "games.db"),
], { cwd: covel, encoding: "utf8", input });

try {
  const list = run(["list"]);
  const visible = new Set([...list.matchAll(/^plugin (\S+) /gm)].map((m) => m[1]));
  for (const { dir, folder, plugins } of worlds) {
    // Clients before bundle discovery expose only the root plugin.
    const recognized = plugins.filter((p) => !p.nested || visible.has(p.id));
    for (const { id } of recognized) run(["trust", id], "yes\n");
    run(["check", dir]);
    console.log(`PASS ${folder} (${recognized.length}/${plugins.length} plugins recognized by this client)`);
  }
} finally {
  rmSync(profile, { recursive: true, force: true });
}
