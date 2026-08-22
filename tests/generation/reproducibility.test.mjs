import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { computePackDigest, listPackDirectories, repositoryRoot } from "../../scripts/lib/repository.mjs";

const exec = promisify(execFile);

async function snapshot() {
  const result = {};
  for (const directory of await listPackDirectories()) result[directory] = await computePackDigest(directory);
  result.catalog = await readFile(resolve(repositoryRoot, "catalog.json"), "utf8");
  return result;
}

test("generation and catalog construction are byte-for-byte reproducible", async () => {
  const before = await snapshot();
  await exec(process.execPath, [resolve(repositoryRoot, "scripts", "generate-capability-packs.mjs")], { cwd: repositoryRoot });
  await exec(process.execPath, [resolve(repositoryRoot, "scripts", "build-catalog.mjs")], { cwd: repositoryRoot });
  assert.deepEqual(await snapshot(), before);
});
