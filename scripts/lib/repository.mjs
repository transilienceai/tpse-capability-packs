import { createHash } from "node:crypto";
import { lstat, readFile, readdir } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { satisfies } from "semver";

export const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
export const packsRoot = resolve(repositoryRoot, "packs");
export const contributionKinds = [
  "integrations",
  "tools",
  "skills",
  "agents",
  "goals",
  "workflows",
  "modes",
  "personas",
  "artifactTypes",
  "views",
];

export async function readJson(path) {
  return JSON.parse(await readFile(path, "utf8"));
}

export async function listPackDirectories(root = packsRoot) {
  const entries = await readdir(root, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => resolve(root, entry.name))
    .sort();
}

function posixPath(root, path) {
  return relative(root, path).split(sep).join("/");
}

function within(root, path) {
  const fromRoot = relative(root, path);
  return fromRoot === "" || (!fromRoot.startsWith("..") && !isAbsolute(fromRoot));
}

async function walkFiles(root, current = root) {
  const metadata = await lstat(current);
  if (metadata.isSymbolicLink()) throw new Error(`symbolic links are forbidden: ${posixPath(root, current)}`);
  if (metadata.isFile()) return [current];
  if (!metadata.isDirectory()) throw new Error(`unsupported package entry: ${posixPath(root, current)}`);

  const files = [];
  for (const entry of (await readdir(current)).sort()) {
    files.push(...await walkFiles(root, resolve(current, entry)));
  }
  return files;
}

function declaredFiles(manifest, actualPaths) {
  const declared = new Set(["plugin.json"]);
  for (const artifact of manifest.contributes?.artifactTypes ?? []) declared.add(artifact.schema);
  for (const skill of manifest.contributes?.skills ?? []) {
    declared.add(skill.entrypoint);
    const adapterPrefix = `${dirname(skill.entrypoint).split(sep).join("/")}/agents/`;
    for (const path of actualPaths) {
      if (path.startsWith(adapterPrefix) && /\.ya?ml$/i.test(path)) declared.add(path);
    }
  }
  return declared;
}

export async function collectPackFiles(packDirectory) {
  const root = resolve(packDirectory);
  const manifestPath = resolve(root, "plugin.json");
  if (!within(root, manifestPath)) throw new Error("plugin manifest escapes its pack");
  const manifest = await readJson(manifestPath);
  const absoluteFiles = await walkFiles(root);
  const paths = absoluteFiles.map((path) => posixPath(root, path)).sort();
  const declared = declaredFiles(manifest, paths);

  for (const path of declared) {
    const candidate = resolve(root, path);
    if (!within(root, candidate)) throw new Error(`declared file escapes pack: ${path}`);
    let metadata;
    try {
      metadata = await lstat(candidate);
    } catch {
      throw new Error(`declared file is missing: ${path}`);
    }
    if (!metadata.isFile() || metadata.isSymbolicLink()) throw new Error(`declared file is not regular: ${path}`);
  }

  const undeclared = paths.filter((path) => !declared.has(path));
  if (undeclared.length) throw new Error(`undeclared behavior files: ${undeclared.join(", ")}`);

  return Promise.all(paths.map(async (path) => ({
    path,
    bytes: await readFile(resolve(root, path)),
  })));
}

function frame(value) {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(BigInt(value));
  return buffer;
}

export async function computePackDigest(packDirectory) {
  const hash = createHash("sha256");
  hash.update("tpse-capability-pack/v1\0");
  for (const file of await collectPackFiles(packDirectory)) {
    const pathBytes = Buffer.from(file.path, "utf8");
    hash.update(frame(pathBytes.length));
    hash.update(pathBytes);
    hash.update(frame(file.bytes.length));
    hash.update(file.bytes);
  }
  return `sha256:${hash.digest("hex")}`;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function values(manifest) {
  return contributionKinds.flatMap((kind) => (manifest.contributes?.[kind] ?? []).map((item) => ({ kind, item })));
}

function references(manifest) {
  const result = [];
  for (const agent of manifest.contributes?.agents ?? []) result.push(...(agent.skills ?? []));
  for (const goal of manifest.contributes?.goals ?? []) {
    if (goal.defaultWorkflow) result.push(goal.defaultWorkflow);
    result.push(...(goal.recommendedAgents ?? []));
  }
  for (const workflow of manifest.contributes?.workflows ?? []) {
    result.push(...workflow.steps.map((step) => step.uses));
  }
  return result;
}

function referencedPlugin(reference) {
  const slash = reference.lastIndexOf("/");
  return slash > 0 ? reference.slice(0, slash) : undefined;
}

const filesystemRank = { none: 0, "workspace-read": 1, "workspace-write": 2 };
const reachRank = { internal: 0, "customer-account": 1, public: 2 };

export function permissionExcess(ceiling, requested) {
  if (!requested) return [];
  const excess = [];
  const ceilingNetwork = new Set(ceiling.network);
  const ceilingSecrets = new Set(ceiling.secrets);
  const ceilingData = new Set(ceiling.dataAccess ?? []);
  for (const value of requested.network) if (!ceilingNetwork.has(value)) excess.push(`network:${value}`);
  for (const value of requested.secrets) if (!ceilingSecrets.has(value)) excess.push(`secret:${value}`);
  for (const value of requested.dataAccess ?? []) if (!ceilingData.has(value)) excess.push(`data-access:${value}`);
  if (filesystemRank[requested.filesystem] > filesystemRank[ceiling.filesystem]) excess.push(`filesystem:${requested.filesystem}`);
  if (reachRank[requested.externalEffects.reach] > reachRank[ceiling.externalEffects.reach]) excess.push(`reach:${requested.externalEffects.reach}`);
  if (requested.externalEffects.changes && !ceiling.externalEffects.changes) excess.push("external-effects:changes");
  if (requested.externalEffects.changes && ceiling.externalEffects.reversible && !requested.externalEffects.reversible) excess.push("external-effects:irreversible");
  if (requested.externalEffects.changes && ceiling.externalEffects.attributed && !requested.externalEffects.attributed) excess.push("external-effects:unattributed");
  return excess;
}

function validateWorkflow(manifest, workflow, localIds) {
  const steps = new Map(workflow.steps.map((step) => [step.id, step]));
  assert(steps.size === workflow.steps.length, `${manifest.id}/${workflow.id} has duplicate workflow step ids`);
  for (const step of workflow.steps) {
    assert(localIds.has(step.uses) || referencedPlugin(step.uses), `${manifest.id}/${workflow.id} uses unknown component ${step.uses}`);
    for (const need of step.needs ?? []) assert(steps.has(need), `${manifest.id}/${workflow.id}/${step.id} needs unknown step ${need}`);
  }

  const visiting = new Set();
  const visited = new Set();
  const visit = (id) => {
    if (visiting.has(id)) throw new Error(`${manifest.id}/${workflow.id} has a workflow cycle at ${id}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const need of steps.get(id)?.needs ?? []) visit(need);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of steps.keys()) visit(id);

  const producedByAncestors = (id, seen = new Set()) => {
    const produced = new Set();
    for (const need of steps.get(id)?.needs ?? []) {
      if (seen.has(need)) continue;
      seen.add(need);
      for (const artifact of steps.get(need)?.produces ?? []) produced.add(`${artifact.type}@${artifact.schemaVersion}`);
      for (const artifact of producedByAncestors(need, seen)) produced.add(artifact);
    }
    return produced;
  };
  for (const step of workflow.steps) {
    const available = producedByAncestors(step.id);
    for (const required of step.requirements?.artifacts ?? []) {
      if (required.optional) continue;
      assert(available.has(`${required.type}@${required.schemaVersion}`), `${manifest.id}/${workflow.id}/${step.id} requires unavailable artifact ${required.type}@${required.schemaVersion}`);
    }
  }
  const allProduced = new Set(workflow.steps.flatMap((step) => (step.produces ?? []).map((item) => item.type)));
  for (const outcome of workflow.outcomes) assert(allProduced.has(outcome), `${manifest.id}/${workflow.id} never produces outcome ${outcome}`);
}

export async function validatePack(packDirectory) {
  const root = resolve(packDirectory);
  const manifest = await readJson(resolve(root, "plugin.json"));
  await collectPackFiles(root);
  const definitions = values(manifest);
  const localIds = new Set();
  for (const { kind, item } of definitions) {
    assert(!localIds.has(item.id), `${manifest.id} duplicates component id ${item.id}`);
    localIds.add(item.id);
    if (["integrations", "tools", "skills", "agents"].includes(kind)) {
      const excess = permissionExcess(manifest.permissions, item.permissions);
      assert(excess.length === 0, `${manifest.id}/${item.id} exceeds pack permission ceiling: ${excess.join(", ")}`);
      if (item.permissions?.externalEffects?.changes) {
        assert((item.requirements?.decisions ?? []).length > 0, `${manifest.id}/${item.id} mutates without a named decision`);
      }
    }
  }

  const skills = new Set((manifest.contributes.skills ?? []).map((item) => item.id));
  for (const agent of manifest.contributes.agents ?? []) {
    for (const skill of agent.skills ?? []) assert(skills.has(skill) || referencedPlugin(skill), `${manifest.id}/${agent.id} references unknown skill ${skill}`);
  }
  for (const workflow of manifest.contributes.workflows ?? []) validateWorkflow(manifest, workflow, localIds);
  for (const reference of references(manifest)) {
    const dependency = referencedPlugin(reference);
    assert(!dependency || dependency === manifest.id || manifest.requires.plugins?.[dependency], `${manifest.id} references undeclared dependency ${reference}`);
    if (!dependency) assert(localIds.has(reference), `${manifest.id} references unknown local component ${reference}`);
  }
  return manifest;
}

export async function validateRepository(root = packsRoot) {
  const directories = await listPackDirectories(root);
  const entries = await Promise.all(directories.map(async (directory) => ({ directory, manifest: await validatePack(directory) })));
  const byId = new Map(entries.map((entry) => [entry.manifest.id, entry]));
  assert(byId.size === entries.length, "repository contains duplicate pack ids");

  for (const entry of entries) {
    for (const [dependencyId, range] of Object.entries(entry.manifest.requires.plugins ?? {})) {
      const dependency = byId.get(dependencyId);
      assert(dependency, `${entry.manifest.id} requires missing pack ${dependencyId}`);
      assert(satisfies(dependency.manifest.version, range), `${entry.manifest.id} requires ${dependencyId}@${range}; found ${dependency.manifest.version}`);
    }
    for (const reference of references(entry.manifest)) {
      const dependencyId = referencedPlugin(reference);
      if (!dependencyId || dependencyId === entry.manifest.id) continue;
      const localId = reference.slice(reference.lastIndexOf("/") + 1);
      const target = byId.get(dependencyId);
      assert(target && values(target.manifest).some(({ item }) => item.id === localId), `${entry.manifest.id} references unavailable component ${reference}`);
    }
  }

  const visiting = new Set();
  const visited = new Set();
  const visit = (id, path = []) => {
    if (visiting.has(id)) throw new Error(`pack dependency cycle: ${[...path, id].join(" -> ")}`);
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of Object.keys(byId.get(id).manifest.requires.plugins ?? {}).sort()) visit(dependency, [...path, id]);
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of [...byId.keys()].sort()) visit(id);
  return entries.sort((left, right) => left.manifest.id.localeCompare(right.manifest.id));
}

export function manifestCapabilities(manifest) {
  return [...new Set(["integrations", "tools", "skills", "agents"].flatMap((kind) =>
    (manifest.contributes[kind] ?? []).flatMap((item) => item.providesCapabilities ?? [])))].sort();
}
