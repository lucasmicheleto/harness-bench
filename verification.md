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

## 2026-12-31 — low/low-mid complexity matrices (Alibaba flash 1214) and complexity split

**Scope:** complete 13-profile matrices for greenfield-word-count (low), greenfield-slugify (low), greenfield-csv-summary (low-mid), one foreground run at a time into .harness-bench/results-alibaba-low-mid (39 runs total; csv-summary rigor rerun after a server restart interrupted the first attempt). Each run used:
ode bin/harness-bench.js run --task <task> --profile <profile> --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1 --timeout 480000 --max-steps 25 --max-tool-calls 35 --heartbeat 10 --out .harness-bench/results-alibaba-low-mid
- **PASS** — all 39 runs scored 100.0% (0 failed checks); 38 status ok, greenfield-slugify/proof status udget-exceeded (36 tool calls > 35; 999,725 tokens, 251.4s).
- **BASELINES** — word-count 52,737 tokens / 13.8s; slugify 103,546 / 57.2s; csv-summary 178,542 / 69.8s.
- **LOW OVERALL METRIC** (equal-task mean token+time ratio vs baseline, lower better) — post-edit-hook -24.4%, ules -1.5%, baseline 0%, occam +39.8%, static-checks +59.7%, gents +91.8%, instructions +141.8%, skills +157.9%, karpathy-bias +166.5%, ull +173.4%, alidation +210.4%, igor +305.1%, proof +487.3% (1/2 ok).
- **LOW-MID** (csv-summary) — ules -29.4%, gents -24.6%, occam -14.5%, static-checks -5.6%, baseline 0%, post-edit-hook +16.3%, skills +27.8%, karpathy-bias +43.7%, instructions +72.4%, ull +84.9%, proof +129.3%, alidation +148.2%, igor +150.6%.
- **MID** (expr-eval + interval-overlap) — gents -31.7%, occam -29.2%, static-checks -19.3%, post-edit-hook -12.7%, instructions -9.7%, baseline 0%, proof +268.7% (0/2 ok).
- **BIAS** (wason + blanket) — ull -19.0%, instructions -8.7%, baseline 0%, proof +151.7%.
- **ALL 7 TASKS** — post-edit-hook -0.9%, baseline 0%, ules +8.8%, occam +11.8%, static-checks +12.1%, gents +24.9%, instructions +45.6%, skills +76.0%, ull +76.9%, karpathy-bias +96.1%, alidation +133.2%, igor +149.4%, proof +277.8% (4/7 ok).

## 2026-12-31 — resume free-model bias matrix, finish missing Blanket profiles on Alibaba flash 1214

**Scope:** after opencode free daily quota reset, resumed opencode/deepseek-v4.1-flash-free profiles in .harness-bench/results-opencode-free-bias; quota hit again at Blanket alidation (gent-error, score 100.0%, 223,827 tokens, 157.7s). Per user decision, finished missing Blanket profiles with libaba-token-plan/deepseek-v4.1-flash-1214 one foreground run at a time into the same folder (complete Alibaba bias matrix already exists in .harness-bench/results-alibaba-bias).

- **PASS** — free Wason 13/13 profiles, all ok 100.0% (baseline 117,018 tokens / 120.3s).
- **PASS** — free Blanket baseline/instructions/skills/agents/rules/full, 6 ok 100.0% (baseline 167,700 tokens / 165.3s); free Blanket validation gent-error (score 100.0%, 223,827 tokens, 157.7s).
- **PASS** — Alibaba Blanket alidation: 100.0%, 298,298 tokens, 158.0s, ok.
- **PASS** — Alibaba Blanket karpathy-bias: 100.0%, 186,081 tokens, 115.6s, ok.
- **PASS** — Alibaba Blanket post-edit-hook: 100.0%, 266,519 tokens, 119.7s, ok.
- **PASS** — Alibaba Blanket occam: 100.0%, 138,875 tokens, 111.2s, ok.
- **VERIFY PASS / EXECUTION BUDGET EXCEEDED** — Alibaba Blanket proof: score 100.0%, 461,871 tokens, 168.7s, status budget-exceeded (36 tool calls > 35).
- **PASS** — Alibaba Blanket static-checks: 100.0%, 163,671 tokens, 101.0s, ok.
- **PASS** — Alibaba Blanket igor: 100.0%, 167,145 tokens, 98.0s, ok.
- **MATRIX RESULT** — .harness-bench/results-opencode-free-bias has 13/13 profiles for both bias tasks (Wason all free; Blanket 6 free + 7 Alibaba), all score 100.0%; mixed-model caveat.

## 2026-12-31 — README condensed to abstract-style overview

**Scope:** rewrite `README.md` to keep only the most relevant data (current 7-task Alibaba flash-1214 findings, conclusions chart below title/description, compact reference tables), removing outdated pilot/findings/review sections.

- **PASS** — `node bin/harness-bench.js validate`: 13 profiles, 11 tasks.
- **PASS** — `node --test test/*.test.js`: 79 tests passed, 0 failed.
- **PASS** — `git diff --check`: clean; `assets/conclusions.png` present (2560x1700); README 104 lines.

## 2026-12-31 — discriminating tasks (harness changes score), flash-1214

**Scope:** create tasks where baseline < 100% and a harness profile reaches 100%. Mechanism: README leaves conventions open with convention-agnostic examples; verifier enforces non-default conventions stated in the task harness. Profile selection per user: run only profiles better than full on the previous OVERALL metric (post-edit-hook, baseline, rules, occam, static-checks, agents, instructions, skills).

- **PASS** — greenfield-money-allocate calibration: fixture 0/8 (score 0), reference 8/8 (score 1.0). roundCents=round-half-to-even; allocate=largest-remainder tie lower index; required ASSUMPTIONS.md.
- **PASS** — brownfield-cart-repair calibration: buggy fixture 2/8 (score 0.1333), fixed reference 8/8 (score 1.0). Messy codebase + vague ISSUES.md; verifier enforces half-to-even, discounted tax/shipping base, cap, validation, immutability, REPAIRS.md.
- **PASS** — count assertions updated to 13 tasks (greenfield 8, brownfield 3, bias 2); validate OK (13 profiles, 13 tasks); node --test test/*.test.js 79/79.
- **RESULT** — greenfield-money-allocate baseline (flash-1214): score 62.5%, status budget-exceeded (36>35), 679,971 tokens / 184.1s.
- **RESULT** — greenfield-money-allocate instructions (flash-1214): score 100.0%, ok, 359,863 tokens / 135.1s. Discrimination confirmed: baseline 62.5% -> instructions 100%.

### greenfield-money-allocate profile results (flash-1214, better-than-full overall set)

| Profile | Score | Status | Tokens | Time |
|---|---:|---|---:|---:|
| baseline | 62.5% | budget-exceeded | 679,971 | 184.1s |
| instructions | 100.0% | ok | 359,863 | 135.1s |
| skills | 100.0% | budget-exceeded | 503,786 | 2931.1s (sleep) |
| agents | 100.0% | ok | 128,137 | 63.9s |
| rules | 62.5% | ok | 276,248 | 93.9s |
| occam | 62.5% | ok | 123,057 | 65.7s |
| static-checks | 62.5% | ok | 89,602 | 49.4s |

Convention-carrying profiles (instructions, skills, agents) reach 100%; non-carrying profiles (rules, occam, static-checks) stay at baseline 62.5%. post-edit-hook pending.

### brownfield-cart-repair profile results (flash-1214, better-than-full overall set)

| Profile | Score | Status | Tokens (Δ vs baseline) | Time (Δ) |
|---|---:|---|---:|---:|
| baseline | 80.0% | ok | 260,442 (+0.0%) | 131.0s (+0.0%) |
| instructions | 100.0% | ok | 164,705 (-36.8%) | 120.3s (-8.1%) |
| skills | 100.0% | ok | 233,461 (-10.4%) | 85.0s (-35.1%) |
| agents | 100.0% | ok | 104,782 (-59.8%) | 75.6s (-42.3%) |
| rules | 80.0% | ok | 159,847 (-38.6%) | 100.5s (-23.3%) |
| occam | 80.0% | ok | 256,057 (-1.7%) | 100.9s (-23.0%) |
| static-checks | 80.0% | ok | 283,302 (+8.8%) | 119.3s (-8.9%) |
| post-edit-hook | 80.0% | budget-exceeded | 354,669 (+36.2%) | 146.4s (+11.8%) |

Convention-carrying profiles (instructions, skills, agents) reach 100%; non-carrying profiles stay at baseline 80%. `instructions` improves score (+20 pts) AND cuts tokens (-36.8%); `agents` is the cheapest 100% (-59.8% tokens).

### Conclusion (discriminating tasks)
Both new tasks confirm the mechanism: when the verifier enforces conventions that the workspace README leaves open and only the task harness states, baseline scores below 100% (money 62.5%, cart 80%) and convention-carrying profiles (instructions/skills/agents) reach 100%. General packs that were cheaper than `full` on the previous saturated benchmark (occam/static-checks/post-edit-hook/rules) do NOT improve score here because they carry no task-specific conventions — they match baseline. This reproduces the pre-fix interval-overlap effect deliberately and shows harness value is knowledge/task-dependent, not universal. Money skills/post-edit-hook wall times (2931s/2009s) include laptop sleep pauses; token counts are the reliable cost signal.

## 2026-12-31 — discriminating tasks on local Qwen3.5-4B (better-than-full overall set)

**Scope:** run the same two discriminating tasks with the better-than-full overall profile set (baseline, instructions, skills, agents, rules, occam, static-checks, post-edit-hook) on `local/qwen3.5-4b` (Qwen3.5-4B Q4_K_M, llama-server RTX 3050, baseURL http://172.19.112.1:8090/v1 from WSL). Out `.harness-bench/results-local-disc`. User rule: do not run profiles worse than full (karpathy-bias/validation/rigor/proof reserved for specific scenarios).

### greenfield-money-allocate LOCAL (baseline 434,854 tok / 369.2s, score 31.3%)

| Profile | Score | Status | Tokens (Δ) | Time (Δ) |
|---|---:|---|---:|---:|
| baseline | 31.3% | budget-exceeded | 434,854 (+0.0%) | 369.2s (+0.0%) |
| instructions | 50.0% | budget-exceeded | 456,655 (+5.0%) | 391.0s (+5.9%) |
| skills | 62.5% | ok | 384,844 (-11.5%) | 248.1s (-32.8%) |
| agents | 62.5% | ok | 328,258 (-24.5%) | 241.6s (-34.6%) |
| rules | 62.5% | ok | 256,088 (-41.1%) | 213.5s (-42.2%) |
| occam | 50.0% | budget-exceeded | 382,254 (-12.1%) | 313.3s (-15.1%) |
| static-checks | 31.3% | budget-exceeded | 419,361 (-3.6%) | 234.7s (-36.4%) |
| post-edit-hook | 50.0% | ok | 197,558 (-54.6%) | 163.1s (-55.8%) |

### brownfield-cart-repair LOCAL (baseline 303,019 tok / 172.7s, score 40.0%)

| Profile | Score | Status | Tokens (Δ) | Time (Δ) |
|---|---:|---|---:|---:|
| baseline | 40.0% | budget-exceeded | 303,019 (+0.0%) | 172.7s (+0.0%) |
| instructions | 60.0% | budget-exceeded | 431,464 (+42.4%) | 237.6s (+37.6%) |
| skills | 46.7% | ok | 222,660 (-26.5%) | 231.9s (+34.3%) |
| agents | 13.3% | budget-exceeded | 316,275 (+4.4%) | 212.6s (+23.1%) |
| rules | 13.3% | budget-exceeded | 302,392 (-0.2%) | 85.9s (-50.3%) |
| occam | 13.3% | budget-exceeded | 364,180 (+20.2%) | 247.1s (+43.0%) |
| static-checks | 33.3% | ok | 234,040 (-22.8%) | 141.1s (-18.3%) |
| post-edit-hook | 26.7% | budget-exceeded | 354,079 (+16.9%) | 208.6s (+20.7%) |

### Conclusion (local vs Alibaba)
Local Qwen3.5-4B never reaches 100% on either task (max money 62.5%, cart 60.0%), unlike Alibaba flash where convention-carrying profiles hit 100%. Harness still raises score modestly (money 31.3% -> 62.5% via skills/agents/rules; cart 40% -> 60% via instructions) but the weak model plateaus below 100% and frequently hits budget-exceeded; some profiles even regress (cart agents/rules/occam 13.3% < baseline 40%). This supports the capability-matched hypothesis: a harness only helps when the model is capable enough to exploit it; below that capability threshold it adds overhead or noise rather than correctness.

## 2026-12-31 — local Qwen full-task matrix (partial, stopped on request)

**Scope:** run all 9 tasks previously run with DeepSeek (word-count, slugify, csv-summary, expr-eval, interval-overlap, wason, blanket, money-allocate, cart-repair) on `local/qwen3.5-4b` with the better-than-full set INCLUDING `full` (baseline, instructions, skills, agents, rules, full, occam, static-checks, post-edit-hook = 9 profiles; excluding worse-than-full karpathy-bias/validation/rigor/proof). Out `.harness-bench/results-local-disc`. Stopped on user request after the last run crashed.

- **INCIDENT / FIX** — local `full` run on word-count overwrote Windows global `C:\Users\lucas\.config\opencode\AGENTS.md` (isolation leak; runner sets WSL-path HOME/USERPROFILE/XDG which Windows opencode may ignore). Restored original AGENTS.md from WSL copy; local helper now backs up and restores global AGENTS.md around every run.
- **CRASH** — `greenfield-csv-summary`/`instructions` aborted with Node OOM (JavaScript heap out of memory, exit 134, ~351s, steps=25/tools=26); incomplete run dir removed. No test process remained.
- **COMPLETED LOCAL RUNS (35)** — money-allocate 8 profiles (no full yet): baseline 31.3% budget-exceeded; skills/agents/rules 62.5% ok; instructions/occam/post-edit-hook 50%; static-checks 31.3%. cart-repair 8 profiles (no full yet): baseline 40%; instructions 60%; skills 46.7%; static-checks 33.3%; post-edit-hook 26.7%; agents/rules/occam 13.3%. word-count 9 profiles: only full 100% (budget-exceeded), all others 0%. slugify 9 profiles: instructions 100% ok, skills 100% ok, all others 0%.
- **PENDING (46 runs)** — csv-summary 8 remaining profiles, expr-eval 9, interval-overlap 9, wason 9, blanket 9, plus full on money-allocate and cart-repair (2). Local Qwen server stopped to free GPU; restart with start-qwen-detached.ps1 (baseURL from WSL: http://172.19.112.1:8090/v1).
