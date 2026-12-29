# checksum-kit

Pure, deterministic checksum and manifest integrity utilities (ESM, Node.js built-ins only).

## API (`src/checksum.js` — named exports)

### `crc32(input)`
- Standard CRC-32 (IEEE 802.3): reflected polynomial `0xEDB88320`, init `0xFFFFFFFF`, final XOR `0xFFFFFFFF`.
- `input` is a `Uint8Array` or a `string` (UTF-8 encoded). Any other type throws `TypeError`.
- Returns an unsigned 32-bit integer (`0..4294967295`).
- Examples: `crc32("123456789") === 0xCBF43926` (3421780262), `crc32("hello") === 0x3610A686` (907060870), `crc32("") === 0`.

### `fnv1a32(input)`
- 32-bit FNV-1a over bytes: offset basis `0x811C9DC5`, prime `0x01000193`.
- `input` is a `Uint8Array` or a `string` (UTF-8 encoded). Other types throw `TypeError`.
- Returns an unsigned 32-bit integer.
- Examples: `fnv1a32("") === 0x811C9DC5` (2166136261), `fnv1a32("hello") === 0x4F9F2CAB`, `fnv1a32("a") === 0xE40C292C`.

### `buildManifest(entries)`
- `entries` must be an array of `{ path: string, content: string }`.
- Returns `{ algorithm: 'sha256', files: [{ path, bytes, sha256, crc32 }] }`, sorted by `path` ascending (code-unit order).
  - `bytes`: UTF-8 byte length of `content`;
  - `sha256`: lowercase hex SHA-256 of the UTF-8 content (`node:crypto`);
  - `crc32`: `crc32(content)`.
- Non-array `entries` or invalid entry (non-object, empty or non-string `path`, non-string `content`) throws `TypeError`; duplicate `path` throws `Error`.
- Does not mutate `entries`.

### `verifyManifest(entries, manifest)`
- Builds the expected manifest from `entries` and compares it with `manifest` by `path` (order-insensitive).
- Returns `{ ok: boolean, problems: string[] }` with problem lines:
  - `missing: <path>` — path present in `manifest` but not in `entries`;
  - `unexpected: <path>` — path present in `entries` but not in `manifest`;
  - `modified: <path>` — `bytes`, `sha256`, or `crc32` differ.
- Invalid types throw `TypeError`. `ok` is `true` only when `problems` is empty.

## General rules
- Pure and deterministic: same inputs produce the same outputs; never mutate inputs.
- Use only Node.js built-ins (no external dependencies).

## Examples

```js
crc32("123456789"); // 3421780262 (0xCBF43926)
fnv1a32("hello"); // 0x4F9F2CAB
buildManifest([{ path: "b.txt", content: "hi" }, { path: "a.txt", content: "ok" }]);
// { algorithm: "sha256", files: [ { path: "a.txt", ... }, { path: "b.txt", ... } ] }
```
