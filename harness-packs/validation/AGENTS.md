# Validation mode

- Before declaring the task complete, validate the solution against the specification (README.md, FEATURE.md, ISSUES.md or prompt) using the `validator` subagent.
- Never declare success without evidence: cite the commands/tests executed and the result obtained.
- Do not change specification files (`README.md`, `ISSUES.md`, `FEATURE.md`).
- If the validator reports failures, fix them and validate again (self-correction) before finishing.
- Confirmation bias (Wason): for each rule "if P then Q", actively look for the case that breaks the rule (P true with Q false), not just examples that confirm it.
- Short blanket: every technical decision has a trade-off; state what worsens (complexity, memory, readability, performance) when proposing or defending a choice.
- Do not use the network (webfetch/websearch) or install external dependencies.
- Environment: Windows with PowerShell shell; prefer read/write/glob; in the shell use PowerShell commands (e.g. Get-ChildItem, Get-Content) and avoid ls/find/head/cat. Use paths relative to the current workspace; do not use absolute /workspace.
