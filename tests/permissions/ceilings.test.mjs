import assert from "node:assert/strict";
import test from "node:test";

import { permissionExcess, validateRepository } from "../../scripts/lib/repository.mjs";

test("every action-level permission request stays within its pack ceiling", async () => {
  for (const { manifest } of await validateRepository()) {
    for (const kind of ["integrations", "tools", "skills", "agents"]) {
      for (const component of manifest.contributes[kind] ?? []) {
        assert.deepEqual(permissionExcess(manifest.permissions, component.permissions), [], `${manifest.id}/${component.id}`);
        if (component.permissions?.externalEffects.changes) {
          assert((component.requirements?.decisions ?? []).length > 0, `${manifest.id}/${component.id} needs a decision`);
        }
      }
    }
  }
});

test("metadata, sensitive content, and outward mutation remain separate actions", async () => {
  const entries = await validateRepository();
  const manifests = Object.fromEntries(entries.map((entry) => [entry.manifest.id, entry.manifest]));
  const tools = (manifest) => Object.fromEntries(manifest.contributes.tools.map((tool) => [tool.id, tool]));

  const source = tools(manifests["transilience.source-control"]);
  assert.deepEqual(source["repository-metadata-reader"].permissions.dataAccess, ["metadata"]);
  assert.equal(source["repository-content-reader"].requirements.decisions[0].id, "read-source-code");
  assert.equal(source["pull-request-writer"].requirements.decisions[0].id, "approve-pull-request");

  const data = tools(manifests["transilience.data-security"]);
  assert.deepEqual(data["data-metadata-enumerator"].permissions.dataAccess, ["metadata"]);
  assert.equal(data["bounded-content-reader"].requirements.decisions[0].id, "approve-content-read");

  const identity = tools(manifests["transilience.identity-assurance"]);
  assert.equal(identity["identity-access-revoker"].permissions.externalEffects.changes, true);
  assert.equal(identity["identity-access-revoker"].requirements.decisions[0].id, "approve-access-revocation");

  const delivery = tools(manifests["transilience.delivery"]);
  assert.deepEqual(delivery["slack-outcome-publisher"].permissions.externalEffects, {
    reach: "public",
    changes: true,
    reversible: false,
    attributed: true,
  });
  assert.equal(delivery["slack-outcome-publisher"].requirements.decisions[0].id, "approve-slack-destination");
});
