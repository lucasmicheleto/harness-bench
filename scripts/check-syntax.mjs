#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const skipDirs = new Set(['.git', '.harness-bench', 'node_modules']);
const extensions = new Set(['.js', '.mjs', '.cjs']);
const files = [];

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!skipDirs.has(entry.name)) walk(join(dir, entry.name));
    } else if (entry.isFile() && extensions.has(extname(entry.name))) {
      files.push(join(dir, entry.name));
    }
  }
}

walk(root);

let failures = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    failures += 1;
    const rel = relative(root, file).split('\\').join('/');
    console.error(`Syntax error: ${rel}`);
    if (result.error) console.error(result.error.message);
    if (result.stderr) process.stderr.write(result.stderr);
    if (result.stdout) process.stdout.write(result.stdout);
  }
}

if (failures > 0) {
  process.exit(1);
}

console.log(`Syntax OK: ${files.length} files`);
