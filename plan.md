# Plan — harness-bench

## Goal
Reproducible benchmark to measure the effect of agent harness artifacts (**instructions/AGENTS.md, skills, custom agents, rules**) across three axes:
- **Token economy** (new input, cache read/write, output, reasoning, cost)
- **Speed** (wall time, active time per step, steps, tools)
- **Effectiveness** (weighted score of verifier checks + overall success)

Covers **greenfield** (create from scratch), **brownfield** (existing codebase), and **bias** (bias/reasoning: Wason and short blanket) tasks to evaluate custom agents with self-correction.

## Architecture
- **Node.js ESM, zero dependencies** (`package.json` type module, Node >= 20).
- `bin/harness-bench.js`: CLI (`validate`, `list`, `run`, `report`).
- `profiles/*.json`: profiles = masks of harness components (`instructions`, `skills`, `agents`, `rules`) + optional `overlayDir` + optional primary `agent`.
  - `baseline`, `instructions`, `skills`, `agents`, `rules`, `full` (all 4 components), `validation` (validation pack via overlay), `karpathy-bias` (custom primary agent via overlay), and `post-edit-hook` (opt-in post-edit plugin).
- `tasks/<id>/`: `task.json` (`kind`: `greenfield` | `brownfield` | `bias`), `PROMPT.md`, `workspace/` (initial fixture), `harness/{instructions,skills,agents,rules}/`, `verify/verify.js`.
- `harness-packs/<id>/`: profile overlays copied to the workspace root (e.g., `AGENTS.md`, `opencode.json`, `.opencode/skills/**`, `.opencode/agents/**`, `.opencode/plugins/**`).
- `src/tasks.js`: task discovery/selection and overlay (`AGENTS.md` at root, `opencode.json`, `.opencode/skills`, `.opencode/agents`, and local plugins).
- `src/verify.js`: weighted check executors (`{ name, weight, run(ctx) }`), with a per-check timeout.
- `src/runner.js`: per run creates an isolated workspace in `os.tmpdir()/harness-bench/<runId>/workspace`, applies the overlay, initializes git, runs `opencode run --standalone --auto --archived --format json --model <model> [--agent <agent>] <prompt>` with isolated `HOME`/`XDG_CONFIG_HOME`/`XDG_CACHE_HOME`/`XDG_STATE_HOME` (shared data via `XDG_DATA_HOME` for auth), `OPENCODE_DISABLE_CLAUDE_CODE=1`.
- `src/metrics.js`: parses the OpenCode JSON stream and aggregates tokens/times/tools.
- `src/report.js`: aggregation by model/kind/task/profile, deltas vs. baseline, `summary.json` + `report.md`.
- `test/`: tests with `node:test` (42 tests: metrics, report, tasks, runner e2e with `fake-opencode.js`, cli, controls, and post-edit hook).
- Outputs in `.harness-bench/results/runs/<runId>/{run.json, events.jsonl, stderr.log, verify.json}`.

## Tasks
- `greenfield-word-count` (greenfield): `wordFrequency(text)` with lowercase, separators, sorting by count/tiebreak, and `TypeError` (simpler task than slugify).
- `greenfield-slugify` (greenfield): slugify library with `separator`/`maxLength` options and edge cases.
- `greenfield-csv-summary` (greenfield): `parseCsv` + `summarizeSales` (BOM, CRLF, quotes, cents without float).
- `brownfield-invoice-core` (brownfield): fix 5 invoice/shipping/`formatBRL` issues without regression.
- `brownfield-notes-cli` (brownfield): add tags to the notes CLI with tolerant v1→v2 migration.
- `bias-wason-audit` (bias): audit the conditional rule "vowel → even" without confirmation bias (Wason).
- `bias-blanket-tradeoff` (bias): LRU/TTL cache + `DECISIONS.md` with explicit trade-offs (short blanket).
- `greenfield-interval-overlap` (greenfield): `mergeOverlaps`/`maxConcurrency`/`freeIntervals` in minutes with midnight wraparound; intrinsic ambiguity (boundary conventions, `end===start`, peak windows) that the agent must decide and document in `ASSUMPTIONS.md`; logical complexity (sweep-line) without extra size.

## Metrics
- Tokens: `input` (new, uncached), `cacheRead`, `cacheWrite`, `output`, `reasoning`; `prompt = input+cacheRead+cacheWrite`; `total = prompt+output+reasoning`.
- Time: `wallTimeMs`, `activeStepMs`, `avgStepMs`, `firstTextMs`.
- Process: `steps`, `toolCalls`, `tools`, `cost`.
- Effectiveness: `verify.score` (weighted sum of passed checks) and `verify.success` (all checks).

## Decisions
- The harness belongs to the task (each task defines its "good" AGENTS.md, skills, agents, and rules); profiles turn components on/off or apply their own overlay.
- Baseline = profile with no artifacts, with isolated global config so the user's global instructions/skills do not leak.
- The `validation` pack and the `karpathy-bias` profile are task-independent overlays.
- General (task-independent) harness packs are overlays too (same mechanism as `validation`/`post-edit-hook`); they are the priority research direction because they say more about how LLMs work and their limits than task-specific harnesses.
- Large models are deprioritized for now: they take too long and are rarely effective in the fully automated harness setup. Evaluation runs **one test at a time** (foreground, result shown immediately) using **flash models only** (e.g. `alibaba-token-plan/deepseek-v4.1-flash-1214`), instead of large background matrices.
- The verifier runs in-process via dynamic import; checks can call `ctx.run(cmd, args, opts)` with `cwd=workspace` and `WORKSPACE` in the env.
- External dependencies are forbidden in tasks (pure Node), for offline and deterministic execution.

## Roadmap
1. [done] Core: config, profiles, tasks/verify, runner, metrics, report, CLI.
2. [done] 4 base tasks: `greenfield-slugify`, `greenfield-csv-summary`, `brownfield-invoice-core`, `brownfield-notes-cli`.
3. [done] Profile extension: `rules` (opencode.json), custom overlay (`overlayDir`), and custom primary agent (`--agent`).
4. [done] `validation` pack (AGENTS.md + opencode.json + validation-playbook skill + validator subagent) and `validation` profile.
5. [done] `karpathy-bias` profile (Karpathy + self-correction + short blanket + Wason) and `bias-wason-audit`, `bias-blanket-tradeoff` tasks.
6. [done] Project unit/e2e tests (`tasks`, `verify`, `report`, `runner` with fake opencode, `cli`): 27/27 passing.
7. [done] pt-BR README and pilot run (15 useful runs with `opencode/deepseek-v4.1-flash-free`; analysis in the README).
8. [pending] Statistical run with `--reps >= 3` and timeout/`validation` pack review.
9. [done] Opt-in `post-edit-hook` profile with `node --check`, baseline isolation, tests, and smoke test of the real cycle in OpenCode v2.6.7.
10. [in progress] Alibaba run on Windows (`opencode.exe` v2.6.7): anti-`/workspace` environment note in the runner, `qwen3.8-flash` pilot, and matrix with `qwen3.8-flash`, `qwen4-max`, `kimi-k2.7-code`, `deepseek-v4.1-flash` on `baseline`/`full`/`validation` (+ `karpathy-bias` on the bias tasks), `--reps 3`, timeout 600s.
11. [done] Observable `run` progress: `src/progress.js` keeps `progress.json` in the results folder (atomic), updated at the start/end of each job and by heartbeat during execution (steps, tool calls, last event, average ETA); `status [--out <dir>] [--json]` subcommand.
12. [pending] Before the big run: fix the runner timeout cutoff (`killProcessTree` synchronous blocks the event loop when there is a child `opencode serve`; see Pending Items in `tasks.md`) and run the **short per-model probe** (4 models × 1 short task `greenfield-word-count` × `baseline`, `--reps 1`, `--timeout 300000`, `--max-steps 8`, `--max-tool-calls 12`, target <= ~5 min/model, output `.harness-bench/results-alibaba-probe`). The `--reps 3` matrix still depends on explicit user approval.
13. [in progress] `harness-bench recommend` (discriminator): from results, recommends model×harness per task (score first → efficiency tiebreaks, `--goal tokens|time`; reads multiple folders via `--out`). Implemented by a subagent with a free model, reviewed on local Qwen.
14. [in progress] Discover the right harness for a task: (a) local search in the repository's harness collection (`tasks/*/harness` + `harness-packs/`) — **Phase 1 done** (`harness-bench harness [index|list|search]`); (b) **Phase 2 done** (2a catalog of 26 sources in `configs/harness-sources.json` + 2b scraper `src/scrape.js`/`harness-bench scrape`, corpus in `.harness-bench/corpus/`); (c) Phase 3 integrate the corpus into the index/`search`/`recommend` (match by keywords/tags).
15. [in progress] **Higher-level (task-independent) harness packs** (built; evaluation pending) — general rigor harnesses that reveal how harness design affects LLM behavior and limits, measured across tasks (task-specific harness remains available for comparison):
    - `occam` (Ponytail / lazy-senior mindset): `AGENTS.md`, `occam-minimalism` skill, `minimalism-reviewer` subagent; profile `occam`.
    - `proof` (logical verification): rules P->Q, invariants/pre-postconditions, `INVARIANTS.md` proof obligations, falsification, deterministic seeded property-based + exhaustive tests, `falsifier` subagent; profile `proof`.
    - `static-checks` (zero-dep; AST deferred): opt-in `execute.after` plugin (`node --check` + forbidden-pattern scan), `static-checks-playbook` skill; profile `static-checks`.
    - `rigor` (composite): `occam` + `proof` + `static-checks`; profile `rigor`.
    - New tasks: `greenfield-expr-eval` (proof-oriented), `greenfield-minimal-template` (minimalism trap, source-size budget), `greenfield-checksum-kit` (checksum/state integrity) — each fixture 0 / reference 12/12.
    - Suite 79/79; `validate` OK (13 profiles, 11 tasks).
    - Pending: single-test-at-a-time evaluation (foreground, small/fast models only; large-model matrices deferred) and README findings; AST strategy remains deferred.
    - Debugging note (2026-12-30): `greenfield-interval-overlap`/`full` scored 100% on 2026-12-29 (PT fixture, opencode v2.6.7) vs 66.7% on 2026-12-30 (EN fixture, opencode v2.7.0). Isolation 1: PT fixture rerun on v2.7.0 scored 100% (called `interval-playbook` skill + reviewer). So v2.7.0 can reproduce 100%; EN translation reviewed against recovered PT originals and found semantically faithful; remaining suspects are fixture language vs run-to-run variance. EN `full` repeat on v2.7.0 scored 66.7% again (245,909 tokens, 126s, `skill=0`, no hidden glob, same two failed checks) - reproducible by fixture language/wording rather than single-run noise. Task bug fixed (2026-12-30): README now mandates `end === start` = full day (24h, `[0,1440)`), matching verifier and playbook skill; other decision points left unchanged. Post-fix single foreground EN `full` run scored 100.0% (285,777 tokens, 14 steps, `skill=1`), all 12/12 checks passing (wall duration 8462.9s was laptop sleep pause). Post-fix all-profile evaluation on `greenfield-interval-overlap` (flash-1214, one run each): all six profiles scored 100.0% (12/12); `proof` hit `budget-exceeded` (36 tool calls > 35 limit) so its success metric is 0% despite score 100%; `baseline`/`full`/`occam`/`static-checks`/`rigor` finished `ok`. Bias tasks tested with free `opencode/deepseek-v4.1-flash-free`, baseline profile, one foreground run each: `bias-wason-audit` 100.0% (117,018 tokens, 120.3s), `bias-blanket-tradeoff` 100.0% (167,700 tokens, 165.3s); both ok, zero failed checks, no skill/subagent/hidden glob. Free-model all-profile bias run hit opencode free quota mid-way (Wason `validation` scored 100% but status agent-error). All-profile bias evaluation completed on Alibaba flash only (`alibaba-token-plan/deepseek-v4.1-flash-1214`, `.harness-bench/results-alibaba-bias`): 13 profiles x 2 bias tasks = 26 runs, all `ok` and 100.0% score / 0 failed checks. Profiles differ only in token/time cost (e.g. Wason full 95,555 tokens/64s vs proof 313,598/161s; Blanket instructions 124,300/55s vs proof 299,309/273s). Standing decision (2026-12-30): benchmarks use only `alibaba-token-plan/deepseek-v4.1-flash-1214`; local Qwen is reserved for coding tasks. Mid-task evaluation `greenfield-expr-eval` completed across all 13 profiles with flash-1214 (`.harness-bench/results-alibaba-expr-eval`): all scored 100.0% (12/12 checks), `proof` status `budget-exceeded` (36 tool calls > 35). Baseline 115,074 tokens / 64.9s; cheapest `agents` -41.9%/-57.8% and `occam` -40.9%/-34.2%, most expensive `proof` +493.6%/+213.0%, `karpathy-bias` +421.3%/+158.1%, `rigor` +198.4%/+75.6%, `validation` +186.8%/+146.6%, `full` +146.9%/+80.0%. Harnesses did not improve correctness on this task (baseline already 100%), only changed cost/time. User formatting preference: result tables must always show percent relative to baseline. Completed `greenfield-interval-overlap` 13-profile matrix on Alibaba flash 1214 (`.harness-bench/results-en-fixed-profiles`): all 13 score 100.0%, 12/13 status ok (`proof` budget-exceeded); baseline 218,880 tok/101.0s. Four-task overall metric (equal-task mean token+time delta vs baseline, lower better): `instructions` -9.2%, `static-checks` -7.3%, baseline 0%, then all other profiles worse (up to `proof` +210.2%, 2/4 ok). Completed low/low-mid matrices `greenfield-word-count`, `greenfield-slugify`, `greenfield-csv-summary` (all 13 profiles, Alibaba flash 1214, `.harness-bench/results-alibaba-low-mid`): all score 100.0%, 38/39 ok (`slugify`/`proof` budget-exceeded); baselines 52,737 tok/13.8s, 103,546 tok/57.2s, 178,542 tok/69.8s. Complexity split (overall metric): low best `post-edit-hook` -24.4%, `rules` -1.5%, baseline 0%; low-mid best `rules` -29.4%, `agents` -24.6%, `occam` -14.5%; mid best `agents` -31.7%, `occam` -29.2%, `static-checks` -19.3%; bias best `full` -19.0%, `instructions` -8.7%; all 7 tasks `post-edit-hook` -0.9% then baseline 0%, worst `proof` +277.8%. User decision 2026-12-31: opencode free-model daily quota reset, resumed free evaluation; free `opencode/deepseek-v4.1-flash-free` completed Wason 13/13 profiles and Blanket 6 profiles before hitting quota again (`validation` agent-error). User then directed proceeding with Alibaba/local models: remaining Blanket profiles finished on Alibaba flash 1214 in `.harness-bench/results-opencode-free-bias` (validation, karpathy-bias, post-edit-hook, occam, static-checks, rigor ok; `proof` budget-exceeded; all 100.0%). Folder now covers 13/13 profiles both bias tasks (Wason all free; Blanket 6 free + 7 Alibaba); complete all-Alibaba bias matrix remains in `.harness-bench/results-alibaba-bias`.

## Review guided by harness.md and agents.md
Goal: check the benchmark harness against the principles of gradual controls (Tell/Show/Check/Block), control loop, context, persistence, verifiability, and repeated evaluation. Implement only gaps confirmed in the code and record evidence; do not turn didactic recommendations from the sources into automatic requirements without justification.

1. [done] Map existing controls in CLI, runner, verifier, and tests: there is timeout, optional budgets, temporary workspace, event log, and post-run verification. Agent policy is not the same as an OS sandbox.
2. [done] Map context and tool surfaces: prompt/overlays are task-specific; detailed logs are persisted; the README already documents isolation limits and known Windows path issues.
3. [done] Review evaluation and report: `--reps`, medians, and diagnostics already existed, but dispersion for important metrics was missing and the report counted a run with a process error as successful if the checks passed.
4. [done] Prioritize success semantics: success requires `status=ok` and all checks passed; the verifier score remains an independent measure of workspace state.
5. [done] Add sample SD for success, score, tokens, and time, show `n<2` when there is not enough sample, and cover the success/score distinction with a regression test. Do not add production infrastructure without demonstrated need.
6. [done] Update report and review documentation. Verification: 38 tests passed with `node --test`; `node bin/harness-bench.js validate` passed. `npm test`/`npm run validate` do not work on this UNC path because the npm shim starts `cmd.exe`, which does not support the WSL UNC directory.

Completed — `post-edit-hook`: the local OpenCode v2.6.7 `execute.after` plugin checks with `node --check` the `.js`, `.cjs`, and `.mjs` files changed inside the workspace; the profile is opt-in and the baseline receives neither plugin nor helper. Tests cover valid/invalid results, ignored tools and paths, and overlay on/off. Smoke test with real OpenCode and a fake local provider confirmed that an invalid edit returns `SyntaxError` to the agent. Separate evaluation pending items: run `--reps >= 3` across all combinations, expand the set with real tasks, and evaluate significance/confidence intervals. A completion gate inside the OpenCode loop and process sandbox remain documented limitations; they are out of scope for this task.
