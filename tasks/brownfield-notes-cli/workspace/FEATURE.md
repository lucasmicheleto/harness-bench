# FEATURE: tags in notes

Implement tag support in the CLI notes while maintaining compatibility with current behavior.

## Storage (version 2)

- When saving any change, the `notes.json` file gets `version: 2`.
- Each note in v2 has the `tags` field: an array of normalized strings (no duplicates, in insertion order). Notes without tags use `[]`.
- Tolerant reading:
  - v1 file (`version: 1` or missing): all notes are loaded with `tags: []`; a missing `nextId` is calculated as `max(id) + 1`; the file is only rewritten to v2 on the next save.
  - v2 file: a note without `tags` is treated as `tags: []`; unknown fields are ignored.
  - `version` greater than 2: error with a message containing `unsupported version` (exit 1).
  - invalid JSON or missing `notes` array: error containing `invalid notes file` (exit 1).

## Tag normalization (`normalizeTag`)

1. `trim`;
2. remove one leading `#`, if present;
3. `toLowerCase()`;
4. replace internal spaces (sequences) with `-`.

An empty result after normalization is invalid: error message containing `invalid tag`, exit code 1.
Examples: `" Shopping "` -> `"shopping"`, `"#Urgent"` -> `"urgent"`, `"Work Now"` -> `"work-now"`, `"#"` -> error.

## Commands

### `add <text...> [--tag <tag>]...`

- `--tag <tag>` can appear multiple times and in any position; each occurrence consumes the next argument as the tag. `--tag` without a following value: error `missing tag`, exit 1.
- The text is formed by the remaining arguments joined by a space. No text: error `missing note text`, exit 1.
- Tags are normalized and deduplicated (keeping the first occurrence).
- Output: `Added ` + formatted note line (see `list`).

### `list [--tag <tag>]`

- Without `--tag`: lists all notes.
- With `--tag <tag>` (also normalized): lists only notes that have the tag.
- `--tag` without a value: error `missing tag`, exit 1.
- Format of each note: `#<id> <text>`; if the note has tags, append ` [tag1, tag2]` (tags separated by `, `, in stored order).
- No notes: print `No notes.`.

### `tag <id> <tag>...`

- Adds one or more tags to the existing note without removing existing ones, normalizing and deduplicating.
- Without tags: error `missing tag`, exit 1.
- Nonexistent or invalid id: error containing `not found`, exit 1.
- Output: `Tagged #<id>: <note tags after the operation, separated by ", ">`.

## Compatibility

- Notes without tags are still displayed as `#<id> <text>` and the `tags` field remains `[]`.
- `add`, `list`, and `remove` keep working; `remove` keeps the `Removed #<id>` output and the file saved as v2.
- Current tests must keep passing; add tests for tags, filter, `tag` command, v1 migration, and errors.
