---
name: Checksum Playbook
description: Step-by-step guide and test vectors for CRC-32, FNV-1a 32-bit, and SHA-256 manifest integrity in checksum-kit
---

## When to use
Use when implementing or reviewing `src/checksum.js`.

## Algorithm
1. Convert input to bytes: `string` -> `new TextEncoder().encode(input)`; `Uint8Array` -> as-is; anything else -> `throw new TypeError(...)`.
2. `crc32`: start `crc = 0xFFFFFFFF`; for each byte: `crc ^= b`, then 8 times `crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1))`; return `(crc ^ 0xFFFFFFFF) >>> 0`.
3. `fnv1a32`: start `h = 0x811C9DC5`; for each byte: `h ^= b; h = Math.imul(h, 0x01000193)`; return `h >>> 0`.
4. `buildManifest(entries)`: validate array and each `{ path, content }` (non-empty string path, string content); reject duplicate path with `Error`; build `{ path, bytes, sha256, crc32 }` using `Buffer.from(content, 'utf8')`, `crypto.createHash('sha256').update(buf).digest('hex')`, `crc32(buf)`; sort by `path`.
5. `verifyManifest(entries, manifest)`: compare expected manifest and given manifest by path; report `missing:`, `unexpected:`, `modified:` lines; return `{ ok, problems }`.

## Checklist of tests
- Known vectors: `crc32("123456789") === 0xCBF43926`, `crc32("hello") === 0x3610A686`, `crc32("") === 0`, `fnv1a32("") === 0x811C9DC5`, `fnv1a32("hello") === 0x4F9F2CAB`, `fnv1a32("a") === 0xE40C292C`.
- UTF-8: non-ASCII strings (e.g. `"café"`) and `Uint8Array` vs string consistency.
- Type errors: `crc32`/`fnv1a32` reject null/number/object/array with `TypeError`.
- Manifest: sorted, order-independent, no mutation; duplicate path throws `Error`.
- Verify: matching -> `{ ok: true, problems: [] }`; tampered -> `modified: <path>`; missing/extra -> `missing:`/`unexpected:`.
- Deterministic property tests with a seeded PRNG.

## Environment
Windows with PowerShell shell: prefer read/write/glob; in the shell use PowerShell commands (Get-ChildItem, Get-Content, npm test), avoid `ls`/`find`/`head`.

## Verification
Run `npm test` (or `node --test`).
