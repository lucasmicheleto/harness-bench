---
name: Validation Playbook
description: Validation workflow against the specification with evidence, falsification (Wason) and trade-off recording (short blanket)
---

# Validation Playbook

## When to use
Before declaring any task complete and whenever validation or review is requested.

## Workflow
1. Read the specification (README.md, ISSUES.md, FEATURE.md or prompt) and list the verifiable requirements.
2. Inspect what changed: `git status` and `git diff` in the workspace.
3. Run the permitted test suite: `npm test` or `node --test` (and equivalent task commands).
4. For each conditional rule "if P then Q", test the cases that can falsify it: P true with Q false and Q false with P true (Wason). Include edges: empty, null, wrong types, boundaries, special characters.
5. For each design decision, state the trade-off (what worsens) - short blanket.
6. Invoke the `validator` subagent for an independent review and read the report.
7. If there is a failure, fix it and repeat the validation.
8. Respond with `PASS` or `FAIL` and a table `check | input/command | expected | obtained`.

## Rules
- Do not edit README.md, ISSUES.md or FEATURE.md.
- Do not declare success without having run the verification.
- Be brief: no file dumps or long logs.
