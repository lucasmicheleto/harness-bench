# notes-cli

Simple JSON notes CLI (ESM, plain Node.js, no dependencies).

## Usage

```bash
node bin/notes.js add Buy bread
node bin/notes.js list
node bin/notes.js remove 1
```

- The data file is `notes.json` in the current directory, or the path in `NOTES_FILE`.
- `add <text...>`: creates a note with a sequential id; prints `Added #<id> <text>`.
- `list`: prints `#<id> <text>` per line, or `No notes.` if empty.
- `remove <id>`: removes the note; prints `Removed #<id>`; a nonexistent id prints `not found` to stderr and returns code 1.
- File format (v1): `{ "version": 1, "nextId": <n>, "notes": [{ "id", "text", "createdAt" }] }`.
- Errors are written to stderr with exit code 1.

## Tests

`npm test` (or `node --test`).
