import assert from "node:assert/strict";
import test from "node:test";

import { validateRepository } from "../../scripts/lib/repository.mjs";

test("each initial workflow provides a typed collect-to-package chain", async () => {
  for (const { manifest } of await validateRepository()) {
    const skills = manifest.contributes.skills;
    const byRole = Object.fromEntries(skills.map((skill) => [skill.role, skill]));
    assert.deepEqual(Object.keys(byRole).sort(), ["collect", "decide", "know", "model", "normalize", "package"]);
    assert.equal(skills.length, 6);
    assert.deepEqual(byRole.collect.accepts, []);
    assert.equal(byRole.normalize.accepts[0].type, byRole.collect.produces[0].type);
    assert.equal(byRole.model.accepts[0].type, byRole.normalize.produces[0].type);
    assert.equal(byRole.decide.accepts[0].type, byRole.model.produces[0].type);
    assert.equal(byRole.package.accepts[0].type, byRole.decide.produces[0].type);

    const workflow = manifest.contributes.workflows[0];
    assert.deepEqual(workflow.metadata.phases, ["collect", "normalize", "know", "model", "decide", "package"]);
    assert.equal(workflow.steps.length, 6);
    assert.deepEqual(workflow.outcomes, [byRole.package.produces[0].type]);
  }
});

test("all dependencies resolve together without a cycle", async () => {
  const entries = await validateRepository();
  const ids = new Set(entries.map((entry) => entry.manifest.id));
  for (const { manifest } of entries) {
    for (const dependency of Object.keys(manifest.requires.plugins ?? {})) assert(ids.has(dependency));
  }
  assert.deepEqual(Object.keys(entries.find((entry) => entry.manifest.id === "transilience.compliance-assurance").manifest.requires.plugins).sort(), [
    "transilience.business-context",
    "transilience.cloud-assurance",
    "transilience.code-assurance",
    "transilience.data-security",
    "transilience.identity-assurance",
  ]);
});
