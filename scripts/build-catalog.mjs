#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

import {
  computePackDigest,
  manifestCapabilities,
  readJson,
  repositoryRoot,
  validateRepository,
} from "./lib/repository.mjs";

const contract = await readJson(resolve(repositoryRoot, "contracts", "contract-source.json"));
const entries = await validateRepository();
const packs = [];

for (const { directory, manifest } of entries) {
  const skills = manifest.contributes.skills ?? [];
  packs.push({
    id: manifest.id,
    name: manifest.name,
    description: manifest.description,
    version: manifest.version,
    status: "incubating",
    path: `packs/${basename(directory)}`,
    source: "https://github.com/transilienceai/tpse-capability-packs",
    digest: await computePackDigest(directory),
    requires: manifest.requires,
    questions: (manifest.contributes.goals ?? []).flatMap((goal) => goal.asks ?? []),
    capabilities: manifestCapabilities(manifest),
    agents: (manifest.contributes.agents ?? []).map((agent) => agent.id).sort(),
    defaultWorkflows: (manifest.contributes.goals ?? []).flatMap((goal) => goal.defaultWorkflow ? [goal.defaultWorkflow] : []).sort(),
    acceptedArtifactTypes: [...new Set(skills.flatMap((skill) => (skill.accepts ?? []).map((item) => item.type)))].sort(),
    producedArtifactTypes: [...new Set(skills.flatMap((skill) => (skill.produces ?? []).map((item) => item.type)))].sort(),
    permissions: manifest.permissions,
  });
}

const catalog = {
  apiVersion: "transilience.ai/capability-catalog/v1",
  status: "incubating",
  contract,
  packs,
};
const output = `${JSON.stringify(catalog, null, 2)}\n`;
const destination = resolve(repositoryRoot, "catalog.json");

if (process.argv.includes("--check")) {
  let current = "";
  try { current = await readFile(destination, "utf8"); } catch {}
  if (current !== output) {
    process.stderr.write("catalog.json is stale; run npm run catalog\n");
    process.exitCode = 1;
  }
} else {
  await writeFile(destination, output);
  process.stdout.write(`Wrote ${packs.length} packs to catalog.json\n`);
}
