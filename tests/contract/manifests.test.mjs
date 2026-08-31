import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

import { readJson, repositoryRoot, validateRepository } from "../../scripts/lib/repository.mjs";

test("all official packs conform to the pinned TPSE manifest contract", async () => {
  const schema = await readJson(resolve(repositoryRoot, "contracts", "plugin-manifest-v1.schema.json"));
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate = ajv.compile(schema);
  const entries = await validateRepository();

  assert.equal(entries.length, 11);
  assert.equal(entries.reduce((sum, entry) => sum + entry.manifest.contributes.skills.length, 0), 66);
  for (const { directory, manifest } of entries) {
    assert.equal(validate(manifest), true, `${directory}: ${ajv.errorsText(validate.errors)}`);
  }
});

test("every canonical skill has usable frontmatter and integrity instructions", async () => {
  for (const { directory, manifest } of await validateRepository()) {
    for (const skill of manifest.contributes.skills) {
      const document = await readFile(resolve(directory, skill.entrypoint), "utf8");
      assert.match(document, /^---\nname: [a-z0-9-]+\ndescription: .+\n---\n/);
      assert.match(document, /## Contract/);
      assert.match(document, /## Procedure/);
      assert.match(document, /## Integrity rules/);
      assert.match(document, /source artifact IDs and hashes/);
      assert.match(document, /missing or failed collection/);

      const adapter = resolve(dirname(resolve(directory, skill.entrypoint)), "agents", "openai.yaml");
      const adapterDocument = await readFile(adapter, "utf8");
      assert.match(adapterDocument, /^interface:/);
      assert.match(adapterDocument, /default_prompt:/);
    }
  }
});
