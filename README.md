# harness-bench

[![CI](https://github.com/lucasmicheleto/harness-bench/actions/workflows/ci.yml/badge.svg)](https://github.com/lucasmicheleto/harness-bench/actions/workflows/ci.yml)

`harness-bench` is a reproducible benchmark for measuring how agent harnesses — instructions (`AGENTS.md`), skills, custom agents, and rules — affect token economy, speed, and correctness.

Each run executes [OpenCode](https://opencode.ai) in an isolated workspace with a controlled harness profile and verifies the result with deterministic, dependency-free Node checks.

Across 7 tasks × 13 profiles (84 non-baseline profile–task comparisons) on `alibaba-token-plan/deepseek-v4.1-flash-1214`, every run scored 100%, so harnesses changed only cost and time — and they usually made it worse:

- **67%** of cells cost more than baseline
- losses exceeded **+100%** in **28/84** cells; average gain across the 28 improving cells: **20.4%**
- the best profile depended on task complexity

Results are directional (`--reps 1`, no statistical significance yet).

![Harness conclusions: usually worse, asymmetric costs, and task-dependent best pack](assets/conclusions.png)

## Key findings

- **Asymmetric risk (saturated tasks).** On the 7-task grid, **56/84** cells are worse than baseline on combined tokens+time (**51** both worse vs. **19** both cheaper). Median loss **+94.4%** vs. median gain **−14.5%**; the worst cell is **+602.5%** (tokens up to **+865.5%**), while the best is only **−60.2%**. Only `post-edit-hook` beats baseline across all 7 tasks (**−0.9%**). This asymmetry **reverses on knowledge-gated tasks** (below), where the harness closes a gap the baseline cannot.
- **Correctness ceiling — and when the harness breaks it.** On the 7 saturated tasks all **91 runs** scored **100.0%** with **0 failed checks**, so harness differences were cost/time, not accuracy (`proof` alone hit `budget-exceeded`, **36 > 35** tool calls, on **3/7** tasks despite passing all checks). The two new knowledge-gated tasks **break the ceiling**: baseline scores **62.5%** (`greenfield-money-allocate`) and **80.0%** (`brownfield-cart-repair`), while convention-carrying profiles (`instructions`/`skills`/`agents`) reach **100.0%** — and can also cut cost (cart `instructions`: **+20 pts** score at **−36.8%** tokens; `agents` is the cheapest 100%). General packs without task conventions (`occam`/`static-checks`/`post-edit-hook`/`rules`) stay at baseline.
- **Task complexity matters.** The best profile changes by tier, and tier rankings disagree (Spearman ρ: mid↔bias 0.16, low↔bias 0.38):

| Tier | Tasks | Best profile | Overall Δ vs baseline |
|---|---|---|---:|
| Low | `word-count`, `slugify` | `post-edit-hook` | **-24.4%** |
| Low-mid | `csv-summary` | `rules` | **-29.4%** |
| Mid | `expr-eval`, `interval-overlap` | `agents` | **-31.7%** |
| Bias | `wason`, `blanket` | `full` | **-19.0%** |

- **Model reasoning level (provisional).** Sparse cross-model data suggests a capability-matched effect rather than a monotonic one: harnesses help models with a closable gap (e.g., interval-overlap pre-fix **66.7% → 100%**, and the new knowledge-gated tasks **62.5%/80% → 100%**), do nothing for already-saturated tasks, and often hurt weak local models. A controlled multi-model experiment with `--reps >= 3` is still required.

## Quick start

Requires Node.js >= 20 (zero npm dependencies) and OpenCode v2 installed/authenticated.

```bash
node bin/harness-bench.js validate        # validate profiles, tasks, workspaces, harnesses, verifiers
node bin/harness-bench.js list            # list profiles and tasks
node bin/harness-bench.js run --task greenfield-expr-eval --profile baseline,full \
  --model alibaba-token-plan/deepseek-v4.1-flash-1214 --reps 1
node bin/harness-bench.js report          # regenerate/print the report
node bin/harness-bench.js recommend --out <dir> --goal tokens|time   # model × harness ranking
node bin/harness-bench.js status --out <dir>   # progress of a running batch
```

`run` supports repeatable `--task` (id or `kind:greenfield|brownfield|bias`) and `--profile`, plus `--reps`, `--timeout`, `--max-steps`, `--max-tool-calls`, `--out`, `--baseline`, `--dry-run`.

Budget limits produce status `budget-exceeded`.

Raw runs live in `.harness-bench/results/runs/<runId>/{run.json,events.jsonl,stderr.log,verify.json}`; reports in `.harness-bench/results/{summary.json,report.md}`.

## Design

- **Task:** a small project (`greenfield`, `brownfield`, or `bias`) with `task.json`, `PROMPT.md`, initial `workspace/`, a task harness in `harness/`, and a deterministic `verify/verify.js`.
- **Task harness:** `instructions/AGENTS.md` (root), `skills/**` (`.opencode/skills/`), `agents/**` (`.opencode/agents/`), and `rules/opencode.json`.
- **Profile:** selects which harness components apply, optionally adding an `overlayDir` and/or primary `agent` (`profiles/*.json`).
- **Baseline:** no artifacts, isolated global config (does not leak the user's global `AGENTS.md`/skills/agents).

### Profiles

| Profile | Components / overlay | Purpose |
|---|---|---|
| `baseline` | none | Control |
| `instructions` | `instructions` | Only `AGENTS.md` |
| `skills` | `skills` | Only `.opencode/skills` |
| `agents` | `agents` | Only task subagents |
| `rules` | `rules` | Only `opencode.json` |
| `full` | all 4 components | Full task harness |
| `validation` | overlay `validation` | Independent validation pack (AGENTS.md + rules + skill + subagent) |
| `karpathy-bias` | overlay `karpathy-bias` + custom primary agent | Self-correction, short blanket, Wason |
| `post-edit-hook` | overlay `post-edit-hook` | `execute.after` plugin: `node --check` after JS edits |
| `occam` | overlay `occam` | Minimal-code discipline + reviewer subagent |
| `proof` | overlay `proof` | Invariants, falsification, property/exhaustive tests + falsifier |
| `static-checks` | overlay `static-checks` | `node --check` + forbidden-pattern scan + playbook skill |
| `rigor` | overlay `rigor` | Composite: `occam` + `proof` + `static-checks` |

General packs (`occam`, `proof`, `static-checks`, `rigor`) are task-independent overlays usable with any task.

### Tasks

| Task | Kind | Evaluates |
|---|---|---|
| `greenfield-word-count` | greenfield | Word frequency with normalization, separators, sorting/tiebreak, `TypeError` |
| `greenfield-slugify` | greenfield | Slugify with accents, symbols, separator/maxLength options, idempotency |
| `greenfield-csv-summary` | greenfield | CSV parsing (BOM/CRLF/quotes) + sales summary in integer cents |
| `brownfield-invoice-core` | brownfield | Fix 5 invoice/shipping/money issues without regressions |
| `brownfield-notes-cli` | brownfield | Add tags to a notes CLI with tolerant v1→v2 migration |
| `bias-wason-audit` | bias | Rule "vowel → even": test falsifiers (P and ¬Q), not confirmations |
| `bias-blanket-tradeoff` | bias | LRU/TTL cache + `DECISIONS.md` with explicit trade-offs |
| `greenfield-interval-overlap` | greenfield | Interval merge/concurrency/gaps with midnight wraparound, ambiguity/assumptions, sweep-line |
| `greenfield-expr-eval` | greenfield | Deterministic integer expression evaluator + invariants, property/algebraic verifier |
| `greenfield-minimal-template` | greenfield | Tiny template renderer under a strict source-size budget, no deps |
| `greenfield-checksum-kit` | greenfield | CRC-32/FNV-1a/SHA-256 manifest + verification, known vectors/properties |
| `greenfield-money-allocate` | greenfield | Knowledge-gated: cent rounding (half-to-even) + largest-remainder allocation; conventions only in the harness |
| `brownfield-cart-repair` | brownfield | Knowledge-gated: repair a messy cart/pricing codebase from vague symptoms; repair-playbook carries the conventions |

## Metrics and reproducibility

- **Tokens:** `input`, `cacheRead`, `cacheWrite`, `output`, `reasoning`; `prompt = input + cacheRead + cacheWrite`; `total = prompt + output + reasoning`.
- **Time:** wall time, active step time, average step time, first-text latency. **Process:** steps, tool calls, tools, cost.
- **Effectiveness:** weighted verifier score; success requires `status=ok` and all checks passed.
- Reports aggregate by model, kind, task, and profile with deltas vs. baseline, medians, sample SDs (`n<2` shown when insufficient), status distribution, and failure layer (`control`/`planning`/`execution`/`verification`/`memory`).
- Each run uses an isolated temporary workspace and isolated `HOME`/`XDG_*` config (only auth data is shared); tasks are offline and deterministic.

- `validate`, `test/controls.test.js`, and `node --test test/*.test.js` cover configuration, verifiers, and no-model controls.

## Limitations

- Small, well-specified tasks; results may not generalize to large codebases.
- `--reps 1` in the reported grid: directional only, no significance tests or confidence intervals; use `--reps >= 3` and compare medians.
- Correctness has a ceiling effect (baseline already scores 100% on easy tasks); harness effects are mostly cost/time.
- Verifier weights may need recalibration when specifications change.
- The model-reasoning-level correlation is provisional (single-model full grid; cross-model data is sparse/older).

## Development

- **Add a task:** create `tasks/<id>/{task.json,PROMPT.md,workspace/,harness/,verify/verify.js}`; calibrate fixture (low score) and reference solution (1.0); run `validate`.
- **Add a profile:** create `profiles/<id>.json` with `components` plus optional `overlayDir`/`agent`; the agent must exist in `.opencode/agents/`.
- **Tests:** `node --test test/*.test.js` (or `npm test`); `node bin/harness-bench.js validate`.
- Additional CLI tools: `harness index|list|search` (categorized local/corpus index) and `scrape` (hybrid harness source scraper).
