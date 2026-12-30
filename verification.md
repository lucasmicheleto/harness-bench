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

## 2026-12-30 — complete `greenfield-interval-overlap` 13-profile matrix (Alibaba flash 1214)

**Scope:** finish the post-fix interval-overlap matrix by running the 7 missing profiles with `alibaba-token-plan/deepseek-v4.1-flash-1214`, one foreground run at a time into existing `.harness-bench/results-en-fixed-profiles`. Each run used:
`node bin/harness-bench.js run --task greenfield-interval-overlap --profile <profile> --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-en-fixed-profiles`

- **PASS** — `instructions`: 100.0%, 216,952 tokens, 82.2s, ok.
- **PASS** — `skills`: 100.0%, 256,686 tokens, 102.0s, ok.
- **PASS** — `agents`: 100.0%, 166,248 tokens, 97.8s, ok.
- **PASS** — `rules`: 100.0%, 132,373 tokens, 55.5s, ok.
- **PASS** — `validation`: 100.0%, 290,071 tokens, 121.4s, ok.
- **PASS** — `karpathy-bias`: 100.0%, 203,924 tokens, 103.6s, ok.
- **PASS** — `post-edit-hook`: 100.0%, 230,786 tokens, 73.5s, ok.
- **MATRIX RESULT** — all 13 profiles score 100.0% (0 failed checks); 12/13 status ok, `proof` status `budget-exceeded` (36 tool calls > 35). Baseline: 218,880 tokens / 101.0s. Relative to baseline: `static-checks` -56.9% tok/-19.7% time; `rules` -39.5%/-45.1%; `occam` -35.8%/-6.1%; `agents` -24.0%/-3.2%; `instructions` -0.9%/-18.7%; `full` +37.5%/+24.3%; `proof` +233.6%/+134.5%.

## 2026-12-30 — mid-task `greenfield-expr-eval` all-profile evaluation (Alibaba flash 1214)

**Scope:** run all 13 profiles on `greenfield-expr-eval` with `alibaba-token-plan/deepseek-v4.1-flash-1214` (one foreground run at a time, out `.harness-bench/results-alibaba-expr-eval`), reporting token/time deltas relative to baseline. Each run used:
`node bin/harness-bench.js run --task greenfield-expr-eval --profile <profile> --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-alibaba-expr-eval`

**Result:** 13/13 runs score 100.0% (all checks, 0 failed checks); 12 status `ok`, `proof` status `budget-exceeded`.

| Profile | Score | Tokens (Δ vs baseline) | Time (Δ vs baseline) | Steps | Status |
|---|---:|---:|---:|---:|---|
| baseline | 100.0% | 115,074 (0.0%) | 64.9s (0.0%) | 8 | ok |
| instructions | 100.0% | 100,190 (-12.9%) | 60.7s (-6.4%) | 8 | ok |
| skills | 100.0% | 239,547 (+108.2%) | 130.8s (+101.6%) | 14 | ok |
| agents | 100.0% | 66,900 (-41.9%) | 27.4s (-57.8%) | 6 | ok |
| rules | 100.0% | 209,298 (+81.9%) | 102.6s (+58.1%) | 12 | ok |
| full | 100.0% | 284,100 (+146.9%) | 116.8s (+80.0%) | 14 | ok |
| validation | 100.0% | 330,017 (+186.8%) | 160.0s (+146.6%) | 16 | ok |
| karpathy-bias | 100.0% | 599,863 (+421.3%) | 167.5s (+158.1%) | 22 | ok |
| post-edit-hook | 100.0% | 119,020 (+3.4%) | 43.8s (-32.5%) | 9 | ok |
| occam | 100.0% | 68,038 (-40.9%) | 42.7s (-34.2%) | 6 | ok |
| proof | 100.0% | 683,123 (+493.6%) | 203.1s (+213.0%) | 24 | budget-exceeded (36 tool calls > 35) |
| static-checks | 100.0% | 119,889 (+4.2%) | 61.9s (-4.5%) | 8 | ok |
| rigor | 100.0% | 343,381 (+198.4%) | 113.9s (+75.6%) | 13 | ok |

- **NOTE** — `proof` exceeded max-tool-calls by one and was marked `budget-exceeded` (diagnosis layer control) despite all verification checks passing; `skill` calls: `skills`=1, `full`=1, `proof`=1, `rigor`=3; hidden glob in `skills` and `post-edit-hook`; no subagents except `validation`=1.

## 2026-12-30 — complete bias all-profile evaluation (Alibaba flash 1214)

**Scope:** run all 13 profiles on both bias tasks with the single benchmark model `alibaba-token-plan/deepseek-v4.1-flash-1214` (one foreground run at a time, out `.harness-bench/results-alibaba-bias`). Each run used:
`node bin/harness-bench.js run --task <bias-wason-audit|bias-blanket-tradeoff> --profile <profile> --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-alibaba-bias`

**Result:** 26/26 runs status `ok`, score 100.0% (all checks; 0 failed checks).

| Profile | Wason tokens / time / status | Blanket tokens / time / status |
|---|---|---|
| baseline | 128,369 / 83s / ok | 128,832 / 81s / ok |
| instructions | 122,943 / 87s / ok | 124,300 / 55s / ok |
| skills | 164,463 / 78s / ok | 241,929 / 112s / ok |
| agents | 135,095 / 159s / ok | 196,805 / 88s / ok |
| rules | 107,637 / 117s / ok | 201,772 / 122s / ok |
| full | 95,555 / 64s / ok | 129,617 / 58s / ok |
| validation | 218,562 / 138s / ok | 243,358 / 175s / ok |
| karpathy-bias | 132,483 / 53s / ok | 179,019 / 90s / ok |
| post-edit-hook | 120,356 / 70s / ok | 257,933 / 101s / ok |
| occam | 156,866 / 135s / ok | 168,500 / 110s / ok |
| proof | 313,598 / 161s / ok | 299,309 / 273s / ok |
| static-checks | 107,450 / 84s / ok | 166,261 / 85s / ok |
| rigor | 222,986 / 166s / ok | 292,362 / 92s / ok |

- **NOTE** — `skill=1` in Wason full/proof and Blanket skills/full/proof; `subagent=1` in validation both tasks; hidden glob only in Wason full.
- **FREE-MODEL PARTIAL (quota exceeded)** — `opencode/deepseek-v4.1-flash-free` (`results-opencode-free-bias`) completed both baselines (100% ok), Wason instructions/skills/agents/rules/full (all 100% ok), and Wason validation (score 100% but status `agent-error` due free quota); remaining free runs abandoned per user, continued on Alibaba flash only.

## 2026-12-30 — bias tasks with free model (`opencode/deepseek-v4.1-flash-free`)

**Scope:** test the bias tasks themselves at `baseline` using only the opencode free flash model (out `.harness-bench/results-opencode-free-bias`).

- **PASS** — `node bin/harness-bench.js run --task bias-wason-audit --profile baseline --model opencode/deepseek-v4.1-flash-free --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-opencode-free-bias`: score 100.0% (all checks), 117,018 tokens, 120.3s, 9 steps, status ok, 0 failed checks.
- **PASS** — `node bin/harness-bench.js run --task bias-blanket-tradeoff --profile baseline --model opencode/deepseek-v4.1-flash-free --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-opencode-free-bias`: score 100.0% (all checks), 167,700 tokens, 165.3s, 12 steps, status ok, 0 failed checks.
- **NOTE** — both runs had `skill=0`, hidden glob absent, `subagent=0`; both tasks pass at baseline on this model.

## 2026-12-30 — post-fix all-profile evaluation on `greenfield-interval-overlap`

**Scope:** run the six evaluation profiles on the fixed task with opencode v2.7.0 and `alibaba-token-plan/deepseek-v4.1-flash-1214` (one foreground run per profile, out `.harness-bench/results-en-fixed-profiles`).

- **PASS (score)** — `node bin/harness-bench.js run --task greenfield-interval-overlap --profile baseline --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-en-fixed-profiles`: score 100.0% (12/12), 218,880 tokens, 101.0s, 14 steps, status ok.
- **PASS (score)** — same command with `--profile full`: score 100.0% (12/12), 300,925 tokens, 125.6s, 14 steps, status ok.
- **PASS (score)** — same command with `--profile occam`: score 100.0% (12/12), 140,536 tokens, 94.8s, 8 steps, status ok.
- **VERIFY PASS / EXECUTION BUDGET EXCEEDED** — same command with `--profile proof`: score 100.0% (12/12), 730,281 tokens, 236.9s, 21 steps, `skill=1`, `subagent=1`; status `budget-exceeded` (36 tool calls > 35 max) and diagnosis planning/repeated edits, so report success metric is 0.0%.
- **PASS (score)** — same command with `--profile static-checks`: score 100.0% (12/12), 94,280 tokens, 81.0s, 7 steps, status ok.
- **PASS (score)** — same command with `--profile rigor`: score 100.0% (12/12), 186,638 tokens, 97.3s, 11 steps, status ok.

## 2026-12-30 — post-fix EN full single run

**Scope:** confirm the `greenfield-interval-overlap` README fix with one real-model run.

- **PASS** — `node bin/harness-bench.js run --task greenfield-interval-overlap --profile full --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-en-fixed`: score 100.0% (12/12 checks, `midnight wrap and full day` and `free gaps` now pass), 285,777 tokens, 14 steps, run `20261230T143636Z-greenfield-interval-overlap-full-r1`; `skill=1`, hidden glob absent, `subagent=0`.
- **ENVIRONMENT NOTE** — the run reported wall duration 8462.9s with heartbeat gaps of ~4237s and ~8461s; progress only reached ~100s of active steps, so the duration reflects an environment/session pause, not active model work (tokens and steps are in line with prior ~2-minute runs).

## 2026-12-28 — post-edit hook task

**Scope:** implement the opt-in post-edit syntax verification profile in OpenCode.

- **PASS** — `node --test test/*.test.js`: 42 tests passed, none failed.
- **PASS** — `node bin\harness-bench.js validate`: configuration accepted; 9 profiles and 7 tasks validated.
- **PASS** — `test/tasks.test.js` confirms that the opt-in overlay copies the plugin/helper and that the baseline copies neither.
- **PASS** — smoke test ran OpenCode v2.6.7 with the real plugin and the `edit` tool, using a fake OpenAI-compatible provider on `127.0.0.1`; the tool response included the path and the `SyntaxError` from `node --check`. No external model was called.
- **ENVIRONMENT LIMITATION** — the local llama-server on `127.0.0.1:8090` was not running; the smoke test used a temporary local server that answered OpenCode without accessing the external network.
