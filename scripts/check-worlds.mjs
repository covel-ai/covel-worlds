import { readFile, readdir, lstat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseManifest, validateWorldStructure, inspectWorldReferences } from "./world-adapter.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../worlds");
const WORLD_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const LEGACY_FILES = new Set(["world.yaml", "world.yml", "WORLD.md"]);
const ids = new Set();

for (const folder of await readdir(root)) {
  const directory = path.join(root, folder);
  if (!(await lstat(directory)).isDirectory()) continue;
  const entries = await readdir(directory, { withFileTypes: true });
  const fileNames = new Set();
  for (const ent of entries) {
    if (ent.isSymbolicLink()) throw new Error(`${folder}: symlinks are not portable (${ent.name})`);
    if (ent.isFile()) {
      if (LEGACY_FILES.has(ent.name)) throw new Error(`${folder}: legacy V1 file "${ent.name}" is not allowed`);
      fileNames.add(ent.name);
    }
  }
  if (!fileNames.has("world.json")) throw new Error(`${folder}: missing world.json`);
  const manifest = parseManifest(await readFile(path.join(directory, "world.json"), "utf8"));
  const worldId = manifest.id ?? folder;
  if (typeof worldId !== "string" || !WORLD_ID.test(worldId) || worldId !== folder || ids.has(worldId)) {
    throw new Error(`Invalid or duplicate world id: ${folder}`);
  }
  ids.add(worldId);

  const { problems } = validateWorldStructure(manifest, (rel) => fileNames.has(rel));
  if (problems.length) throw new Error(`${folder}: ${problems.join(", ")}`);
  for (const file of ["LICENSE", "README.md"]) {
    if (!fileNames.has(file)) throw new Error(`${folder}: missing ${file}`);
  }
  const refs = inspectWorldReferences(manifest);
  for (const rel of refs.files) {
    const stat = await lstat(path.join(directory, rel));
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`${folder}: referenced file "${rel}" is not a regular file`);
  }
}

console.log(`Validated ${ids.size} example world layouts`);
