import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { appendFile, cp, mkdtemp, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import test from "node:test";
import { promisify } from "node:util";

import { computePackDigest, readJson, repositoryRoot } from "../../scripts/lib/repository.mjs";

const exec = promisify(execFile);
const sourcePack = resolve(repositoryRoot, "packs", "source-control");

test("full-pack digest is stable and changes when skill behavior changes", async () => {
  const first = await computePackDigest(sourcePack);
  assert.equal(await computePackDigest(sourcePack), first);

  const root = await mkdtemp(resolve(tmpdir(), "tpse-pack-digest-"));
  const copy = resolve(root, "source-control");
  await cp(sourcePack, copy, { recursive: true });
  await appendFile(resolve(copy, "skills", "assess-change-gaps", "SKILL.md"), "\nChanged behavior.\n");
  assert.notEqual(await computePackDigest(copy), first);

  await writeFile(resolve(copy, "undeclared.js"), "throw new Error('not declared');\n");
  await assert.rejects(computePackDigest(copy), /undeclared behavior files/);
});

test("full-pack digest rejects symbolic links", async () => {
  const root = await mkdtemp(resolve(tmpdir(), "tpse-pack-symlink-"));
  const copy = resolve(root, "source-control");
  await cp(sourcePack, copy, { recursive: true });
  await symlink(resolve(copy, "plugin.json"), resolve(copy, "schemas", "alias.json"));
  await assert.rejects(computePackDigest(copy), /symbolic links are forbidden/);
});

async function archiveSnapshot() {
  const output = resolve(repositoryRoot, "dist");
  const snapshot = {};
  for (const name of (await readdir(output)).sort()) {
    const bytes = await readFile(resolve(output, name));
    snapshot[name] = createHash("sha256").update(bytes).digest("hex");
  }
  return snapshot;
}

test("catalog digests and complete release archives are reproducible", async () => {
  const catalog = await readJson(resolve(repositoryRoot, "catalog.json"));
  for (const pack of catalog.packs) {
    assert.equal(pack.digest, await computePackDigest(resolve(repositoryRoot, pack.path)));
  }

  const script = resolve(repositoryRoot, "scripts", "pack.mjs");
  await exec(process.execPath, [script], { cwd: repositoryRoot });
  const first = await archiveSnapshot();
  await exec(process.execPath, [script], { cwd: repositoryRoot });
  assert.deepEqual(await archiveSnapshot(), first);
  assert.equal(Object.keys(first).length, 11);
});
