import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { collectLocal, collectRemote, writeCatalog, validateConfig } from "./collect.mjs";
import { extractWorlds, parseManifest, findWorlds } from "./world-adapter.mjs";
import { github, schema, kitModule } from "./kit.mjs";

const config = JSON.parse(await readFile(new URL("../catalog/config.json", import.meta.url), "utf8"));
// Keep the parser fixtures independent from media and plugin files in the playable worlds.
const parsedManifest = {
  title: { en: "Radio Test", zh: "电台测试" }, summary: { en: "Two channels", zh: "两个频道" },
  version: "1.0.0", covel: ">=0.1.0-0", license: "MIT", main: "official.narrator", plugins: ["official.narrator"],
  settings: { "official.narrator": { world: { file: { en: "world.en.md", zh: "world.zh.md" } } } },
};
const manifest = JSON.stringify(parsedManifest);
const metadata = (id = 1, name = `creator/worlds-${id}`) => ({
  id, name: name.split("/")[1], full_name: name, private: false, default_branch: "main", topics: ["covel-world"],
  owner: { id: 12, login: name.split("/")[0] }, stargazers_count: 3, license: { spdx_id: "MIT" },
});
function source(files) {
  const blobs = new Map();
  const tree = Object.entries(files).map(([filename, content]) => {
    const sha = createHash("sha1").update(content).digest("hex");
    blobs.set(sha, content);
    return { path: filename, sha, type: "blob", mode: "100644", size: Buffer.byteLength(content) };
  });
  return { tree, blobs, read: async (file) => blobs.get(file.sha) };
}
const worldSource = () => source({
  "world.json": manifest,
  "world.en.md": "# Radio Test\n",
  "world.zh.md": "# 电台测试\n",
  "README.md": "# Read me\n",
});
const now = new Date("2026-10-29T00:00:00Z");

test("official local worlds come from world.json manifests with installer fields and honest unknown metrics", async () => {
  const catalog = await collectLocal(config);
  assert.equal(catalog.mode, "local");
  assert.equal(catalog.generatedAt, null);
  assert.equal(catalog.stats.packages, 3);
  assert.deepEqual(catalog.entries.map((e) => e.id).sort(), ["aircheck", "cloudforge", "windpost"]);
  assert.equal(catalog.stats.repositories, 1);
  for (const entry of catalog.entries) {
    assert.equal(entry.status, "indexed");
    assert.equal(entry.official, true);
    assert.equal(entry.covelVersion, ">=0.1.0-0");
    assert.equal(entry.github, "covel-ai/covel-worlds");
    assert.equal(entry.ref, "main");
    assert.equal(entry.stars, null);
    assert.equal(entry.downloadRequests, null);
    assert.equal(entry.contentHash, null);
    assert.equal(entry.version, "1.0.1-demo");
    assert.ok(entry.tags.includes("demo"));
    assert.match(entry.name, / -demo$/);
    assert.match(entry.description, /^Test build\. .*may change at any time\./);
    assert.match(entry.translations["zh-CN"].name, / -demo$/);
    assert.match(entry.translations["zh-CN"].description, /^测试版，.*随时可能更改。/);
  }
  schema.parseCatalog(catalog);
});

test("one malformed sibling remains a pending package without dropping a valid world", async () => {
  const files = source({
    "worlds/good/world.json": manifest,
    "worlds/good/world.en.md": "Lore",
    "worlds/good/world.zh.md": "设定",
    "worlds/bad/world.json": "{bad",
  });
  const result = await extractWorlds({ repo: metadata(), ...files, config, discovery: "topic", commitSha: "a".repeat(40) });
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries.find((entry) => entry.path === "worlds/good").status, "indexed");
  const pending = result.entries.find((entry) => entry.path === "worlds/bad");
  assert.equal(pending.status, "pending");
  assert.equal(pending.installUrl, null);
  assert.equal(result.issues.length, 1);
});

test("indexed metadata does not grant official status; links and translations stay on the collected SHA", async () => {
  const files = worldSource();
  const result = await extractWorlds({ repo: metadata(), ...files, config, discovery: "topic", commitSha: "a".repeat(40) });
  const entry = result.entries[0];
  assert.equal(entry.official, false);
  assert.match(entry.readmeUrl, new RegExp(`/blob/${"a".repeat(40)}/README.md$`));
  assert.match(entry.pinnedUrl, new RegExp(`/tree/${"a".repeat(40)}$`));
  assert.equal(entry.translations["zh-CN"].name, "电台测试");
  assert.match(entry.sourceTreeHash, /^[a-f0-9]{64}$/);
  assert.equal(entry.contentHash, null);
  assert.equal(entry.hashScheme, null);
});

test("missing manifest uses a repository candidate; archived packages have no install action", async () => {
  const empty = await extractWorlds({ repo: metadata(), ...source({ "README.md": "coming soon" }), config, discovery: "topic" });
  assert.equal(empty.entries[0].path, null);
  assert.equal(empty.entries[0].status, "pending");
  const archived = await extractWorlds({ repo: { ...metadata(), archived: true }, ...worldSource(), config, discovery: "topic", commitSha: "a".repeat(40) });
  assert.equal(archived.entries[0].status, "archived");
  assert.equal(archived.entries[0].installUrl, null);
});

test("invalid JSON or oversized world.json cannot become display metadata", () => {
  for (const value of ["[1, 2]", "{bad", "null"]) assert.throws(() => parseManifest(value), github.MetadataError);
  assert.throws(() => parseManifest("x".repeat(github.MAX_FILE_BYTES + 1)), /256 KiB/);
});

test("missing referenced file marks world pending while an API error aborts publication", async () => {
  const files = source({ "world.json": manifest, "world.en.md": "Lore" });
  const result = await extractWorlds({ repo: metadata(), ...files, config, discovery: "topic" });
  assert.equal(result.entries[0].status, "pending");
  assert.ok(result.entries[0].problems.includes("missing-file"));
  await assert.rejects(
    extractWorlds({ repo: metadata(), tree: files.tree, read: async () => { throw new github.GitHubError("rate limit", 429); }, config, discovery: "topic" }),
    (error) => error.status === 429,
  );
});

test("package tree fingerprint ignores changes to a monorepo sibling", async () => {
  const first = source({
    "worlds/a/world.json": manifest, "worlds/a/world.en.md": "Lore", "worlds/a/world.zh.md": "设定",
    "worlds/b/world.json": manifest, "worlds/b/world.en.md": "Old", "worlds/b/world.zh.md": "旧",
  });
  const next = source({
    "worlds/a/world.json": manifest, "worlds/a/world.en.md": "Lore", "worlds/a/world.zh.md": "设定",
    "worlds/b/world.json": manifest, "worlds/b/world.en.md": "New", "worlds/b/world.zh.md": "新",
  });
  const a = await extractWorlds({ repo: metadata(), ...first, config, discovery: "topic" });
  const b = await extractWorlds({ repo: metadata(), ...next, config, discovery: "topic" });
  assert.equal(a.entries[0].sourceTreeHash, b.entries[0].sourceTreeHash);
  assert.notEqual(a.entries[1].sourceTreeHash, b.entries[1].sourceTreeHash);
});

test("unsafe and linked manifest paths are excluded from discovery", () => {
  const file = { type: "blob", mode: "100644", sha: "a".repeat(40) };
  assert.deepEqual(findWorlds([
    { ...file, path: "../world.json" }, { ...file, path: "node_modules/a/world.json" },
    { ...file, path: "world.json", mode: "120000" },
  ]), []);
});

function fixtureGet(repos, getOverride) {
  const files = worldSource();
  return async (endpoint, options) => {
    if (getOverride) {
      const response = await getOverride(endpoint, options);
      if (response !== undefined) return response;
    }
    if (endpoint.startsWith("/search/")) return { total_count: repos.length, incomplete_results: false, items: repos.map(({ id, full_name }) => ({ id, full_name })) };
    if (endpoint.startsWith("/repositories/")) return repos.find((repo) => repo.id === Number(endpoint.split("/").at(-1))) ?? null;
    if (endpoint.includes("/tags?")) return [];
    if (endpoint.includes("/commits/")) return { sha: "a".repeat(40), commit: { tree: { sha: "b".repeat(40) } } };
    if (endpoint.includes("/git/trees/")) return { truncated: false, tree: files.tree };
    if (endpoint.includes("/git/blobs/")) return { encoding: "base64", content: Buffer.from(files.blobs.get(endpoint.split("/").at(-1))).toString("base64") };
    const name = endpoint.slice("/repos/".length);
    return repos.find((repo) => repo.full_name.toLowerCase() === name) ?? null;
  };
}

test("remote topic OR discovery deduplicates and rechecks live removals, private repos and seeds", async () => {
  const repos = [metadata(1), { ...metadata(2), topics: [] }, { ...metadata(3), private: true }, metadata(4, "covel-ai/covel-worlds")];
  const catalog = await collectRemote(config, { get: fixtureGet(repos), now });
  assert.equal(catalog.stats.repositories, 2);
  assert.equal(catalog.stats.entries, 2);
  assert.equal(catalog.entries.filter((entry) => entry.official).length, 1);
  assert.ok(catalog.entries.every((entry) => entry.commitSha === "a".repeat(40)));
});

test("repository rename retains stable identity without inheriting official status", async () => {
  const moved = metadata(44, "new-owner/worlds");
  const catalog = await collectRemote(config, { now, get: fixtureGet([], async (endpoint) => ["/repos/covel-ai/covel-worlds", "/repositories/44"].includes(endpoint) ? moved : undefined) });
  assert.equal(catalog.entries[0].repositoryId, 44);
  assert.equal(catalog.entries[0].official, false);
  assert.equal(catalog.entries[0].discovery, "topic");
});

test("rate-limited collection never overwrites the last valid catalog and resumes its round", async () => {
  const { memoryCheckpoint } = await kitModule("round");
  const checkpoint = memoryCheckpoint();
  const dir = await mkdtemp(path.join(tmpdir(), "covel-world-catalog-"));
  try {
    const filename = path.join(dir, "catalog.json");
    await writeFile(filename, "last successful publication");
    const repos = [metadata(1), metadata(2)];
    const scoped = { ...config, seedRepositories: [] };
    const onComplete = (catalog) => writeCatalog(catalog, filename);
    await assert.rejects(collectRemote(scoped, { now, checkpoint, onComplete, get: fixtureGet(repos, async (endpoint) => {
      if (endpoint === "/repos/creator/worlds-2") throw new github.GitHubError("budget exhausted", 429);
    }) }), /budget exhausted/);
    assert.equal(await readFile(filename, "utf8"), "last successful publication");
    const result = await collectRemote(scoped, { now, checkpoint, onComplete, get: fixtureGet(repos, async (endpoint) => {
      if (endpoint === "/repos/creator/worlds-1") throw new Error("completed repository must not refetch");
    }) });
    assert.equal(result.stats.repositories, 2);
    schema.parseCatalog(JSON.parse(await readFile(filename, "utf8")));
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test("config rejects malformed topics, identity lists and unexplained exclusions", () => {
  validateConfig(config);
  assert.throws(() => validateConfig({ ...config, topics: ["covel-world", "covel-world"] }));
  assert.throws(() => validateConfig({ ...config, seedRepositories: ["../../private"] }));
  assert.throws(() => validateConfig({ ...config, excludeRepositories: { "a/b": "" } }));
});

test("world release sidecar binds manifest version and keeps the parsed commit", async () => {
  const repos = [metadata(1)];
  const version = parsedManifest.version;
  let received;
  const result = await collectRemote({ ...config, seedRepositories: [] }, { now, get: fixtureGet(repos, async (endpoint) => {
    if (endpoint.includes("/tags?")) return [{ name: `v${version}`, commit: { sha: "a".repeat(40) } }];
    if (endpoint.includes("/git/ref/tags/")) return { ref: `refs/tags/v${version}`, object: { type: "commit", sha: "a".repeat(40) } };
  }), onComplete: async (catalog, releases, issues) => { received = { catalog, releases, issues }; } });
  assert.equal(result.entries.length, 1);
  assert.equal(received.releases.length, 1);
  assert.deepEqual(received.releases[0].sourceRef, { type: "tag", name: `v${version}` });
  assert.equal(received.releases[0].commitSha, result.entries[0].commitSha);
  assert.equal(received.releases[0].releasePublishedAt, null);
});

test("a seed made private before finalization is removed even from a resumable result", async () => {
  const repos = [metadata(1, "covel-ai/covel-worlds")];
  const catalog = await collectRemote(config, { now, get: fixtureGet(repos, async (endpoint) => endpoint === "/repositories/1" ? { ...repos[0], private: true } : undefined) });
  assert.equal(catalog.stats.entries, 0);
});

test("a resumed non-seed repository archived between attempts returns archived", async () => {
  const { memoryCheckpoint } = await kitModule("round");
  const checkpoint = memoryCheckpoint();
  const repos = [{ ...metadata(1), archived: false }, { ...metadata(2), archived: false }];
  const scoped = { ...config, seedRepositories: [] };
  await assert.rejects(collectRemote(scoped, { now, checkpoint, get: fixtureGet(repos, async (endpoint) => {
    if (endpoint === "/repos/creator/worlds-2") throw new github.GitHubError("budget exhausted", 429);
  }) }), /budget exhausted/);
  const archived = [{ ...repos[0], archived: true }, repos[1]];
  const catalog = await collectRemote(scoped, { now, checkpoint, get: fixtureGet(archived, async (endpoint) => {
    if (endpoint === "/repos/creator/worlds-1") throw new Error("completed repository must not refetch");
  }) });
  const first = catalog.entries.find((entry) => entry.repositoryId === 1);
  const second = catalog.entries.find((entry) => entry.repositoryId === 2);
  assert.equal(first.status, "archived");
  assert.equal(first.installUrl, null);
  assert.equal(second.status, "indexed");
});
