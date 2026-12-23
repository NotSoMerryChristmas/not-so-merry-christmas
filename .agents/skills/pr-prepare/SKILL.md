---
name: pr-prepare
description: Prepare pull requests by checking issue scope, diff, verification, documentation, contract review, and multiplayer security implications.
---

# Pr Prepare

Use before opening a PR. Read root AGENTS.md and applicable design/architecture/
contract documents. Load security-review for security-sensitive changes.

1. Confirm related issue, acceptance criteria, dependencies, task branch, and main target. Report missing/blocked prerequisites rather than creating issues implicitly.
2. Inspect complete diff for unrelated work, secrets, artifacts, and overwritten contributor changes.
3. Check GDD compliance, contract compatibility, and evidence of affected-owner review before dependent implementation. Check role information boundaries.
4. Run established relevant commands only. Report actual results, failures, skipped checks, and limitations; no project test commands exist before scaffolding.
5. Confirm docs reflect behavior and tests cover meaningful normal/failure paths for new behavior.
6. Draft an English description with related issue, rationale, verification, and limitations. Use Closes #N only if fully resolving the issue.
7. Require another developer's review; recommend squash merging. Do not claim self-review satisfies team review.

Preparation does not authorize opening a PR, posting comments, merging, changing
permissions, or moving board items. Honor the current task's explicit scope.
