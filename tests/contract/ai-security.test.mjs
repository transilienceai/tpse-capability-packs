import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";

import { readJson, validateRepository } from "../../scripts/lib/repository.mjs";

async function aiSecurityPack() {
  const entries = await validateRepository();
  return entries.find((entry) => entry.manifest.id === "transilience.ai-security");
}

test("AI Security exposes five reusable job profiles through two accountable agents", async () => {
  const { manifest } = await aiSecurityPack();

  assert.deepEqual(manifest.contributes.agents.map((agent) => agent.id), [
    "ai-evidence-curator",
    "ai-security-analyst",
  ]);
  assert.deepEqual(manifest.contributes.agents[0].ownsOutcomes, ["ai/security/inventory/v1"]);
  assert.deepEqual(manifest.contributes.agents[0].produces, [
    "ai/security/evidence/ledger/v1",
    "ai/security/inventory/v1",
  ]);
  assert.deepEqual(manifest.contributes.agents[1].ownsOutcomes, ["ai/security/outcome/v1"]);
  assert.deepEqual(manifest.contributes.goals.map((goal) => goal.id), [
    "inventory-ai-estate",
    "assess-ai-posture",
    "trace-ai-attack-paths",
    "monitor-ai-runtime",
    "review-ai-supply-chain",
  ]);
  assert.equal(new Set(manifest.contributes.goals.map((goal) => goal.defaultWorkflow)).size, 1);
  for (const goal of manifest.contributes.goals) {
    assert.deepEqual(goal.recommendedAgents, ["ai-evidence-curator", "ai-security-analyst"]);
  }
});

test("AI Security remains read-only and separately gates source and MCP observation", async () => {
  const { manifest } = await aiSecurityPack();
  const tools = Object.fromEntries(manifest.contributes.tools.map((tool) => [tool.id, tool]));

  assert(manifest.contributes.tools.every((tool) => tool.runtime === "declarative"));
  assert(manifest.contributes.tools.every((tool) => tool.permissions.externalEffects.changes === false));
  assert.equal(tools["ai-repository-inspector"].requirements.decisions[0].id, "read-ai-source-code");
  assert.equal(tools["ai-mcp-observer"].requirements.decisions[0].id, "observe-ai-mcp-endpoint");
  assert.match(tools["ai-mcp-observer"].description, /initialize and tools\/list/);
  assert.match(tools["ai-mcp-observer"].description, /never invoke/i);
});

test("AI Security schemas preserve Denali evidence and coverage boundaries", async () => {
  const { directory, manifest } = await aiSecurityPack();
  const artifacts = Object.fromEntries(manifest.contributes.artifactTypes.map((artifact) => [artifact.id, artifact]));
  const evidence = await readJson(resolve(directory, artifacts["ai-security-evidence-ledger"].schema));
  const inventory = await readJson(resolve(directory, artifacts["ai-security-inventory"].schema));
  const model = await readJson(resolve(directory, artifacts["ai-security-exposure-model"].schema));

  assert.equal(manifest.contributes.artifactTypes.length, 4);
  assert(evidence.properties.observations.items.required.includes("digest"));
  assert.deepEqual(inventory.properties.coverage.items.properties.state.enum, [
    "complete",
    "partial",
    "failed",
    "not_supported",
    "unknown",
  ]);
  assert(inventory.properties.relationships.items.required.includes("evidenceRefs"));
  assert(model.properties.attackPaths.items.required.includes("relationshipIds"));
  assert(model.properties.detections.items.required.includes("fingerprint"));

  const roles = Object.fromEntries(manifest.contributes.skills.map((skill) => [skill.role, skill]));
  assert.equal(roles.collect.produces[0].type, "ai/security/evidence/ledger/v1");
  assert.equal(roles.normalize.accepts[0].type, "ai/security/evidence/ledger/v1");
  assert.equal(roles.normalize.produces[0].type, "ai/security/inventory/v1");

  const skill = await readFile(resolve(directory, "skills", "model-ai-security-exposure", "SKILL.md"), "utf8");
  assert.match(skill, /visual proximity are not joins/);
  assert.match(skill, /partial, failed, unsupported, or unknown coverage never becomes a passing or empty result/i);
  assert.match(skill, /initialize and tools\/list/);
});
