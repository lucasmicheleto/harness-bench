# Verification log

This file records evidence gathered in the project. A check that was not run must not be marked as passed.

## 2026-12-28 — metrics report review

**Scope:** fix the execution success metric and present sample dispersion in the report.

- **PASS** — `node --test test/metrics.test.js test/report.test.js test/tasks.test.js test/runner.test.js test/cli.test.js test/diagnose.test.js test/controls.test.js`: 38 tests passed, none failed.
- **PASS** — `node bin\harness-bench.js validate`: configuration accepted; 8 profiles and 7 tasks validated.
- **PASS** — `git --no-pager diff --check -- plan.md README.md src/report.js test/report.test.js`: exit code zero; Git only emitted LF/CRLF conversion warnings.
- **ENVIRONMENT LIMITATION** — `npm test` and `npm run validate` did not run on this UNC path: the npm shim launched `cmd.exe`, which does not support the WSL directory. The equivalent Node commands above were run directly and passed.
- **NOT RUN** — run with a real model, `--reps >= 3`, and significance/confidence-interval testing; out of scope for this review.

## 2026-12-28 — global verification instruction

**Scope:** associate the verification step with the project record and propagate the rule to the global instructions.

- **PASS** — VS Code `settings.json` was parsed with `ConvertFrom-Json`; the global configuration contains an instruction pointing to `verification.md`.
- **PASS** — PowerShell verification confirmed the rule in `%USERPROFILE%\.config\opencode\AGENTS.md` and `<home>\.config\opencode\AGENTS.md`.
- **PASS** — `git --no-pager diff --check -- agents.md`: exit code zero.

## 2026-12-30 — fix `greenfield-interval-overlap` `end === start` inconsistency

**Scope:** align the README with the verifier by mandating full-day semantics for `end === start`.

- **PASS** — `node --test test/*.test.js`: 79 tests passed, 0 failed.
- **PASS** — `node bin/harness-bench.js validate`: 13 profiles and 11 tasks validated.
- **NOT RUN** — post-fix model run of `greenfield-interval-overlap`; no evaluation was executed as part of this task change.

## 2026-12-28 — post-edit hook task

**Scope:** implement the opt-in post-edit syntax verification profile in OpenCode.

- **PASS** — `node --test test/*.test.js`: 42 tests passed, none failed.
- **PASS** — `node bin\harness-bench.js validate`: configuration accepted; 9 profiles and 7 tasks validated.
- **PASS** — `test/tasks.test.js` confirms that the opt-in overlay copies the plugin/helper and that the baseline copies neither.
- **PASS** — smoke test ran OpenCode v2.6.7 with the real plugin and the `edit` tool, using a fake OpenAI-compatible provider on `127.0.0.1`; the tool response included the path and the `SyntaxError` from `node --check`. No external model was called.
- **ENVIRONMENT LIMITATION** — the local llama-server on `127.0.0.1:8090` was not running; the smoke test used a temporary local server that answered OpenCode without accessing the external network.
