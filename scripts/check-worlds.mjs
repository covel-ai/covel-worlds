import assert from "node:assert/strict";
import { readFile, readdir, lstat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { kitAdapter, kitModule } from "./kit.mjs";
import { parseManifest, inspectWorldReferences } from "./world-adapter.mjs";

const { validateWorldPackage, PACKAGING_LIMITS } = await kitModule("packager");
const { validatePluginPackage } = await kitAdapter("plugins");
export const worldsRoot = fileURLToPath(new URL("../worlds/", import.meta.url));

async function contents(dir, prefix = "", files = new Map()) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const name = prefix + entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await contents(full, name + "/", files);
      continue;
    }
    if (!entry.isFile()) throw new Error(`${name}: expected regular file, no symlinks`);
    if (["world.yaml", "world.yml", "WORLD.md"].includes(entry.name)) throw new Error(`${name}: legacy world file`);
    if ((await lstat(full)).size > PACKAGING_LIMITS.maxFileBytes) throw new Error(`${name}: file too large`);
    files.set(name, await readFile(full));
  }
  return files;
}

// Keep each plugin's paths relative to its own root, even for nested text files.
function pluginPackages(files) {
  const packages = new Map();
  const root = new Map();
  for (const [name, data] of files) {
    if (!name.startsWith("plugins/")) {
      root.set(name, data);
      continue;
    }
    const prefix = `plugins/${name.split("/", 2)[1]}/`;
    if (!packages.has(prefix)) packages.set(prefix, new Map());
    packages.get(prefix).set(name.slice(prefix.length), data);
  }
  if (root.has("plugin.json")) packages.set("", root);
  return packages;
}

function validatePlugins(files, folder, covelVersion, ids) {
  const plugins = [];
  for (const [prefix, subset] of pluginPackages(files)) {
    const read = (file) => {
      if (!subset.has(file)) throw new Error(`${folder}/${prefix}${file} missing`);
      return JSON.parse(subset.get(file).toString("utf8"));
    };
    const plugin = read("plugin.json");
    if (ids.has(plugin.id)) throw new Error(`Duplicate plugin id: ${plugin.id}`);
    ids.add(plugin.id);
    validatePluginPackage(subset, { id: plugin.id, version: plugin.version, covelVersion });
    assert.deepEqual(Object.keys(read("texts/en/texts.json")).sort(), Object.keys(read("texts/zh/texts.json")).sort(), plugin.id);
    plugins.push({ id: plugin.id, nested: Boolean(prefix) });
  }
  return plugins;
}

export async function examples() {
  const ids = new Set(), worlds = [];
  for (const folder of (await readdir(worldsRoot)).sort()) {
    const dir = path.join(worldsRoot, folder);
    if (!(await lstat(dir)).isDirectory()) throw new Error(`${folder}: expected world folder`);
    const files = await contents(dir);
    assert.ok(files.size <= PACKAGING_LIMITS.maxFiles, folder);
    assert.ok([...files.values()].reduce((sum, data) => sum + data.length, 0) <= PACKAGING_LIMITS.maxUnpackedBytes, folder);
    for (const name of ["world.json", "LICENSE", "README.md", "README.zh-CN.md"])
      if (!files.has(name)) throw new Error(`${folder}: missing ${name}`);
    const manifest = parseManifest(files.get("world.json").toString("utf8"));
    if (!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(folder)) throw new Error(`Invalid world id: ${folder}`);
    validateWorldPackage(files, { id: folder, version: manifest.version });
    for (const ref of inspectWorldReferences(manifest).files) {
      if (!files.has(ref)) throw new Error(`${folder}: missing ${ref}`);
    }

    const plugins = validatePlugins(files, folder, manifest.covel, ids);
    worlds.push({ dir, folder, plugins });
  }
  return worlds;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const worlds = await examples();
  console.log(`Validated ${worlds.length} worlds and ${worlds.flatMap((w) => w.plugins).length} plugins`);
}
