#!/usr/bin/env node
import { basename, resolve } from "node:path";

import { computePackDigest, listPackDirectories, packsRoot } from "./lib/repository.mjs";

const requested = process.argv.slice(2);
const directories = requested.length
  ? requested.map((value) => resolve(value))
  : await listPackDirectories(packsRoot);

for (const directory of directories) {
  process.stdout.write(`${basename(directory)}\t${await computePackDigest(directory)}\n`);
}
