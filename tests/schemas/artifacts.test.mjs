import assert from "node:assert/strict";
import { resolve } from "node:path";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

import { readJson, validateRepository } from "../../scripts/lib/repository.mjs";

test("all artifact schemas compile and require evidence integrity fields", async () => {
  let schemaCount = 0;
  for (const { directory, manifest } of await validateRepository()) {
    for (const artifact of manifest.contributes.artifactTypes) {
      const schema = await readJson(resolve(directory, artifact.schema));
      const validate = new Ajv2020({ strict: false }).compile(schema);
      schemaCount += 1;
      assert.deepEqual(schema.required, ["summary", "items", "gaps", "provenance"]);
      assert.equal(validate({ summary: "Observed state", items: [], gaps: [], provenance: {} }), true);
      assert.equal(validate({ summary: "Untraceable", items: [], gaps: [] }), false);
    }
  }
  assert.equal(schemaCount, 34);
});
