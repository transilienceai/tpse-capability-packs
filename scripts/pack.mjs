#!/usr/bin/env node
import { createHash } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, resolve } from "node:path";

import {
  collectPackFiles,
  computePackDigest,
  listPackDirectories,
  readJson,
  repositoryRoot,
  validateRepository,
} from "./lib/repository.mjs";

await validateRepository();
const outputRoot = resolve(repositoryRoot, "dist");
await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });
const checksums = [];

for (const directory of await listPackDirectories()) {
  const manifest = await readJson(resolve(directory, "plugin.json"));
  const digest = await computePackDigest(directory);
  const files = await collectPackFiles(directory);
  const archive = {
    apiVersion: "transilience.ai/capability-pack-archive/v1",
    id: manifest.id,
    version: manifest.version,
    digest,
    files: files.map((file) => ({
      path: file.path,
      sha256: `sha256:${createHash("sha256").update(file.bytes).digest("hex")}`,
      contentBase64: file.bytes.toString("base64"),
    })),
  };
  const raw = `${JSON.stringify(archive, null, 2)}\n`;
  const filename = `${basename(directory)}-v${manifest.version}.tpse-pack.json`;
  await writeFile(resolve(outputRoot, filename), raw);
  checksums.push({
    file: filename,
    packDigest: digest,
    archiveSha256: `sha256:${createHash("sha256").update(raw).digest("hex")}`,
  });
}

await writeFile(resolve(outputRoot, "checksums.json"), `${JSON.stringify(checksums, null, 2)}\n`);
process.stdout.write(`Packed ${checksums.length} immutable capability-pack archives.\n`);
