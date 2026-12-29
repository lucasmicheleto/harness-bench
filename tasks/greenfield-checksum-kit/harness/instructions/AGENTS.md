# checksum-kit

- Implement `src/checksum.js` (ESM, no external dependencies; `node:crypto` is allowed) exporting `crc32`, `fnv1a32`, `buildManifest`, and `verifyManifest` as named exports.
- Run `npm test` before finishing and add tests in `test/checksum.test.js` with `node:test` and `node:assert/strict`, covering the README examples and edge cases.
- Do not change `README.md` or add dependencies to `package.json`.
- Common pitfalls:
  - `crc32`: standard IEEE CRC-32 (reflected polynomial `0xEDB88320`, init `0xFFFFFFFF`, final XOR `0xFFFFFFFF`), returned as an unsigned 32-bit integer;
  - `fnv1a32`: FNV-1a 32-bit over UTF-8 bytes (offset `0x811C9DC5`, prime `0x01000193`), returned as an unsigned 32-bit integer;
  - `input` accepts `Uint8Array` or `string` (UTF-8); any other type throws `TypeError`;
  - `buildManifest` returns files sorted by `path`, with `bytes` (UTF-8 length), lowercase hex `sha256`, and `crc32`; duplicate paths throw `Error`; do not mutate `entries`;
  - `verifyManifest` compares by `path` (order-insensitive) and returns `{ ok, problems }` with `missing: <path>`, `unexpected: <path>`, `modified: <path>`.
- Before finishing, check all README examples manually or via tests.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
