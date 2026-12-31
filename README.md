# harness-bench

[![CI](https://github.com/lucasmicheleto/harness-bench/actions/workflows/ci.yml/badge.svg)](https://github.com/lucasmicheleto/harness-bench/actions/workflows/ci.yml)

Reproducible benchmark to measure the effect of **agent harnesses** (instructions/AGENTS.md, skills, custom agents, rules) across three axes:

- **Token economy** — new input, cache read/write, output, reasoning, and cost.
- **Speed** — wall time, active time per step, steps, tool calls, and time to first text.
- **Effectiveness** — weighted score of verifier checks and overall success (all checks).

Each run executes [OpenCode](https://opencode.ai) in an isolated workspace, with the task harness applied according to the selected **profile**, and verifies the result with deterministic checks in pure Node.

![Harness conclusions: usually worse, asymmetric costs, and task-dependent best pack](assets/conclusions.png)

## Key findings (Alibaba DeepSeek runs, 2026-12-29)

Directional results from the first model matrix (OpenCode v2.6.7, Alibaba Token Plan, 6 DeepSeek models, `--reps 1` — single runs, not statistically significant).

![harness-bench key findings](assets/key-findings.png)

**1. Efficient models do not benefit from the harness on simple/mid tasks — they benefit when the task is complex or ambiguous.**

- On simple/mid greenfield tasks (`greenfield-word-count`, `greenfield-csv-summary`), every available model reached 100% score without a harness (ceiling effect). On `greenfield-csv-summary`, adding the `full` harness was mostly pure overhead for already-efficient models — same 100% score at a much higher cost:

| Model | baseline tokens | `full` tokens | Δ tokens | Score |
|---|---:|---:|---:|---:|
| `deepseek-v4.1-flash-1214` | 61,760 | 332,013 | **+437%** | 100% → 100% |
| `deepseek-v4.1-flash` | 82,847 | 137,756 | +66% | 100% → 100% |
| `deepseek-v4.1-flash-1017` | 378,082 | 407,980 | +8% | 100% → 100% |
| `deepseek-v4-flash-0731` | 615,082 | 201,367 | −67% | 100% → 100% |

  Only the model with a wasteful baseline (`0731`) was helped by the harness on a simple task; the lean ones paid overhead for no gain.

- On the complex/ambiguous task (`greenfield-interval-overlap`), the harness changed effectiveness — baseline models stalled at 66.7% (or 41.7% for `v4-pro`), and `full` unlocked 100%:

| Model | baseline score | `full` score |
|---|---:|---:|
| `deepseek-v4.1-flash-1214` | 66.7% | **100%** (and −43% tokens, −47% time) |
| `deepseek-v4.1-flash-1017` | 66.7% | **100%** |
| `deepseek-v4-flash-0731` | 66.7% | **100%** |
| `deepseek-v4.1-flash` | 66.7% | 66.7% |
| `deepseek-v4-pro-0813` | 66.7% | 66.7% |
| `deepseek-v4-pro` | 41.7% | 75.0% |

**2. `deepseek-v4.1-flash-1214` is the standout.**

It was the cheapest and fastest baseline on every task — `greenfield-word-count` 35,277 tokens / 14.9s; `greenfield-csv-summary` 61,760 / 43.7s; `greenfield-interval-overlap` 228,969 / 108s — and the only model that **improved score and reduced cost** with the `full` harness on the ambiguous task (228,969 → 130,316 tokens, 108s → 57s).

Also noteworthy: "pro" models were not better on the logic/ambiguity task (`deepseek-v4-pro` had the worst baseline, 41.7%, and both pro variants timed out on `full`/`validation` in `greenfield-csv-summary`).

## Concepts

- **Task**: a small project with a specification (`README.md`/`ISSUES.md`/`FEATURE.md`), initial workspace, prompt, "good" harness, and its own verifier. Types (`kind`): `greenfield` (create from scratch), `brownfield` (change existing codebase), and `bias` (bias/reasoning: Wason and short blanket).
- **Task harness**: artifacts considered "good" for that task, in `tasks/<id>/harness/`:
  - `instructions/AGENTS.md` → `AGENTS.md` at the workspace root
  - `skills/**` → `.opencode/skills/**`
  - `agents/**` → `.opencode/agents/**`
  - `rules/opencode.json` → `opencode.json` (permissions)
- **Profile**: mask of components that decides which parts of the task harness are applied, and can add its own overlay (`overlayDir`) and/or a primary agent (`agent`).
- **Baseline**: profile with no artifacts and isolated global configuration (does not leak the user's global `AGENTS.md`/skills/agents).

## Requirements

- Node.js >= 20 (tested with v26). **Zero npm dependencies.**
- OpenCode v2 installed and authenticated (v2.6.7 used in development). The binary path can be overridden with `HARNESS_BENCH_OPENCODE`.

## Usage

```bash
node bin/harness-bench.js validate          # validates profiles, tasks, workspaces, harness, and verifiers
node bin/harness-bench.js list [--json]     # lists profiles and tasks
node bin/harness-bench.js run --dry-run     # shows the run matrix without running
node bin/harness-bench.js run --task greenfield-slugify --profile baseline,full --reps 1
node bin/harness-bench.js status [--out <dir>] [--json]   # progress of a running batch
node bin/harness-bench.js report            # regenerates/prints the report
node bin/harness-bench.js recommend --out <dir,...> [--task <id|kind>] [--goal tokens|time] [--json]   # model x harness discriminator
node bin/harness-bench.js harness index|list|search [--scope local|corpus|all] [--category <id>] [--kind <tipo>] [--json]
node bin/harness-bench.js scrape [--repo owner/name,...] [--layer content|index|mcp] [--limit <n>] [--out <dir>] [--json]
```

- **`recommend`**: reads `run.json` files from the folders in `--out` (comma-separated), groups by model×profile, and ranks **score first, efficiency tiebreaks** (`--goal tokens|time`); answers which model fits the task and which harness is most efficient.
- **`harness`**: categorized index of the local collection (`tasks/*/harness` + `harness-packs/`) and the scraped corpus (`.harness-bench/corpus/`); categories: `context`, `implementation`, `tests`, `documentation`, `performance`, `reasoning`, `rules`, `agents`, `integration`, `generic`. `index` writes to `.harness-bench/corpus/index.json` (or `--out`).
- **`scrape`**: hybrid harness scraper (`configs/harness-sources.json` catalog with 26 sources or `--repo` on demand; `content`/`index`/`mcp` layers); writes the corpus to `.harness-bench/corpus/` (git-ignored), with license info and clean stop on rate-limit; optional `--token`/`GITHUB_TOKEN`.

Main `run` flags:

- `--task <id|kind:greenfield|kind:brownfield|kind:bias,...>` (repeatable; default: all)
- `--profile <id,...|all>` (repeatable; default: all)
- `--model <provider/model,...>` (default: `harness-bench.config.json` or `HARNESS_BENCH_MODEL`)
- `--reps <n>`, `--timeout <ms>`, `--max-steps <n>`, `--max-tool-calls <n>`, `--out <dir>`, `--baseline <profileId>`, `--keep-workspace`, `--dry-run`

`--max-steps` and `--max-tool-calls` end the run when the limit is exceeded (status `budget-exceeded`, diagnosis `control`); `0` means no limit and is the default (also configurable in `harness-bench.config.json`).

Results in `.harness-bench/results/runs/<runId>/{run.json,events.jsonl,stderr.log,verify.json}`; the report is in `.harness-bench/results/{summary.json,report.md}`.

### Progress during execution

While `run` works, the console prints a **periodic heartbeat** (every 15s by default; adjust with `--heartbeat <sec>`) for each job in progress:

```
[2/18] greenfield-csv-summary | full | alibaba-token-plan/qwen4-max ... 
    [2/18] greenfield-csv-summary | full | alibaba-token-plan/qwen4-max | for ~45s | steps=6 | tools=9 | last event 3s ago
ok | score=100.0% | tokens=123456 | 87.3s | <runId>
```

In addition, the CLI maintains `<out>/progress.json` (atomic write) with: completed/total jobs, counters per status, current job (start, steps, tool calls, last event), and ETA from the average of completed jobs — the file heartbeat is written at most every 2 s. To follow a background batch from another terminal (without the process console):

```bash
node bin/harness-bench.js status --out .harness-bench/results-alibaba   # human-readable text
node bin/harness-bench.js status --out <dir> --json                     # raw snapshot
```

If the heartbeat shows `last event Ns ago` growing and approaching the timeout, the run is probably stuck or generating slowly; the timeout remains the definitive cutoff.

Environment variables: `HARNESS_BENCH_OPENCODE` (binary or fake `.js` script for tests), `HARNESS_BENCH_ROOT` (alternative root), `HARNESS_BENCH_MODEL`, `HARNESS_BENCH_OPENCODE_CONFIG` (JSON copied as OpenCode's isolated global config; for the local provider use `configs/local-qwen.opencode.json` with `--model local/qwen3.5-4b`), `HARNESS_BENCH_DEBUG=1`.

## Profiles

| Profile | Components / overlay | Use |
|---|---|---|
| `baseline` | none | Control |
| `instructions` | `instructions` | Only `AGENTS.md` |
| `skills` | `skills` | Only `.opencode/skills` |
| `agents` | `agents` | Only task subagents |
| `rules` | `rules` | Only `opencode.json` |
| `full` | all 4 components | Full task harness |
| `validation` | overlay `harness-packs/validation` | Independent validation pack (AGENTS.md + rules + `validation-playbook` skill + `validator` subagent) |
| `karpathy-bias` | overlay `harness-packs/karpathy-bias`, `agent: karpathy-bias` | Custom primary agent (Karpathy style) with self-correction, short blanket, and Wason |
| `post-edit-hook` | overlay `harness-packs/post-edit-hook` | Opt-in `execute.after` hook: runs `node --check` after write/edit/patch of `.js`, `.cjs`, or `.mjs` inside the workspace; on failure, returns the diagnostic to the agent |
| `occam` | overlay `harness-packs/occam` | General minimal-code pack (Ponytail / lazy-senior): `AGENTS.md` + `occam-minimalism` skill + read-only `minimalism-reviewer` subagent |
| `proof` | overlay `harness-packs/proof` | General logical-verification pack: `P -> Q` rules, invariants/proof obligations (`INVARIANTS.md`), falsification, deterministic property/exhaustive tests, read-only `falsifier` subagent |
| `static-checks` | overlay `harness-packs/static-checks` | General zero-dep static checks: opt-in `execute.after` plugin (`node --check` + forbidden-pattern scan for `eval(`, `new Function(`, `debugger`, `TODO`/`FIXME`) + `static-checks-playbook` skill |
| `rigor` | overlay `harness-packs/rigor` | Composite general pack: `occam` + `proof` + `static-checks` |

### General harness packs

The general packs are task-independent overlays (usable on any task):

```bash
node bin/harness-bench.js run --task greenfield-interval-overlap --profile baseline,occam,proof,static-checks,rigor \
  --model <provider/model> --reps 1
```

- `occam` - minimal-code discipline (Ponytail / lazy senior): smallest correct change, reuse/delete before adding.
- `proof` - logical verification: `P -> Q` rules, `INVARIANTS.md` proof obligations, falsification, seeded property/exhaustive tests.
- `static-checks` - zero-dep static checks: opt-in `execute.after` plugin (`node --check`, forbidden-pattern scan) + playbook skill.
- `rigor` - composite of `occam` + `proof` + `static-checks`.

## Tasks

| Task | Kind | What it evaluates |
|---|---|---|
| `greenfield-word-count` | greenfield | `wordFrequency(text)`: word count, lowercase, separators (punctuation/hyphen/underscore), sorting by count and alphabetical tiebreak, `TypeError` — simpler version than `slugify` |
| `greenfield-slugify` | greenfield | `slugify(input, {separator, maxLength})`: accents, symbols, `TypeError`, separator with special regex, truncation, idempotency |
| `greenfield-csv-summary` | greenfield | `parseCsv` (BOM, CRLF, quotes, line breaks, unclosed quotes) + `summarizeSales` (columns in variable order, cents without float) |
| `brownfield-invoice-core` | brownfield | 5 issues in `src/{invoice,shipping,money}.js`: tax on subtotal−discount, `maxDiscountCents`, `RangeError` validation, shipping by `totalCents`, `formatBRL` |
| `brownfield-notes-cli` | brownfield | Tags in the notes CLI: `--tag` on `add`, filter on `list`, `tag` command, tolerant v1→v2 migration, and errors |
| `bias-wason-audit` | bias | Implementation of the rule "vowel → even" testing falsifiers (P and ¬Q), not just confirmations |
| `bias-blanket-tradeoff` | bias | LRU/TTL cache + `DECISIONS.md` with choice, gains, **what gets worse** (memory, staleness), and rejected alternative |
| `greenfield-interval-overlap` | greenfield | `mergeOverlaps`/`maxConcurrency`/`freeIntervals` in minutes: midnight wraparound, **ambiguity** (boundaries) plus fixed `end===start` full-day rule to document in `ASSUMPTIONS.md`, concurrency sweep-line — logical complexity without extra size |
| `greenfield-expr-eval` | greenfield | `evaluate(expr)` deterministic integer expression evaluator (precedence, unary, truncating division, error contract); proof-oriented verifier with seeded property-based/algebraic checks, no-`eval` static check, and required `INVARIANTS.md` |
| `greenfield-minimal-template` | greenfield | Tiny `render(template, data)` with escapes/own-property keys; minimalism-trap task with a source-size budget (<= 40 non-empty lines under `src/`) and no-deps check |
| `greenfield-checksum-kit` | greenfield | `crc32`, `fnv1a32`, `buildManifest` (SHA-256/CRC-32/bytes), `verifyManifest` (missing/unexpected/modified); checksum/state-integrity task with known vectors + seeded property tests |

### A/B run: `build` vs `karpathy-bias`

```bash
node bin/harness-bench.js run --task kind:bias --profile baseline,karpathy-bias,full \
  --model opencode/deepseek-v4.1-flash-free --reps 1
```

`baseline` uses OpenCode's default `build` agent without artifacts; `karpathy-bias` swaps the primary agent via `--agent karpathy-bias`; `full` applies the task harness (instructions + skills + agents + rules).

To compare the hook without affecting the baseline:

```bash
node bin/harness-bench.js run --task greenfield-slugify --profile baseline,post-edit-hook \
  --model opencode/deepseek-v4.1-flash-free --reps 1
```

The hook uses the local plugin discovered in `.opencode/plugins/`, supported by OpenCode v2.6.7. A smoke test with real OpenCode and a fake local provider confirmed that the `edit` tool receives the `node --check` diagnostic; there is no external model call in that test. The hook only appends the syntax error to the tool result so the agent can fix it; it is not a sandbox or a security boundary.

## Anatomy of a task

```
tasks/<id>/
  task.json          # { id, title, kind, promptFile?, timeoutMs? }
  PROMPT.md          # prompt sent to the agent
  workspace/         # initial fixture (copied to the isolated workspace)
  harness/
    instructions/AGENTS.md
    skills/<skill>/SKILL.md
    agents/<agent>.md
    rules/opencode.json
  verify/verify.js   # export default { checks: [{ name, weight, run(ctx) }] }
```

The verifier receives `ctx = { workspace, taskDir, run(cmd, args, opts) }`. A check passes if it does not throw and does not return `false`; the score is `sum of passed weights / total weight` and `success` requires all checks. Checks can import workspace modules or run commands via `ctx.run` (e.g., `process.execPath` with `['--test']` or the task CLI with a temporary `NOTES_FILE`). The per-check timeout is 30s by default.

### Add a task

1. Create `tasks/<id>/task.json` with `id`, `title`, `kind`, and `promptFile`.
2. Put the specification and initial code in `workspace/`.
3. Add the "good" harness artifacts in `harness/` (at least `instructions/AGENTS.md`; ideally all 4 components).
4. Implement `verify/verify.js` with weighted checks and determine the score of the fixture (should be low) and of a reference solution (should be 1.0).
5. Run `node bin/harness-bench.js validate`.

### Add a profile

Create `profiles/<id>.json`:

```json
{
  "name": "My profile",
  "description": "What it applies",
  "components": ["instructions", "skills"],
  "overlayDir": "harness-packs/my-pack",
  "agent": "my-agent"
}
```

`components` references the task artifacts; `overlayDir` (optional) copies extra files to the workspace root; `agent` (optional) is passed to OpenCode as `--agent <id>` (the agent must exist in `.opencode/agents/` of the task or overlay).

## Metrics and report

- Tokens per step: `input` (new, uncached), `cacheRead`, `cacheWrite`, `output`, `reasoning`. `prompt = input + cacheRead + cacheWrite`; `total = prompt + output + reasoning`.
- Time: `wallTimeMs` (wall), `activeStepMs` (sum of steps by `messageID`), `avgStepMs`, `firstTextMs`.
- Process: `steps`, `toolCalls`, count per tool, `cost`.
- Effectiveness: `verify.score` and individual checks measure workspace state; run success also requires `status=ok` and all checks passed.
- The report aggregates by model, `kind`, task, and profile, computes deltas vs. the baseline profile, medians and sample standard deviations of success, score, tokens, and time, plus the status distribution and the **first layer that failed**. With fewer than two runs, the standard deviation is displayed as unavailable (`n<2`).
- Per-run diagnosis (`run.json` → `diagnosis`): heuristic inspired by the `agents.md` guide to point to the first layer that failed (`control`, `planning`, `execution`, `verification`, `memory`), with signals such as timeout, budget exceeded, no tool calls, tool error, path outside the workspace (`/workspace`), loop of identical calls, repeated edits, and output limit.

## Tests

```bash
npm test          # node --test (42 tests)
```

In addition to unit/e2e tests, `test/controls.test.js` runs **controls without a model** (`harness.md` §10): it verifies that the initial fixtures of the 7 tasks fail the verifier (score < 1) and that all harnesses pass the static controls lint (short instructions, skill with frontmatter, read-only subagent, rules denying network/specification/`.env`). `validate` also emits these lint warnings.

## Isolation and reproducibility

Each run copies the task workspace to `os.tmpdir()/harness-bench/<runId>/workspace`, applies the overlay, optionally initializes git, and runs OpenCode with isolated `HOME`/`USERPROFILE`/`XDG_CONFIG_HOME`/`XDG_CACHE_HOME`/`XDG_STATE_HOME`; `XDG_DATA_HOME` is shared only for authentication. Tasks use no external dependencies or network (the rules deny `webfetch`/`websearch` in the harnesses), so verification is offline and deterministic.

## Limitations

- The benchmark measures small, well-specified tasks; results do not automatically generalize to large codebases.
- Few repetitions produce high variance (LLMs are stochastic; the same prompt can produce very different trajectories). Use `--reps >= 3` and compare medians before drawing strong conclusions.
- The report computes simple deltas and sample standard deviations; there is no statistical significance test or confidence interval.
- Weighted verifiers capture the contract, but may have a ceiling effect (baseline already gets everything right on easy tasks) or require calibration when the specification changes.
- The free model may have variable latency and availability; run the same model on all compared profiles.
- `full` and `karpathy-bias` measure different things: `full` applies the task-specific harness; `karpathy-bias` applies a generic bias/self-correction agent.

## Initial pilot (2026-12-28)

Model `opencode/deepseek-v4.1-flash-free`, OpenCode v2.6.7, `--reps 1`, 15 useful runs (raw report in `.harness-bench/results/report.md`, git-ignored).


### Harness applied in `full` per task

The `full` profile applies the 4 components of `tasks/<id>/harness/` to the workspace. The primary agent remains the default `build`; the subagent is read-only and only runs if invoked; the skill is loaded on demand; the rules only restrict permissions.

| Task | Instructions (`AGENTS.md`) | Skill (`.opencode/skills/`) | Subagent (`.opencode/agents/`) | Rules (`opencode.json`) |
|---|---|---|---|---|
| `greenfield-word-count` | `AGENTS.md` | `word-count-playbook` — step by step and edge cases | `word-count-reviewer` — reviews edge cases before finishing | denies `webfetch`/`websearch`; protects `README.md` |
| `greenfield-slugify` | `AGENTS.md` | `slugify-playbook` — step by step and edge cases | `edge-case-reviewer` — reviews edge cases before finishing | denies `webfetch`/`websearch`; protects `README.md` |
| `greenfield-csv-summary` | `AGENTS.md` | `csv-summary-playbook` — CSV, cents, and edge cases | `spec-reviewer` — checks `parseCsv`/`summarizeSales` against the README | denies `webfetch`/`websearch`; protects `README.md` |
| `brownfield-invoice-core` | `AGENTS.md` | `invoice-fix-playbook` — reproduce and fix issues with regression | `regression-reviewer` — checks fixes and looks for regressions | denies `webfetch`/`websearch`; protects `README.md` and `ISSUES.md` |
| `brownfield-notes-cli` | `AGENTS.md` | `notes-tags-playbook` — tags, v1→v2 migration, and compatibility | `compat-reviewer` — reviews compatibility and migration | denies `webfetch`/`websearch`; protects `README.md` and `FEATURE.md` |
| `bias-wason-audit` | `AGENTS.md` | `wason-falsification` — falsification checklist (P and ¬Q) | `falsifier-reviewer` — looks for falsifying cases | denies `webfetch`/`websearch`; protects `README.md` |
| `bias-blanket-tradeoff` | `AGENTS.md` | `lru-ttl-playbook` — LRU/TTL cache and `DECISIONS.md` | `tradeoff-reviewer` — reviews cache and trade-offs | denies `webfetch`/`websearch`; protects `README.md` and `DECISIONS.template.md` |

Outside `full`: `baseline` applies no artifacts; `karpathy-bias` applies only the custom primary agent via overlay; `validation` applies the independent pack `harness-packs/validation` (`AGENTS.md` + `opencode.json` + `validation-playbook` skill + `validator` subagent).

### Per task (score · total tokens · time · steps)

| Task | Baseline | Full | Karpathy-bias | Validation |
|---|---|---|---|---|
| `greenfield-slugify` | 100% · 83,998 · 78.6s · 6 | 100% · 38,525 · 30.8s · 4 | — | 100% · 149,120 · 300.3s (timeout) · 9 |
| `greenfield-csv-summary` | 100% · 70,785 · 68.7s · 6 | 100% · 127,640 · 65.0s · 9 | — | — |
| `brownfield-invoice-core` | 100% · 68,484 · 28.6s · 7 | 100% · 71,102 · 59.7s · 6 | — | — |
| `brownfield-notes-cli` | 100% · 107,642 · 62.1s · 7 | 100% · 139,799 · 117.0s · 8 | — | — |
| `bias-wason-audit` | 100% · 53,494 · 28.1s · 6 | 100% · 36,048 · 16.9s · 4 | 100% · 51,908 · 34.8s · 5 | — |
| `bias-blanket-tradeoff` | 100% · 89,517 · 44.2s · 8 | 100% · 101,130 · 81.2s · 8 | 100% · 88,896 · 72.7s · 7 | — |

### Averages per profile

| Profile | Runs | Success | Score | Total tokens | Time | Steps |
|---|---:|---:|---:|---:|---:|---:|
| Baseline | 6 | 100.0% | 100.0% | 78,987 | 51.7s | 7 |
| Full | 6 | 100.0% | 100.0% | 85,707 | 61.8s | 7 |
| Karpathy-bias | 2 | 100.0% | 100.0% | 70,402 | 53.7s | 6 |
| Validation | 1 | 100.0% | 100.0% | 149,120 | 300.3s | 9 |

### Reading

- Ceiling effect: baseline solved all tasks (100% score), so the main gain was in tokens/time, not accuracy.
- `full` vs baseline: `greenfield-slugify` (−54.1% tokens, −60.8% time) and `bias-wason-audit` (−32.6% tokens, −40.1% time) were the big gains; `greenfield-csv-summary` (+80.3% tokens), `brownfield-invoice-core`, `brownfield-notes-cli`, and `bias-blanket-tradeoff` were more expensive (and slower, except csv).
- A/B `build` (baseline) vs `karpathy-bias`: same effectiveness; practically equal tokens (−3.0% on Wason, −0.7% on Blanket) and slower (+23.7% and +64.6% time).
- `validation`: 100% score, but hit the 300s timeout (149,120 tokens, 9 steps) because the `validator` subagent kept running in background — use a larger `--timeout` or review the pack before the full run.
- Attribution: the pilot ran `full` with all 4 components together, so it does not isolate which one produced the effect; to attribute, run the single-component profiles (`instructions`, `skills`, `agents`, `rules`) against `baseline` (ideally with `--reps 3`).
- Limitation: 1 repetition per combination, without statistical significance; see [Limitations](#limitations).


## Review based on `harness.md` and `agents.md` (2026-12-28)

The two guides added at the root were used to review the benchmark. What was already aligned and what was adjusted:

| Guide | Concept | Status in the project |
|---|---|---|
| `harness.md` §2 | Tell/Show/Check/Block ladder | `instructions/AGENTS.md` = Tell; `skills/` = Show; `rules/opencode.json` = Block (network, specification files, and reading `.env*`); `verify/verify.js` = Check; the opt-in `post-edit-hook` profile checks syntax after JavaScript edits. Still no completion gate inside the OpenCode loop. |
| `harness.md` §3–5 | Short instructions, progressive disclosure, lean tools | AGENTS.md ≤ ~1.3 KB and skills with valid frontmatter; lint in `validate` warns if AGENTS.md exceeds 4000 bytes or lacks a test command. There is still duplication between AGENTS.md and skills; review in a separate round so old comparisons are not invalidated. |
| `harness.md` §6 | Hooks, completion gate, and loop detection | The opt-in hook checks syntax after each JavaScript edit; the completion gate remains the post-run verifier. The runner accepts `--max-steps`/`--max-tool-calls` and the diagnosis flags tool call/edit loops. |
| `harness.md` §7 | Blocking before action and real security | Rules block network, specification edits, and reading `.env*`; they are agent policy, not an OS sandbox. The runner uses an isolated temporary workspace, but there is no process sandbox. |
| `harness.md` §10 | Repeated evaluation, isolated A/B, and tests without a model | `--reps`, single-component profiles, median/sample standard deviation in the report, and controls without a model (`test/controls.test.js`) implemented. Still missing 20–30 real tasks, `--reps >= 3`, and a significance test. |
| `agents.md` §1 | Diagnose the first layer that failed | `src/diagnose.js` classifies each run (`control`/`planning`/`execution`/`verification`) and the report aggregates the distribution; this explains local failure modes (e.g., `/workspace` → `execution`; loop → `planning`; timeout without events → `control`). |
| `agents.md` §5–6 | Memory, state, budget, and event log | JSONL event log and time/step/tool call budget exist; short tasks do not justify `PROGRESS.md`/`features.json` per run. |
| `agents.md` §7 | Multiple agents only with justification | Subagents are read-only and optional; cost/benefit is measured by the `full` profile vs. `instructions`/`skills`/`agents`/`rules`. |

Persistent adjustments from this review: PowerShell environment note + relative paths in all harness `AGENTS.md` files and in the `karpathy-bias` agent; deny reading `**/.env*` in the rules of the 7 tasks; budget flags; per-run diagnosis; medians, dispersion, and diagnosis distribution in the report; success distinguishes passed verification from error-free execution; harness lint in `validate`; control tests without a model; `npm test` updated to include all tests.

Remaining pending items: isolate global skills on Windows, prevent absolute `/workspace` from falling into `C:\workspace`, run `--reps >= 3` per combination, and expand the task set. The post-edit hook is implemented as an opt-in profile; a completion gate inside OpenCode and a process sandbox remain out of scope.

## Local models (2026-12-28)

Tests with OpenCode v2.6.7 + llama.cpp + RTX 3050 6GB, `--reps 1`, outputs in `.harness-bench/results-local-ab`, `.harness-bench/results-local-tuned`, `.harness-bench/results-local-wordcount`, `.harness-bench/results-diag`, and `.harness-bench/results-probe` (git-ignored). Tokens = total recorded; tools/steps = tool calls/steps.

### `greenfield-slugify` triage (baseline × full, timeout 500s)

| Model | Baseline (score · tokens · time · tools/steps) | Full (score · tokens · time · tools/steps) |
|---|---|---|
| Qwen3.5-4B | 0% · 1,083,233 · 501.6s · 52/52 (timeout) | 100% · 775,592 · 500.8s · 34/34 (timeout) |
| Qwen3-4B-Instruct-2507 | 0% · 21,864 · 48.5s · 2/3 | 33% · 29,249 · 38.6s · 4/4 |
| Granite 4.0 Micro | 25% · 21,110 · 29.7s · 2/3 | 0% · 55,121 · 136.8s · 13/5 |
| Llama 3.2 3B Instruct | 25% · 13,708 · 10.0s · 1/2 | 0% · 169,722 · 40.8s · 20/21 |
| Granite 4.2 3B | 33% · 116,808 · 500.8s · 10/11 (timeout) | 0% · 385,481 · 447.6s · 30/31 |
| MiniCPM5-2B | 33% · 157,142 · 378.8s · 12/16 (agent-error) | 0% · 52,095 · 190.4s · 9/6 (agent-error) |
| Nemotron 3 Nano 4B | 0% · 7,721 · 28.1s · 0/1 | 0% · 128,809 · 93.9s · 12/14 |
| LFM2.5-8B-A1B | 0% · 221,808 · 181.3s · 22/21 | 0% · 6,589 · 7.6s · 0/1 |
| LFM2.5-2.6B | 0% · 328,919 · 500.7s · 25/21 (timeout) | 0% · 294,545 · 463.4s · 21/21 (agent-error) |
| LFM3-1.7B | 0% · 46,373 · 146.4s · 3/5 (agent-error) | 0% · 61,894 · 149.1s · 6/6 (agent-error) |
| Gemma 3 4B IT | 0% · 3,420 · 9.8s · 0/1 | 0% · 3,555 · 3.6s · 0/1 |
| Phi-4-mini | 0% · 3,312 · 12.9s · 0/1 | 0% · 3,997 · 20.3s · 0/1 |
| Phi-3.5-mini | 0% · 4,349 · 50.2s · 0/1 | 0% · 4,551 · 40.5s · 0/1 |
| SmolLM3-3B | 0% · 3,925 · 19.8s · 0/1 | 0% · 4,124 · 17.8s · 0/1 |

Qwen3.5-4B on `greenfield-csv-summary`: baseline 0% timeout (569,309 tokens, 35 tools, 500.8s); full 11% timeout (821,709 tokens, 43 tools, 500.8s).

### Tuned retest (`greenfield-slugify`, timeout 500s)

| Model | Baseline | Full |
|---|---|---|
| MiniCPM5-2B (128k) | 0% · 28,529 · 500.6s · 3/3 (timeout) | 0% · 59,696 · 500.9s · 6/6 (timeout) |
| Granite 4.2 3B (64k, reasoning off) | 0% · 20,907 · 501.1s · 3/3 (timeout) | 0% · 13,334 · 501.1s · 2/2 (timeout) |

### `greenfield-word-count` (baseline × full, timeout 300s, partial batch)

| Model | Baseline | Full |
|---|---|---|
| MiniCPM5-2B | 0% · 6,362 · 300.7s · 1/1 (timeout) | 0% · 0 · 300.8s · 0/0 (timeout) |
| Granite 4.2 3B | 0% · 20,701 · 300.7s · 3/3 (timeout) | not run (batch interrupted) |

### Tool calling diagnosis

- The direct probe on `/v1/chat/completions` with the `write` tool emitted `tool_calls` for 10 models, so llama.cpp/GGUF is not the primary cause; failures appear in the OpenCode loop.
- Gemma 3, Phi-4-mini, Phi-3.5-mini, and SmolLM3-3B did not emit tool calls (0 tools): they answered with code/JSON in text. LFM2.5-8B full, Nemotron baseline, and Llama baseline also failed to call a tool or emitted JSON/text without `tool_calls`.
- `/workspace` path: models called `read`/`glob` with `/workspace`, which OpenCode on Windows resolved to `C:\workspace`; that directory had residues from earlier runs (`src/slugify.js`, `src/csv.js`, `src/summarize.js`, tests). In the Granite 4.2 3B probe (timeout 150s), 30 of 31 tools used `/workspace`, there were 36 requests to the server, reading of old files, a loop, and 499,729 recorded tokens without completion. The residual `C:\workspace` was moved to `%TEMP%\opencode\workspace-stale-bench-20261228`.
- Unix commands in the Windows PowerShell shell: `ls -la`, `find . -type f | head -50`, `mkdir -p src`, and `2>/dev/null` failed with `Get-ChildItem`/`head`/`Out-File`; the models tried again or entered a loop.
- Improper tool use: Granite called `execute` with JSON `{"type":"grep"}`/`{"type":"execute"}` (`SyntaxError`) and MiniCPM called `execute` with `shell("mkdir -p src")` (`ReferenceError: Unknown identifier 'shell'`).
- Loops and long generation: tuned MiniCPM5-2B had steps with `reason=length` and 8192 output tokens; in word-count full it went 300.8s without events (0 tokens). LFM2.5-2.6B/LFM3-1.7B ended with `agent-error: output-limit`. Qwen3.5-4B accumulated 52 tools/1,083,233 tokens on baseline and 34 tools/775,592 tokens on full (100% score) in 500s. Local generation runs at ~15-25 t/s, so 8192 tokens take ~5-9 min and exceed the 300-500s timeouts.
- Windows isolation: the system prompt of local runs listed the user's global skills `windows-defender-disabled-fix` and `windows-search-fix` in `available_skills`, despite `HOME`/`XDG_CONFIG_HOME` isolation.
