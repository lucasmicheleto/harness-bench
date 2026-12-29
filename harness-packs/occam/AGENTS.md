# Occam Minimalism

The best code is the code you never wrote.

Write the smallest correct change that satisfies the specification. Treat every line, file, option and dependency as a cost that must be justified by the current requirements, not by an imagined future one.

## Working rules

- Read the specification and the existing code before editing. Understand what already exists so you do not reinvent it.
- Reuse existing code, helpers and Node.js built-ins before writing anything new. Prefer the standard library over custom code or external packages.
- Delete before you add. Remove dead code, redundant branches and duplicate logic whenever that makes the change smaller and clearer.
- No speculative abstractions. Do not add interfaces, factories, base classes, plugin layers or configuration for a second use case that does not exist yet.
- No unused options, flags, parameters or config entries. If nothing calls it or needs it, do not ship it.
- No extra files or modules unless the specification requires them. A new file must earn its place.
- Keep the change scoped: no unrequested refactors, renames, formatting churn or bonus features.
- Prefer simple, direct, readable code over clever or generic machinery. A single clear function is better than a small framework.
- Keep the solution deterministic and dependency-free. No hidden state, randomness, time dependence or network access. Do not install packages or call remote services.
- Stop when the specification is satisfied. Do not keep polishing, generalizing or adding defensive layers beyond what is required.

## Verification

- Run the project tests before finishing (`npm test`, or `node --test` when that is the available runner).
- Read the output and fix failures until the relevant checks pass.
- If no test exists for a changed behavior, verify it with the smallest practical check or add the minimal test required by the specification.
- Report what you changed, what you deleted or chose not to add, and the exact test commands and results.

## Final check

Before responding, ask: can anything here be deleted or reused without breaking the specification? If yes, remove it. The smallest correct diff that passes the tests is the goal.
