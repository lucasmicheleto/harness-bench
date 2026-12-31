# Tasks — harness-bench

## Core
- [x] Scaffolding: `package.json`, `.gitignore`, `harness-bench.config.json`, `profiles/*.json`
- [x] `src/util.js`, `src/config.js`, `src/profiles.js`
- [x] `src/metrics.js` + `test/metrics.test.js` (4/4 passing)
- [x] `src/proc.js`, `src/verify.js`, `src/tasks.js`
- [x] `src/runner.js`
- [x] `src/report.js`
- [x] `bin/harness-bench.js` (validate, list, run, report)
- [x] `plan.md`, `tasks.md`, `memory.md`
- [x] `rules` component, profile overlay (`overlayDir`), custom primary agent (`--agent`), `bias` kind

## Base tasks (workspace + prompt + 4-component harness + calibrated verify)
- [x] `greenfield-word-count` (greenfield) — simpler task than slugify; verify: fixture 0 / reference 12/12 = 1.0
- [x] `greenfield-slugify` (greenfield) — verify: buggy/base ok
- [x] `greenfield-csv-summary` (greenfield) — verify: fixture 0 / reference 13/13 = 1.0 (4 checks fixed to load `summarizeSales`)
- [x] `brownfield-invoice-core` (brownfield) — verifier: fixture 0.25 / fix 1.0
- [x] `brownfield-notes-cli` (brownfield) — verifier: fixture 0.067 / fix 1.0
- [x] `greenfield-interval-overlap` (greenfield) — ambiguity + logical complexity task (merge/concurrency/gaps with midnight wraparound); verify: fixture 0 / reference 12/12 = 1.0

## Validation and bias
- [x] `validation` pack (`AGENTS.md`, `opencode.json`, `validation-playbook` skill, `validator` subagent) + `validation` profile
- [x] `karpathy-bias` profile + `karpathy-bias` primary agent
- [x] `bias-wason-audit` — verifier: biased code 0.333 / fix 1.0
- [x] `bias-blanket-tradeoff` — verifier: naive cache 0.30 / fix + `DECISIONS.md` 1.0
- [x] `node bin/harness-bench.js validate` OK (9 profiles, 7 tasks: 3 greenfield, 2 brownfield, 2 bias)

## Quality and tests
- [x] `tasks.js` (overlay/select) and `verify.js` tests — `test/tasks.test.js` (6/6)
- [x] `report.js` tests (aggregation/deltas/markdown) — `test/report.test.js` (4/4)
- [x] `runner.js` e2e test with fake opencode via `HARNESS_BENCH_OPENCODE` — `test/runner.test.js` (6/6)
- [x] CLI test (`validate`, `list`, `run --dry-run`, `report`) — `test/cli.test.js` (7/7)
- [x] Full suite: `node --test test/*.test.js` — 42/42 passing

## Documentation and pilot
- [x] README in pt-BR (concepts, usage, how to add tasks/profiles, metrics, limitations, initial pilot)
- [x] Pilot run on 6 tasks (15 useful runs) with `opencode/deepseek-v4.1-flash-free`, `--reps 1`: all 100% after fixing the `greenfield-csv-summary` verifier
- [x] A/B run `build` (baseline) vs `karpathy-bias` on the bias tasks: 100% both; `karpathy-bias` slower
- [x] Report regenerated at `.harness-bench/results/report.md` with `Δ Tokens`/`Δ Time` headers

## Hooks and automated controls
- [x] `post-edit-hook` — opt-in profile uses the local OpenCode v2.6.7 `execute.after` plugin to run `node --check` only on edited JavaScript inside the workspace.
  - Baseline without hook receives no plugin/helper; the hook returns the path and the first error diagnostic without changing the file.
  - Tests cover valid/invalid JavaScript, ignored calls, and overlay on/off; smoke test with real OpenCode and a fake local provider confirmed the `edit` → diagnostic cycle, with no external model.
  - The hook is quality feedback, not a sandbox or security boundary.

## Pending Items / Blockers
- [x] Runner: `killProcessTree` uses synchronous `spawnSync('taskkill', ...)`; when the tree has a child `opencode serve` server holding the stdout pipe, the call blocks the event loop, the 5s `killFallback` never runs, and `finish()` only happens on the real `close` (timeout job recorded 1450s for timeoutMs=600s). Fixed in `f0412c7` (async kill + `unref`), with a regression test via `test/fixtures/hanging-opencode.js` (pipe held by a detached child; completion via fallback in ~6.5s); suite 47/47.
- [ ] `validation` hit the 300s timeout in the `greenfield-slugify` pilot (`validator` subagent kept running in background); review the timeout (e.g., larger `--timeout`) or the pack before the full run.
- [ ] Run with `--reps >= 3` to reduce variance (the pilot is 1 repetition, without statistical significance).
- [x] `git init` + first project commit.

## Local model triage
- [x] llama.cpp workaround (KV q4_0/q8_0 + `-fa on`; `-nkvo`) and per-model launchers/configs
- [x] Test A/B `greenfield-slugify` for the local models (skipping Qwen3.5, already tested)
- [x] Remove models that scored nothing (Gemma 3, Phi-3.5, Phi-4-mini, SmolLM3, Mistral) and keep Qwen3.5, Qwen3-4B-2507, Granite 4.0 Micro, and Llama 3.2 3B
- [ ] Also run A/B on `greenfield-csv-summary` with the kept local models (optional)
- [x] Investigate effective tool calling with capture proxy (port 8091), llama-server logs, and run events
- [x] Remove the residual `C:\workspace` directory created by absolute `/workspace` paths from runs
- [~] A/B `greenfield-word-count`: MiniCPM5-2B baseline/full and Granite 4.2 3B baseline completed (all timeout 0%); Granite full and the other models interrupted (local execution abandoned for now on 2026-12-28 19:24)
- [x] Fix global skills isolation on Windows — 2026-12-28 19:20 probe with the runner's isolated env (`opencode.exe` v2.6.7) showed `available_skills` with only `OpenCode, Report`; the old leak does not reproduce in the Windows runner (it came from the WSL shim with Linux HOME). Reconfirm in a real run of the batch.
- [x] Prevent model `/workspace` paths from falling into `C:\workspace`: runner appends an environment note to the prompt forbidding absolute paths (commit `c28000b`, tests 42/42)

## Observable progress (new)
- [x] `src/progress.js`: atomic `progress.json` in the results folder (done/total, current job, counters per status, ETA)
- [x] Heartbeat in `runTrial`/`spawnOpencodeCapture` (steps, tools, events, last event) with throttling and optional callback
- [x] CLI: `run` feeds progress; `status [--out <dir>] [--json]` subcommand
- [x] `progress.js` tests (3) + `status` in the CLI; suite 46/46; documented in the README

## Post-A/B adjustments (new)
- [x] Fix timeout cutoff in the runner: async kill (`f0412c7`) + regression test with a held pipe; completion in fallback ~5s after the limit
- [ ] Clean up `opencode serve` servers/orphans at the end of each batch (only those created by the bench — never user processes)

## Discriminator / recommender (new)
- [x] `harness-bench recommend` (commit `ca8b304`, suite 52/52): given `--out <dir,...>` + `--task`, groups by model×harness and ranks **score first, efficiency tiebreaks** (`--goal tokens|time`). Answers "which model for the task" and "which harness is more efficient".

## Harness search + GitHub scraper (Phases 1, 2, and 3 completed; real validation done)
- [x] **Phase 1 (local, no network; DELIVERABLE = CATEGORIZED INDEX)** — `harness-bench harness [index|list|search]`: taxonomy of functional categories (`context`, `implementation`, `tests`, `documentation`, `performance`, `reasoning`, `rules`, `agents`, `integration`, `generic`); inventories `tasks/*/harness` + `harness-packs/` → `{kind, source, name, description, category, path, text}`; generates categorized `index.json`; `search <term> [--category]`. Module `src/harness.js`, CLI, and test (suite 59/59; index 37 items/10 categories).
- [x] **Phase 2 (hybrid scraper)** — `harness-bench scrape [--repo owner/name,...] [--limit N] [--out dir] [--token t]`: curated + on demand. Two layers:
  - [x] **Phase 2a — source catalog** (`configs/harness-sources.json`): 26 categorized sources (`layer`: 13 content, 7 index, 6 mcp; `taxonomy`; `description`), test `test/sources.test.js` 5/5.
  - [x] **Phase 2b — scraper** (`src/scrape.js` + `harness-bench scrape` CLI + `test/scrape.test.js`): `classifyPath`, `parseFrontmatter`, `loadSources` (fallback), `scrapeRepos` (API for tree+license, raw for content, rate-limit 403/429 for everything, optional token); corpus in `.harness-bench/corpus/`; real smoke `anthropics/skills --limit 2` OK.
  - [x] Integration: suite **69/69** + `validate` OK + real smoke + review/commit (master).
  - [x] **Phase 2c — `parseFrontmatter` bugfix**: YAML block (`description: >` / `|`) handled in `src/scrape.js` and `src/harness.js` + tests; suite 71/71.
  - **Content (direct harvest)**: `anthropics/skills`, `anthropics/knowledge-work-plugins`, `google/skills`, `openai/skills`, `vercel-labs/skills`, `vercel-labs/agent-skills`, `obra/superpowers`, `mattpocock/skills`, `addyosmani/agent-skills`, `agentskills/agentskills`, `agentsmd/agents.md`, `garrytan/gstack`, `VoltAgent/claude-code-skills`.
  - **Index (2nd hop to discover repos)**: `Wellux/awesome-agent-skills`, `open-agent-craft/awesome-agent-skills`, `sapeyasapeya-create/awesome-agent-instructions`, `Abdalkaderdev/awesome-coding-agent-skills`, `liuxiaopai-ai/awesome-agents`.
  - **MCP**: `mcpHQ/awesome-mcp-servers`, `modelcontextprotocol/servers`, `punkpeye/awesome-mcp-servers`, `tolkonepiu/best-of-mcp-servers`.
  - Corpus in `.harness-bench/corpus/` (git-ignored), records `{ source, repo, path, url, license, kind, name, description, text }`; matching `SKILL.md`, `.claude/agents/*.md`, `.cursor/rules/*`, `.cursorrules`, `AGENTS.md`/`CLAUDE.md`/`GEMINI.md`/`.github/copilot-instructions.md`, `mcp.json`/MCP configs.
- [x] **Phase 3 — integrate corpus into the index/search**:
  - [x] `src/harness.js`: `collectCorpus({rootDir})` reads `.harness-bench/corpus/*.json` → items in the same shape as local ones (`id`, `kind`, `source=repo`, `name`, `description`, `category`, `path`, `url`, `license`, `text`); `collectAll({rootDir, scope})` with scope `local|corpus|all`.
  - [x] CLI `harness`: `--scope local|corpus|all` flag (default all) on `index`/`list`/`search`; index includes corpus when it exists.
  - [x] Tests with fake corpus in temp rootDir (collectCorpus, collectAll scopes, corpus search) — suite 73/73.
  - [x] Real validation: `harness-bench scrape --layer content --limit 3` → 10 repos OK (29 files), clean stop on 429 at `agentsmd/agents.md`; `harness index` → **66 items/10 categories** (context 18, tests 18, agents 12, rules 9, integration 4, documentation 3, implementation 1, performance 1, reasoning 0, generic 0; kinds: instructions 18, skills 23, agents 12, rules 9, mcp 4).

## Alibaba run (new)
- [x] Short probe (2026-12-29 09:30): 3/4 models 100% on `greenfield-word-count`/`baseline` (deepseek-v4.1-flash 20.6s · qwen4-max 50.8s · qwen3.8-flash 74.3s); `kimi-k2.7-code` blocked by 403 `AccessDenied.Unpurchased` (plan does not include the model). Total batch in 150s.
- [ ] Check availability of the remaining models in the plan (kimi-k3.1-pro, kimi-k2.6, glm-5.4, qwen3.8-max, qwen3.7-plus, qwen3.7-max, qwen4-35b-a3b, deepseek-v4-pro-0813, deepseek-v4.1-flash-1214) with a cheap probe and define the final matrix set — probe done 2026-12-29: 8 accessible, Kimi all denied (403); still need to define the final set with the user
- [~] `qwen3.8-flash` pilot (28 runs): aborted at user request at 2/28 (both ok, score 100%, ~180s/job; qwen3.8-flash consumes ~220k tokens/job on bias tasks); partial results in `.harness-bench/results-alibaba-pilot`
- [~] Short A/B between models (MANUALLY ENDED at 4/16 at user request, ~20:11): only `qwen3.8-flash` completed 3 jobs — slugify baseline 100%/157.899t/156s, slugify full timeout 100%/177.686t/1450s (inflated by the cutoff bug), csv-summary baseline 100%/407.305t/356s; csv-summary full aborted (residue removed). Qwen4-max, Kimi-k2.7-code, and Deepseek-v4.1-flash did not run. Replaced by the probe above.
- [ ] Main matrix (AWAITING USER AUTHORIZATION — do not trigger without explicit order): 4 models (`qwen3.8-flash`, `qwen4-max`, `kimi-k2.7-code`, `deepseek-v4.1-flash`) × `baseline,full,validation` on 7 tasks + `karpathy-bias` only on the 2 bias tasks, `--reps 3`, `--timeout 600000`; one batch per model in `.harness-bench/results-alibaba/<model>`, merge and generate `report.md`
- [~] **DeepSeek matrix (COMPLETED 2026-12-29, PID 12232):** 6 deepseek models × `greenfield-csv-summary` × `baseline,full,validation` × `--reps 1` = 18 jobs, all 100% (ceiling); baseline by tokens `1214` 61.8k < `flash` 82.8k < `v4-pro` 164.5k < `1017` 378k < `pro-0813` 418k < `0731` 615k; both "pro" models hit timeout on full/validation. Next: extend to the other tasks per user decision.
- [x] **`interval-overlap` matrix (COMPLETED 2026-12-29, exit 0, 12 jobs/27min):** 6 models × `baseline,full` × 1 rep. `full` unlocked 1214/1017/0731 from 66.7%→100%, neutral on flash/pro-0813; `v4-pro` was the worst at baseline (41.7%) and rose to 75% with full. `1214` is champion (100% and cheapest).
- [ ] Review the `validation` timeout/pack result with 600s (old pilot pending item)
- [ ] Record the run analysis in the README/memory

## Higher-level (general) harness packs (built; evaluation pending)
- [~] AST strategy: **deferred by user**. `static-checks` uses the zero-dep path for now (`node --check`, import/export smoke, lexical forbidden-pattern scan) — vendoring a parser or a devDependency remains a future option
- [x] `occam` pack (Ponytail / lazy-senior): `AGENTS.md` + `occam-minimalism` skill + read-only `minimalism-reviewer` subagent + rules; profile `occam`
- [x] `proof` pack (logical verification): `AGENTS.md` (rules P->Q, invariants, `INVARIANTS.md`, falsification, seeded property/exhaustive tests) + `proof-playbook` skill + read-only `falsifier` subagent; profile `proof`
- [x] `static-checks` pack: opt-in `execute.after` plugin (`node --check` + forbidden-pattern scan for `eval(`, `new Function(`, `debugger`, `TODO`/`FIXME`), `static-checks-playbook` skill, `test/static-check.test.js` (6 tests); profile `static-checks`
- [x] `rigor` composite pack/profile = `occam` + `proof` + `static-checks` (merged AGENTS.md, verbatim skills/agents/plugin)
- [x] New discriminating tasks: `greenfield-expr-eval` (proof-oriented; seeded property/algebraic verifier; `INVARIANTS.md`; fixture 0 / reference 12/12), `greenfield-minimal-template` (minimalism-trap; source-size budget <= 40 non-empty lines; fixture 0 / reference 12/12), `greenfield-checksum-kit` (checksum/state-integrity; fixture 0 / reference 12/12)
- [x] Update count assertions (profiles 9→13, tasks 8→11, greenfield 4→7), add `test/static-check.test.js` to npm test; full suite **79/79**, `validate` OK (13 profiles, 11 tasks)
- [x] Fix task/verifier inconsistency found during evaluation: `greenfield-interval-overlap` README now mandates **full day** for `end === start` (`[0,1440)`, matching `verify/verify.js` and the playbook skill), with an explicit example; decision point reworded to a fixed rule that still must be documented in `ASSUMPTIONS.md`; verify tests + validate green (2026-12-30).
- [x] Post-fix EN `greenfield-interval-overlap`/`full` on opencode v2.7.0 + `deepseek-v4.1-flash-1214` (out `.harness-bench/results-en-fixed`): **100.0%** (12/12 checks), 285,777 tokens, 14 steps, `skill=1`, hidden glob absent, `subagent=0`; all previous failed checks now pass (recorded in `verification.md`/`memory.md`). Wall duration 8462.9s due to laptop sleep pause (user confirmed not an anomaly).
- [x] Post-fix all-profile evaluation on `greenfield-interval-overlap` (opencode v2.7.0, `alibaba-token-plan/deepseek-v4.1-flash-1214`, single foreground run per profile, out `.harness-bench/results-en-fixed-profiles`): all six score **100.0%** (12/12): `baseline` 218,880 tokens/101.0s/14 steps; `full` 300,925/125.6s/14; `occam` 140,536/94.8s/8; `proof` 730,281/236.9s/21 (`skill=1`, `subagent=1`, but status `budget-exceeded`: 36 tool calls > 35 limit, success metric 0%); `static-checks` 94,280/81.0s/7; `rigor` 186,638/97.3s/11. Hidden glob absent in all; `skill=0` in all except proof.
- [x] Focus on tasks themselves with free-model eval: ran both bias tasks on `opencode/deepseek-v4.1-flash-free` (not Alibaba) with `baseline` profile, one foreground run each (out `.harness-bench/results-opencode-free-bias`): `bias-wason-audit` **100.0%** (117,018 tokens, 120.3s, 9 steps, ok, 0 failed checks); `bias-blanket-tradeoff` **100.0%** (167,700 tokens, 165.3s, 12 steps, ok, 0 failed checks); both `skill=0`, hidden glob absent, `subagent=0`.
- [x] All-profile bias evaluation on Alibaba flash only (`alibaba-token-plan/deepseek-v4.1-flash-1214`, per standing benchmark-model decision; out `.harness-bench/results-alibaba-bias`): complete 13 profiles x 2 bias tasks (26 runs), all **ok / 100.0% / 0 failed checks**. Wason tokens 95,555 (full) to 313,598 (proof); Blanket tokens 124,300 (instructions) to 299,309 (proof). Free-model partial results preserved separately in `.harness-bench/results-opencode-free-bias` (both baselines + Wason instructions/skills/agents/rules/full ok 100%; Wason validation score 100% but agent-error from quota exceeded).
- [x] Isolation experiment 1 (PT fixture on v2.7.0): reconstructed old Portuguese `greenfield-interval-overlap` (workspace hash `a5923300...` exact; PT skill body from old events) as temporary task, ran `full` on opencode v2.7.0 + flash-1214: **100%** (398,069 tokens, 160s), called `interval-playbook` skill (`skill=1`), globbed hidden files, invoked reviewer subagent (`subagent=1`); temp task removed (validate OK 13 profiles/11 tasks; evidence in `.harness-bench/results-pt-iso`). Original PT source files recovered from opencode DB; EN translation reviewed against them and found semantically faithful. EN `full` repeat on v2.7.0 + flash-1214 (foreground): 66.7% (245,909 tokens, 126s), `skill=0`, hidden glob absent, same two failed checks. Two EN full runs both 66.7% without skill vs two PT runs both 100% with skill. Next: tweak/isolate causing variable (language/wording) and fix README-vs-verifier `end === start` inconsistency.
- [~] Evaluation (single test at a time, foreground; **large models dropped for now; flash models only**): run one job per command with `alibaba-token-plan/deepseek-v4.1-flash-1214`, print the result immediately, then decide the next job. `greenfield-interval-overlap` runs so far (opencode v2.7.0): `baseline` ok 66.7% (36,575 tokens, 28s); `full` ok 66.7% (305,868 tokens, 169s); `occam` ok 66.7% (89,424 tokens, 76s); `proof` ok 66.7% (476,766 tokens, 189s) — all four fail the same two checks (`midnight wrap and full day`, `free gaps`). Next single test: `static-checks` on `greenfield-interval-overlap` (then `rigor`), and the new tasks `greenfield-expr-eval`, `greenfield-minimal-template`, `greenfield-checksum-kit`; repeats and analysis with `report`/`recommend` later.
- [x] Mid-task evaluation: `greenfield-expr-eval` (mid complexity above `greenfield-csv-summary`) across all 13 profiles with `alibaba-token-plan/deepseek-v4.1-flash-1214`, one foreground single test at a time, out `.harness-bench/results-alibaba-expr-eval`: all 13 profiles score **100.0%** (12/13 status ok; `proof` score 100% but status `budget-exceeded`, 36 tool calls > 35). vs baseline 115,074 tok / 64.9s: `agents` -41.9% tok / -57.8% time, `occam` -40.9%/-34.2%, `instructions` -12.9%/-6.4%, `post-edit-hook` +3.4%/-32.5%, `static-checks` +4.2%/-4.5%; `full` +146.9%/+80.0%, `validation` +186.8%/+146.6%, `rigor` +198.4%/+75.6%, `karpathy-bias` +421.3%/+158.1%, `proof` +493.6%/+213.0%.
- [x] Complete `greenfield-interval-overlap` 13-profile matrix on Alibaba flash 1214 (`.harness-bench/results-en-fixed-profiles`): missing 7 profiles run one foreground single test at a time, all `ok` 100.0%: `instructions` 216,952 tok/82.2s; `skills` 256,686/102.0s; `agents` 166,248/97.8s; `rules` 132,373/55.5s; `validation` 290,071/121.4s; `karpathy-bias` 203,924/103.6s; `post-edit-hook` 230,786/73.5s. Full matrix: 13/13 score 100.0%, 12/13 status ok (`proof` budget-exceeded 36>35); baseline 218,880 tok/101.0s. 4-task overall metric ranking (Δ vs baseline, lower better): `instructions` -9.2%, `static-checks` -7.3%, baseline 0%, `agents` +3.9%, `occam` +4.3%, `post-edit-hook` +6.5%, `rules` +23.5%, `full` +26.6%, `skills` +47.0%, `rigor` +71.2%, `karpathy-bias` +74.0%, `validation` +90.8%, `proof` +210.2% (2/4 ok).
- [x] Low/low-mid complexity evaluation on Alibaba flash 1214 (out `.harness-bench/results-alibaba-low-mid`): complete 13-profile matrices for `greenfield-word-count` (low), `greenfield-slugify` (low), `greenfield-csv-summary` (low-mid), 39 runs total, 38 ok, `slugify`/`proof` budget-exceeded (36>35); all score 100.0%. Baselines: word-count 52,737 tok/13.8s; slugify 103,546 tok/57.2s; csv-summary 178,542 tok/69.8s. Complexity-split overall metric (equal-task mean token+time ratio vs baseline, lower better): low `post-edit-hook` -24.4%, `rules` -1.5%, baseline 0%, then worse up to `proof` +487.3% (1/2 ok); low-mid `rules` -29.4%, `agents` -24.6%, `occam` -14.5%, `static-checks` -5.6%, baseline 0%, `instructions` +72.4%, `full` +84.9%, `validation` +148.2%, `rigor` +150.6%; mid (expr-eval+interval) `agents` -31.7%, `occam` -29.2%, `static-checks` -19.3%, baseline 0%, `proof` +268.7% (0/2 ok); bias (wason+blanket) `full` -19.0%, `instructions` -8.7%, baseline 0%, `proof` +151.7%; all 7 tasks `post-edit-hook` -0.9%, baseline 0%, `rules` +8.8%, `occam` +11.8%, `static-checks` +12.1%, `proof` +277.8% (4/7 ok).
- [x] Free-model evaluation resumed after opencode daily quota reset (user decision 2026-12-31): `opencode/deepseek-v4.1-flash-free` completed Wason 13/13 profiles (all ok 100.0%) and Blanket baseline+instructions+skills+agents+rules+full (6 ok 100.0%); Blanket `validation` returned `agent-error` score 100% (free quota hit again). Per user decision to proceed with Alibaba/local models, missing Blanket profiles were run on `alibaba-token-plan/deepseek-v4.1-flash-1214` into `.harness-bench/results-opencode-free-bias`: `validation` 298,298 tok/158.0s ok; `karpathy-bias` 186,081/115.6s ok; `post-edit-hook` 266,519/119.7s ok; `occam` 138,875/111.2s ok; `proof` 461,871/168.7s budget-exceeded (36>35); `static-checks` 163,671/101.0s ok; `rigor` 167,145/98.0s ok. Folder now covers 13/13 profiles for both bias tasks (Wason all free; Blanket 6 free + 7 Alibaba); all score 100.0%. Complete all-Alibaba 13-profile bias matrix remains in `.harness-bench/results-alibaba-bias`.
- [x] Reviewed and condensed `README.md` into an abstract-style 104-line overview: title/badge, abstract, conclusions chart below title/description, key findings with tier table and provisional model-level caveat, quick start, compact design/profiles/tasks, metrics/reproducibility, limitations, development. Removed outdated 2026-12-29 key-findings tables, initial pilot, review-guide sections, progress/env/anatomy minutiae; verified `validate` (13 profiles, 11 tasks), tests 79/79, `git diff --check`. Document general-pack findings and limits in the README. Created readable conclusions chart (`assets/conclusions.png`, 2560x1700 PNG, large legible text) from the 7-task grid and placed it at the very top of `README.md`, just before the title/short description. Analysis of 7-task Alibaba flash-1214 grid (84 profile-task cells): worse than baseline on 58/84 tokens (69%), 58/84 time (69%), 56/84 combined (67%); both worse 51/84 vs both cheaper 19/84. Combined worse median +94.4% vs better median -14.5% (6.5x); 28/84 cells >+100% combined (max +602.5%), best cell -60.2%; 24/84 >+100% tokens (max +865.5%) and 24/84 >+100% time (max +544.5%). Tier medians (combined): low +134.1% (19/24 worse), low-mid +35.8% (8/12), mid -1.2% (11/24 worse), bias +31.9% (18/24). Tier profile-ranking Spearman: low-mid vs mid 0.73, low vs bias 0.38, mid vs bias 0.16. Draft conclusions: harness expected value is negative on saturated tasks, losses can exceed 100% while gains are capped near -100% and observed max gain -60.2%; correct harness depends on task tier; model-reasoning-level dependency remains provisional (only single-model full grid; sparse older cross-model A/B).
- [x] Create discriminating tasks (baseline<100%, harness=100% on flash-1214). Mechanism: README leaves conventions open with convention-agnostic examples; verifier enforces non-default conventions stated in the harness. Built `greenfield-money-allocate` (round-half-to-even + largest-remainder tie lower index + ASSUMPTIONS.md; fixture 0/8, ref 8/8) and `brownfield-cart-repair` (messy codebase + vague ISSUES.md; half-to-even, discounted tax/shipping base, cap, validation, immutability, REPAIRS.md; buggy fixture 2/8, ref 8/8). Counts 13 tasks (greenfield 8, brownfield 3); validate OK, tests 79/79. Profile set per user = better-than-full OVERALL (baseline, instructions, skills, agents, rules, occam, static-checks, post-edit-hook), out `.harness-bench/results-disc-tasks`. RESULT money: baseline 62.5% -> instructions/skills/agents 100% (agents cheapest -81.2% tok); rules/occam/static-checks/post-edit-hook 62.5%. RESULT cart: baseline 80% -> instructions/skills/agents 100% (instructions -36.8% tok AND +20pts; agents -59.8% tok); rules/occam/static-checks 80%, post-edit-hook 80% budget-exceeded. Convention-carrying profiles reach 100%; general packs match baseline (no task conventions).
