---
name: Static Checks Playbook
description: Zero-dependency static verification commands for edited JavaScript files.
---

# Static Checks Playbook

Run these checks after editing JavaScript files.

## Syntax check

```sh
node --check src/x.js
```

## Import/export smoke test

```sh
node -e "import('./src/x.js').then(m => console.log(Object.keys(m)))"
```

## Forbidden-pattern scan

```sh
grep -nE '\\beval\\s*\\(|\\bnew\\s+Function\\s*\\(|\\bdebugger\\b|\\b(TODO|FIXME)\\b' src/x.js
```

## Diff review

```sh
git diff --stat
git diff -- src/x.js
```

## Checksum / manifest example

```sh
node -e "const {createHash}=require('node:crypto');const fs=require('node:fs');for(const f of process.argv.slice(1)){const h=createHash('sha256').update(fs.readFileSync(f)).digest('hex');console.log(h+'  '+f)}" src/x.js
```

## Final test run

```sh
npm test
```

If no npm test script exists, run `node --test`.
