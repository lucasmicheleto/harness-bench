---
name: Notes Tags Playbook
description: Recipe to add tags to notes-cli with v1 -> v2 migration, normalization, and compatibility
---

## When to use
When implementing tags in `brownfield-notes-cli`.

## Storage
1. `normalizeTag(raw)`: `String(raw).trim()`, remove one leading `#`, `toLowerCase()`, `replace(/\s+/g, '-')`; if empty it will throw `Error('invalid tag')`.
2. `emptyStore()`: `{ version: 2, nextId: 1, notes: [] }`.
3. `loadStore(file)`:
   - missing -> `emptyStore()`;
   - invalid JSON or without a `notes` array -> `Error('invalid notes file')`;
   - `version > 2` -> `Error('unsupported version')`;
   - accept `version` 1/2/missing; each note becomes `{ ...n, id, text, createdAt, tags: normalize tag list }` (missing tags -> `[]`);
   - `nextId` = `raw.nextId` integer > 0, otherwise `max(id)+1`.
4. `saveStore(file, store)`: always write `{ version: 2, nextId, notes }` with `JSON.stringify(store, null, 2) + '\n'`.
5. Only rewrite the file in commands that change data (`add`, `remove`, `tag`); `list` does not need to write.

## Add parser
Iterate over the args: if `arg === '--tag'`, consume the next one (if none -> `Error('missing tag')`) and store it; otherwise accumulate in `textParts`. Final text = `textParts.join(' ').trim()`; empty -> `Error('missing note text')`. Tags = `unique(tags.map(normalizeTag))`.

## Formatting
- `formatNote(note)`: `#${id} ${text}` + (if `note.tags?.length` -> ` [${note.tags.join(', ')}]`).
- `list`: `formatList` returns `No notes.` or lines joined by `\n`. Filter `--tag <t>`: normalize and keep `note.tags.includes(t)`; `--tag` without value -> `missing tag`.
- `tag`: usage `tag <id> <tags...>`; invalid or nonexistent id -> `not found`; no tags -> `missing tag`; merge new tags into existing ones with dedupe; print `Tagged #<id>: ${tags.join(', ')}`.

## Tests
- `add ... --tag Shopping --tag "#URGENT" --tag shopping` -> `shopping`, `urgent`.
- `list` -> `#1 ... [shopping, urgent]`; note without tags -> `#2 ...`.
- `list --tag "#SHOPPING"` -> only notes with `shopping`; filter with no results -> `No notes.`.
- `tag 1 Work Now` -> adds `work-now` without removing existing tags.
- hand-written v1 file -> `list` works; after `add` becomes `version: 2` with `tags: []` on old notes and the correct new id.
- errors: empty tag/`#`, `--tag` without value, `add` without text, `tag` without tags, nonexistent id, invalid JSON, `version: 3`.
- compatibility: `add`, `list`, `remove` without tags remain the same.
