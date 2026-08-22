#!/usr/bin/env node
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";

import { readJson, repositoryRoot, validateRepository } from "./lib/repository.mjs";

const schema = await readJson(resolve(repositoryRoot, "contracts", "plugin-manifest-v1.schema.json"));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const entries = await validateRepository();

for (const { directory, manifest } of entries) {
  if (!validate(manifest)) {
    throw new Error(`${directory}/plugin.json: ${ajv.errorsText(validate.errors)}`);
  }
}

const skillCount = entries.reduce((sum, entry) => sum + (entry.manifest.contributes.skills ?? []).length, 0);
process.stdout.write(`Validated ${entries.length} packs and ${skillCount} skills.\n`);
