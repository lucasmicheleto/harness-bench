# Harness Engineering: practical guide to building better AI systems

> Manual in Portuguese based on the video **Harness Engineering Full Course: Build Better AI Systems**, by Soheib Kiani. Adapted synthesis for implementation, not a literal transcript.
>
> Video: https://www.youtube.com/watch?v=jrsFtdbfPbc

## 1. What harness engineering is [00:00–02:38]

**Agent = model + harness.** The *harness* is everything around the model: instructions, tools, context management, validations, permissions, isolation, and completion criteria.

In coding agents, distinguish:
- **Internal harness:** provided by the product (for example, Claude Code, Codex, or Cursor).
- **External harness:** maintained by the team inside the repository: rules, scripts, tests, hooks, and controls.

**Operational rule:** if you had to fix the same agent error twice, turn the fix into a persistent mechanism in the repository. Fixing it only in chat does not improve the next session.

The video uses a Python billing service as an example: it sums items, applies a discount, calculates taxes, and receives payments. The experiment injects 20 types of errors to measure how many are detected by the controls, not to measure a model's intelligence.

## 2. The control ladder: Tell, Show, Check, Block [02:38–04:09]

| Level | What to do | Example | When to use |
|---|---|---|---|
| **Tell** | write a short rule | "do not edit generated files" | low-risk preferences and conventions |
| **Show** | point to the correct procedure | "change the schema and run the generator" | when the agent needs to know the alternative |
| **Check** | run a test or inspection | reject delivery with a diff in a generated folder | verifiable and costly errors |
| **Block** | prevent the action before it runs | deny access to a secret or force push | irreversible or sensitive operations |

**Do not always apply the strictest level.** Use the least restrictive control that is reliable for that risk. Combine explanatory instructions with deterministic tests when possible.

### Example: generated file

1. Instruction: "Never edit `generated/` manually".
2. Procedure: "Edit `schema/` and run `make schema`".
3. Verification: CI fails if `generated/` is improperly changed.
4. Block: the editing tool is not granted write permission on the folder, except for the authorized generation process.

## 3. Repository instructions [04:09–06:58]

Use `AGENTS.md` or the equivalent file recognized by the agent, such as `CLAUDE.md` in Claude Code. **Do not turn the file into an encyclopedia of the repository.** Prioritize decisions that cannot easily be inferred from the code.

### Example `AGENTS.md`

```md
# Essential rules
- Monetary values are stored as integer cents, never float.
- Do not edit `generated/`; change the schema and run `make schema`.
- The issue day counts as day zero for due date.
- API does not import the persistence layer directly.
- Run tests with `pytest -q -x` before finishing.

## Documentation on demand
- Billing rules: `docs/billing.md`
- Architecture: `docs/architecture.md`
- Migrations: `docs/migrations.md`
```

### Best practices

- Keep the entry short and specific.
- Document the **why** of non-obvious rules.
- Link to detailed documentation: **progressive disclosure**.
- Move specific rules to per-directory instructions or *skills* loaded on demand.
- For each sentence, ask: **could a script verify this?** If so, create the verification as well.
- Remove obvious descriptions ("this project uses Python", "tests are in `tests/`").

The video reports research in which generic instruction files increased costs without consistent gain. The results are contextual, not a prohibition on using those files.

## 4. Context engineering [06:58–08:55]

Context is the information sent to the model on each turn. It already includes vendor instructions, tool descriptions, project rules, the user request, and command outputs.

**Context is not permanent storage; it is a workbench.**

### Reduce noise at the source

- Prefer `pytest -q -x` over dumping thousands of test lines.
- Return a summary, first error, and path to the complete log.
- Load documentation only when the task requires it.
- Use helper agents for extensive reading, returning a short summary; avoid multiple writers with divergent views of the code.

### When context grows too large

**Compaction:** summarizes history in the current session. Simple, but can lose old requirements.

**New session with handoff:** starts clean context and reads a persistent note with objective, state, evidence, and next steps. Useful when the model behaves badly near the context limit.

**Isolation in a helper:** delegates reading and research, preserving only the relevant answer in the main context.

Do not assume a strategy is universal: reassess as the model changes.

## 5. Lean tools [08:55–10:20]

Each tool adds a description, choice options, and results to context. Expose only what is necessary.

1. Prefer simple, versioned scripts for repeatable local operations.
2. Use external connectors when there is authentication or resources outside the repository.
3. Keep responses compact, without IDs and irrelevant metadata.
4. If the agent always runs three commands in the same order, wrap them in a script.
5. Remove tools that are not used.

Example `Makefile`:

```makefile
.PHONY: test schema check

test:
	pytest -q -x

schema:
	python scripts/generate_schema.py

check:
	python -m compileall -q src
	pytest -q -x
```

> Adjust paths and commands to your project's real structure.

## 6. Hooks and automatic checks [10:20–16:06]

A *hook* is a script run at a moment defined by the tool, regardless of the model's will. Configuration and exit codes vary by product.

### Fast hook after each edit

Check only cheap conditions, such as:
- Python file still compiles;
- possible exposed secret;
- silent exception handling;
- improper `print` with risk of sensitive data;
- monetary operations using `float`;
- duplicated or forbidden patterns.

**Start with existing linters and type checkers.** Add custom rules only for specific conventions.

Bad message: `E12: forbidden division`.

Good message: `Division in money.py may produce a float. Use money.percent() for values in cents.`

### Simple post-edit check example

```python
# scripts/check_changed_python.py
import ast
import pathlib
import sys

path = pathlib.Path(sys.argv[1])
if path.suffix != '.py':
    sys.exit(0)
try:
    ast.parse(path.read_text(encoding='utf-8'))
except (SyntaxError, UnicodeError, OSError) as exc:
    print(f'{path}: invalid or unreadable Python: {exc}')
    sys.exit(1)
print('Valid syntax')
```

This example **only validates syntax**. It is not a secret detector, authorization, or security. Integrate it with your agent's hook mechanism according to the tool's documentation.

### Completion gate

Before allowing "I'm done":

1. Run automated tests.
2. Run linters and architecture checks.
3. Inspect diff and forbidden files.
4. If there is a failure, return specific evidence and allow correction.
5. Limit attempts; if the problem persists, end with status **blocked**, without declaring success.

**Fast checks** after edits; **slow checks** at the end. The video reports that, in its synthetic battery, common tests detected 3 of 20 errors, and the post-edit hook raised detection to 8.

### Detect unproductive loops

Count edits per file. After a configurable limit (the video example uses six), ask the agent to summarize hypotheses, errors, and an alternative approach. This limit is heuristic, not a universal rule.

## 7. Blocks before action and real security [16:06–18:55]

For irreversible actions, verifying afterward is too late.

- **Deny:** access to secrets, unauthorized `git push --force`, and out-of-scope changes.
- **Ask for approval:** publishing, external operations, and sensitive changes.
- **Allow:** necessary reads and tests, according to policy.

Conceptual policy example:

```yaml
denied:
  - read_secret_files
  - force_push
  - edit_generated_manually
require_approval:
  - publish_to_production
  - change_real_data
allowed:
  - run_tests
  - read_authorized_code
```

**Note:** this YAML is illustrative, not a valid configuration file for all agents.

### Do not confuse command filters with security boundaries

Blocking a textual command can be bypassed by a script that produces the same effect. Therefore:

1. Block paths and resources through real operating-system permissions.
2. Run code in a sandbox with the minimum necessary access.
3. Deny credential reads explicitly; restricting writes does not imply restricting reads.
4. Also verify the **final result**: for example, a diff in `generated/`, regardless of which command produced it.
5. Consult the specific sandbox limitations of your agent and operating system.

In the narrated experiment, blocks raised coverage to 13/20 and final diff inspection to 14/20.

## 8. Architecture as code [18:55–20:45]

An architecture that is drawn but not verified is easy to violate. Turn rules into dependency tests.

Layer example:

- `api` may depend on `service`.
- `service` may depend on `store`.
- `store` does not depend on `service` or `api`.
- `api` does not import `store` directly.

### Illustrative import test

```python
# tests/test_architecture.py
import ast
from pathlib import Path


def test_api_does_not_import_store():
    for path in Path('src/api').rglob('*.py'):
        tree = ast.parse(path.read_text(encoding='utf-8'))
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                modules = [alias.name for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                modules = [node.module or '']
            else:
                continue
            assert not any(m == 'src.store' or m.startswith('src.store.') for m in modules), (
                f'{path}: API must not import store; use the service layer'
            )
```

> This test demonstrates the idea and covers absolute `src.store` imports; extend it for relative imports, aliases, and the project's real structure. Dependency analysis tools may be more robust.

The video states that this type of test raised synthetic coverage from 14 to 16/20.

**Principle:** agents copy the patterns they find. Also fix bad examples in the repository, not just the latest occurrence.

## 9. Work that spans sessions [20:45–22:40]

For long projects, keep two simple artifacts:

### `features.json`

```json
[
  {"id": "F001", "description": "Calculate subtotal in cents", "status": "failing"},
  {"id": "F002", "description": "Apply discount before tax", "status": "failing"},
  {"id": "F003", "description": "Reject payment above the amount due", "status": "failing"}
]
```

Define objective acceptance criteria. The agent only changes `failing` to `passing` after evidence; it must not delete requirements to look like progress.

### `PROGRESS.md`

```md
# Progress
Objective: finish billing service
Last change: F001 implemented and tested
Evidence: pytest -q -x; commit abc123
Blockers: none
Next task: F002
```

### Ritual for each session

1. Read `PROGRESS.md` and the feature list.
2. Check recent commits.
3. Start the project and verify the basic flow.
4. Choose **one** pending feature.
5. Implement and test as a user.
6. Commit and update progress.

Add separate agents for planning, building, and testing only when the task justifies the additional cost and coordination. The video points out that agent teams can cost much more than an individual run.

## 10. Evaluate the harness with evidence [22:40–25:16]

**Do not conclude that a rule worked because a single run succeeded.** Results vary between attempts.

### Evaluation protocol

1. Collect **20 to 30 real tasks**, representative, ideally old PRs with a known outcome.
2. Establish objective success, cost, and duration criteria.
3. Run each task several times with the current harness.
4. Repeat with **one isolated change** (A/B test or ablation).
5. Compare success, regressions, cost, time, and error types.
6. Record results and uncertainty before adopting the change.

Improvements can overlap: adding individual gains does not predict the combined gain.

### Tests without a model

Inject known errors into isolated copies of the repository and see which checks detect each one. This measures **control coverage**, not the agent's success rate.

In the video experiment:

| Stage | Synthetic errors detected (of 20) |
|---|---:|
| Common tests | 3 |
| + Post-edit hook | 8 |
| + Prior blocks | 13 |
| + Final diff inspection | 14 |
| + Architecture test | 16 |
| + New business tests, after learning the failures | 19 |

**Important:** the presenter himself notes that adding tests after seeing the answers makes the final comparison unsuitable as an independent evaluation. Its usefulness is showing how the harness evolves after errors.

The last case, semantic duplication of a helper with a different name, requires human review or a second model with clean context.

## 11. Maintain and simplify [25:16–26:36]

Every harness component is a hypothesis about an agent limitation. Models evolve, and some hypotheses stop holding.

For each rule, record:

```yaml
id: limit_repeated_edits
reason: agent kept looping while editing the same file
introduced_at: 2026-12-28
verification: compare tasks with and without the limit
owner: engineering_team
```

When changing the model:

- Disable non-critical controls **one at a time**, in an evaluation environment.
- Re-run representative tasks.
- Remove rules without measurable benefit.
- Be conservative with security barriers, even when rarely triggered.

## 12. Afternoon rollout plan [26:08–26:36]

### Step 1: final gate
- [ ] Prevent declaring success with failing tests.
- [ ] Report failures and allow an honest exit after the attempt limit.

### Step 2: block the irreversible
- [ ] Protect secrets.
- [ ] Deny force push and sensitive changes without authorization.
- [ ] Verify real permissions and sandbox, not just textual patterns.

### Step 3: essential instructions
- [ ] Create `AGENTS.md`/equivalent with about ten truly non-obvious lines.
- [ ] Point to documentation and test commands.

### Step 4: learn from errors
- [ ] When an error repeats, choose Tell, Show, Check, or Block.
- [ ] Prioritize fast, deterministic checks.
- [ ] Add a regression test for a forgotten business rule.
- [ ] Measure cost and benefit before accumulating more controls.

## 13. Final production checklist

- [ ] Short, correct, versioned instructions.
- [ ] Detailed documentation loaded on demand.
- [ ] Minimal tools and compact responses.
- [ ] Fast hooks after edits.
- [ ] Mandatory tests and diff before completion.
- [ ] Pre-action protections for dangerous operations.
- [ ] Adequate sandbox and system permissions.
- [ ] Automated architecture rules.
- [ ] State and requirements persisted between sessions.
- [ ] Loop limits and honest blocker reports.
- [ ] Repeated evaluation on real tasks and regression tests.
- [ ] Periodic review to remove obsolete rules.

## 14. Source and notes

**Source:** [Harness Engineering Full Course: Build Better AI Systems](https://www.youtube.com/watch?v=jrsFtdbfPbc), Soheib Kiani.

The video mentions reports and studies from teams such as OpenAI, Anthropic, and LangChain, as well as experiences with tools such as Claude Code, Codex, and Cursor. The metrics presented are reports from the video and depend on the scenarios studied. Code and configuration examples in this guide are didactic adaptations, not exact copies or guarantees of compatibility with all versions of these tools.

**Philosophy summary:** the second time you fix an error should be the last time you need to explain the same thing in chat. Turn the lesson into a versioned instruction, example, test, or block in the repository.
