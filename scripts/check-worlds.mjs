import { parse } from "yaml";
import { readFile, readdir, lstat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../worlds",
);
const WORLD_ID = /^[a-z][a-z0-9-]{0,63}$/;
const LOCALE_TAG = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|[0-9]{3}))?$/;
const LEGACY_LOCALE_FILE = /^(?:world\.[^/]+\.yaml|WORLD\.[^/]+\.md)$/;
const ids = new Set();

for (const folder of await readdir(root)) {
  const directory = path.join(root, folder);
  const manifest = parse(
    await readFile(path.join(directory, "world.yaml"), "utf8"),
  );
  if (manifest.schemaVersion !== 2)
    throw new Error(`${folder}: world.yaml must declare schemaVersion: 2`);
  for (const obsolete of ["supportedLocales", "pluginPolicy", "worldData"]) {
    if (obsolete in manifest)
      throw new Error(`${folder}: obsolete world.yaml field "${obsolete}"`);
  }
  const worldId = manifest.id ?? folder;
  if (
    typeof worldId !== "string" ||
    !WORLD_ID.test(worldId) ||
    worldId !== folder ||
    ids.has(worldId)
  )
    throw new Error(`Invalid or duplicate world id: ${folder}`);
  ids.add(worldId);

  if (
    typeof manifest.defaultLocale !== "string" ||
    !LOCALE_TAG.test(manifest.defaultLocale)
  )
    throw new Error(`${folder}: invalid defaultLocale`);

  // One language per file: root files hold defaultLocale text, and additional
  // editions live under `locales/<locale>/`.
  for (const key of ["name", "summary"])
    if (typeof manifest[key] !== "string" || !manifest[key].trim())
      throw new Error(`${folder}: ${key} must be ${manifest.defaultLocale} text`);

  for (const file of ["WORLD.md", "LICENSE", "README.md"])
    await readFile(path.join(directory, file), "utf8");

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isFile() && LEGACY_LOCALE_FILE.test(entry.name))
      throw new Error(
        `${folder}: move legacy sibling edition ${entry.name} under locales/<locale>/`,
      );
  }

  const verifyPath = async (relative) => {
    if (
      typeof relative !== "string" ||
      relative
        .split("/")
        .some(
          (part) =>
            !part || part === "." || part === ".." || part.includes("\\"),
        ) ||
      path.isAbsolute(relative)
    )
      throw new Error("Unsafe source path");
    let current = directory;
    for (const part of relative.split("/")) {
      current = path.join(current, part);
      if ((await lstat(current)).isSymbolicLink())
        throw new Error("Linked sources are not portable");
    }
    return current;
  };

  const verifyTree = async (relativeDir) => {
    let entries;
    try {
      entries = await readdir(await verifyPath(relativeDir), {
        withFileTypes: true,
      });
    } catch (error) {
      if (error?.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const child = `${relativeDir}/${entry.name}`;
      if (entry.isSymbolicLink())
        throw new Error(`${folder}: linked file ${child} is not portable`);
      if (entry.isDirectory()) await verifyTree(child);
      else await verifyPath(child);
    }
  };

  for (const dir of ["content", "hidden"]) await verifyTree(dir);

  try {
    const assetsDir = await verifyPath("assets");
    const assetManifestPath = path.join(assetsDir, "manifest.yaml");
    const assetManifest = parse(await readFile(assetManifestPath, "utf8"));
    if (!Array.isArray(assetManifest?.assets))
      throw new Error(`${folder}: assets/manifest.yaml must declare assets[]`);
    for (const asset of assetManifest.assets) await verifyPath(asset?.path);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  let localeDirs = [];
  try {
    localeDirs = await readdir(await verifyPath("locales"), {
      withFileTypes: true,
    });
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  for (const entry of localeDirs) {
    if (!entry.isDirectory())
      throw new Error(`${folder}: unexpected file in locales/: ${entry.name}`);
    const locale = entry.name;
    if (!LOCALE_TAG.test(locale) || locale === manifest.defaultLocale)
      throw new Error(`${folder}: invalid locale directory locales/${locale}`);
    await readFile(
      await verifyPath(`locales/${locale}/WORLD.md`),
      "utf8",
    );
    const translation = parse(
      await readFile(await verifyPath(`locales/${locale}/world.yaml`), "utf8"),
    );
    for (const key of ["name", "summary"])
      if (typeof translation?.[key] !== "string" || !translation[key].trim())
        throw new Error(`${folder}: locales/${locale}/world.yaml lacks ${key}`);
    for (const dir of ["content", "hidden"])
      await verifyTree(`locales/${locale}/${dir}`);
  }
}

console.log(`Validated ${ids.size} example world layouts`);
