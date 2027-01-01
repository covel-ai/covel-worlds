import { readFile, readdir, mkdir, writeFile, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { github, schema, kitModule } from "./kit.mjs";
import { extractWorlds } from "./world-adapter.mjs";

export const root = fileURLToPath(new URL("../", import.meta.url));

export function validateConfig(config) {
  if (!Array.isArray(config.topics) || !config.topics.length || config.topics.some((topic) => !/^[a-z0-9][a-z0-9-]{0,49}$/.test(topic)) || new Set(config.topics).size !== config.topics.length) throw new Error("Invalid discovery topics");
  for (const field of ["officialRepositories", "seedRepositories"]) {
    if (!Array.isArray(config[field])) throw new Error(`Missing ${field}`);
    config[field].forEach(github.repositoryPath);
  }
  if (!config.excludeRepositories || typeof config.excludeRepositories !== "object" || Array.isArray(config.excludeRepositories)) throw new Error("Invalid exclusion map");
  for (const [name, reason] of Object.entries(config.excludeRepositories)) {
    github.repositoryPath(name);
    if (typeof reason !== "string" || !reason.trim()) throw new Error("Exclusions need a reason");
  }
  if (!Number.isInteger(config.maxWorldsPerRepository) || config.maxWorldsPerRepository < 1 || config.maxWorldsPerRepository > 500) throw new Error("Invalid world count limit");
  return config;
}

export async function collectRemote(config, { get = github.createGitHubClient(), now = new Date(), checkpoint, releaseCheckpoint, onComplete = async () => {} } = {}) {
  validateConfig(config);
  const { collectCatalog } = await kitModule("collector");
  return collectCatalog({ kind: "worlds", config, get, now, checkpoint, releaseCheckpoint, onComplete });
}

export async function collectLocal(config, directory = root) {
  validateConfig(config);
  const tree = [];
  async function walk(relative) {
    for (const item of await readdir(path.join(directory, relative), { withFileTypes: true })) {
      if (item.isSymbolicLink() || [".git", "node_modules"].includes(item.name)) continue;
      const filename = path.posix.join(relative, item.name);
      if (item.isDirectory()) await walk(filename);
      else if (item.isFile()) tree.push({ path: filename, type: "blob", mode: "100644" });
    }
  }
  await walk("worlds");
  const repo = { id: null, name: "covel-worlds", full_name: "covel-ai/covel-worlds", private: false, default_branch: "main", owner: { login: "covel-ai" }, topics: [], license: { spdx_id: "MIT" } };
  const result = await extractWorlds({ repo, tree, config, discovery: "local", read: async (file) => {
    const bytes = await readFile(path.join(directory, file.path));
    if (bytes.length > github.MAX_FILE_BYTES) throw new github.MetadataError("Manifest exceeds 256 KiB");
    return bytes.toString("utf8");
  } });
  return schema.createCatalog({ kind: "worlds", topics: config.topics, mode: "local", ...result });
}

export async function writeCatalog(catalog, filename) {
  await mkdir(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(schema.parseCatalog(catalog), null, 2)}\n`);
  await rename(temporary, filename);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.slice(2).some((arg) => arg !== "--local")) throw new Error("Usage: node scripts/collect.mjs [--local]");
  const config = JSON.parse(await readFile(path.join(root, "catalog/config.json"), "utf8"));
  const get = process.env.CATALOG_API_URL && !process.argv.includes("--local")
    ? (await kitModule("proxy-client")).createRegistryGitHubClient({ apiUrl: process.env.CATALOG_API_URL, token: process.env.CATALOG_INGEST_TOKEN, kind: "worlds" })
    : github.createGitHubClient({ cache: github.diskCache(path.join(root, ".cache/github")), maxRequests: Number(process.env.GITHUB_REQUEST_BUDGET ?? 900) });
  const output = path.join(root, "site/public/catalog.json");
  let catalog;
  if (process.argv.includes("--local")) {
    catalog = await collectLocal(config);
    await writeCatalog(catalog, output);
  } else {
    const { fileCheckpoint } = await kitModule("round");
    catalog = await collectRemote(config, { get, checkpoint: fileCheckpoint(path.join(root, ".cache/round/worlds.json")), releaseCheckpoint: fileCheckpoint(path.join(root, ".cache/round/world-releases.json")),
      onComplete: async (result, releases, issues) => {
        await mkdir(path.join(root, "artifacts"), { recursive: true });
        await writeFile(path.join(root, "artifacts/releases.json"), `${JSON.stringify(releases, null, 2)}\n`);
        await writeFile(path.join(root, "artifacts/release-issues.json"), `${JSON.stringify(issues, null, 2)}\n`);
        await writeCatalog(result, output);
      },
    });
  }
  await mkdir(path.join(root, "artifacts"), { recursive: true });
  await writeFile(path.join(root, "artifacts/collection-report.json"), JSON.stringify({ generatedAt: catalog.generatedAt, stats: catalog.stats, issues: catalog.issues, api: get.stats() }, null, 2));
  const summary = `Collected ${catalog.stats.packages} package records and ${catalog.stats.entries - catalog.stats.packages} repository candidates from ${catalog.stats.repositories} repositories; ${catalog.stats.issues} metadata issues.`;
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) await writeFile(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, { flag: "a" });
}
