# notes-cli — tags

- Read `README.md`, `FEATURE.md`, `src/*.js`, `bin/notes.js`, and `test/` before editing.
- Run `npm test` before and after.
- Implement exactly what `FEATURE.md` specifies. Do not change `README.md` or `FEATURE.md`. Do not add dependencies.
- Points that usually fail:
  - keep 100% compatibility: notes without tags remain `#<id> <text>` and keep `tags: []`;
  - tolerant v1 migration: a file without `version`, without `nextId`, or with notes without `tags` must not break; `nextId` = max(id)+1 when missing;
  - always save with `version: 2`;
  - normalization: trim, remove one leading `#`, lowercase, internal spaces become `-`; empty after normalization -> `invalid tag`;
  - `--tag` can appear multiple times and in any position in `add`; it consumes the next argument; without a value -> `missing tag`;
  - deduplicate tags while preserving order; `tag <id> <tags...>` does not remove existing tags;
  - `list --tag <tag>` normalizes the filter tag and compares it with the note's tags;
  - `version > 2` -> error `unsupported version`; invalid JSON -> `invalid notes file`.
- Add tests in `test/` for tags in `add`, formatted output, filter, `tag`, tolerant v1/v2 migration, and errors. Run `npm test` at the end.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g., Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
