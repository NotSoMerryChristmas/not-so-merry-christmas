---
name: refactor-clean
description: Perform focused behavior-preserving refactoring, dead code removal, and duplication cleanup within authorized scope.
---

# Refactor Clean

Use for cleanup rather than new behavior. Read affected contracts, root
docs/ARCHITECTURE.md, and relevant GDD rules.

1. State the intended cleanup and invariants that must remain unchanged.
2. Inspect callers and evidence of usage before declaring code dead, including both event producers and consumers.
3. Keep the smallest coherent diff; avoid unrelated renaming, formatting, dependencies, or architecture changes.
4. Do not deduplicate by moving authoritative server rules to client/shared. Boundaries matter more than superficial similarity.
5. If a contract changes, use game-contract and obtain affected-owner review before dependent work; do not label behavior changes as refactoring.
6. Run relevant established checks and review failure-path/information-boundary preservation. If checks do not exist, report the limitation rather than claiming tested equivalence.
