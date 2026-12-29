# GitHub release preparation tasks

Goal: prepare the repository to be published on GitHub.

1. Translate all Portuguese content (docs, comments, messages, prompts, task content, descriptions) to English.
2. Remove personal data and machine-specific paths (user names, `C:\Users\...`, `\\wsl.localhost\...`, `/home/<user>/...`).
3. Keep behavior identical: task ids, file structure, code logic, function names, CLI commands/flags, JSON keys unchanged (except the planned identifier renames in Phase 5).
4. Run the full test suite and `validate` after the final pass.

## Chunks (parallel, cloud-free subagents, max 3 at once)

- [x] **T1 — Docs and metadata (translate + sanitize)**
  Files: `README.md`, `agents.md`, `harness.md`, `plan.md`, `tasks.md`, `memory.md`, `verification.md`, `package.json`.
  Translate all Portuguese prose to English; replace personal paths/names with generic placeholders
  (e.g. `<project-root>`, `%USERPROFILE%\.config\opencode\AGENTS.md`, `<temp-dir>`); translate `package.json` description.

- [x] **T2 — Code and tests (translate + keep tests green)**
  Files: `bin/harness-bench.js`, `src/*.js`, `test/*.test.js`, `test/fixtures/*.js`.
  Translate comments, help text, console/error messages, markdown output to English; update test assertions
  to the new English messages. Translate `KEYWORDS` word lists in `src/harness.js` to English equivalents
  (task texts are being translated), keeping category ids for the rename pass. Do not rename ids/flags.
  Run `node --test test/*.test.js`.

- [x] **T3 — Greenfield task content + harness packs (translate)**
  Files: `tasks/greenfield-word-count/**`, `tasks/greenfield-slugify/**`, `tasks/greenfield-csv-summary/**`,
  `tasks/greenfield-interval-overlap/**`, `harness-packs/**`.
  Translate prompts, READMEs, AGENTS.md, SKILL.md, agent prompts, task.json titles, verify messages/comments,
  workspace comments/tests. Keep code logic, exports and identifiers unchanged.

- [x] **T4 — Brownfield/bias task content + profiles/configs (translate)**
  Files: `tasks/brownfield-invoice-core/**`, `tasks/brownfield-notes-cli/**`, `tasks/bias-wason-audit/**`,
  `tasks/bias-blanket-tradeoff/**`, `profiles/*.json`, `configs/*.json`, `harness-bench.config.json`.
  Translate task content and human-readable `name`/`description` fields; keep `id`/`overlayDir`/keys unchanged.

## Phase 5 — Identifier renames (done)

- [x] Rename profile/pack/agent/skill ids and paths: `validacao`→`validation`, `hook-pos-edicao`→`post-edit-hook`,
  `validador`→`validator`, `validacao-playbook`→`validation-playbook` (dirs, files, ids, references in code/tests/docs/harness-packs).
- [x] Rename category ids: `contexto`→`context`, `implementacao`→`implementation`, `testes`→`tests`,
  `documentacao`→`documentation`, `desempenho`→`performance`, `raciocinio`→`reasoning`, `regras`→`rules`,
  `agentes`→`agents`, `integracao`→`integration`, `generico`→`generic` (code, tests, docs).
- [x] Run full suite + `validate` (73/73, OK: 9 profiles, 8 tasks).

## Phase 7 — GitHub Actions CI + README badge

- [x] Add `.github/workflows/ci.yml`: on push (main) + pull_request; Node matrix (20, 22, 24); steps: checkout, setup-node, `npm run build`, `npm test`, `npm run validate`.
- [x] Add `scripts/check-syntax.mjs` (runs `node --check` on all tracked `.js`/`.mjs`/`.cjs` files except `.git`/`.harness-bench`/`node_modules`) and package.json script `"build": "node scripts/check-syntax.mjs"`.
- [x] Fix `package.json` `"test"` script to include all 13 test files (add harness, recommend, scrape, sources).
- [x] Add CI status badge to README top (placeholder `OWNER/REPO` until the GitHub repo URL is known).

## Phase 6 — Final verification (master)

- [x] Grep for remaining Portuguese text/accents and personal paths outside `.git`/`.harness-bench` — clean.
- [x] Full test suite green (73/73); `node bin/harness-bench.js validate` OK.
- [x] Commit.
