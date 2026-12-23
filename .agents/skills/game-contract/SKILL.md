---
name: game-contract
description: Define or review shared TypeScript types, multiplayer events, room and match state, and cross-component contracts.
---

# Game Contract

Use for changes to shared types or producer/consumer agreements. Read root
AGENTS.md, docs/CONTRACTS.md, docs/ARCHITECTURE.md, and relevant GDD rules.

1. Identify producers, consumers, authoritative ownership, and role-visible information.
2. Separate established requirements from blocking TBDs. Resolve blockers before final names/payloads or dependent code.
3. Define runtime validation, preconditions, success effects, safe failures, ordering, and reconnect implications as relevant. Types alone do not validate input.
4. Check every affected consumer for compatibility; document coordinated migration needs without inventing a versioning policy.
5. Obtain affected component owners' review before dependent implementation begins. Confirm reviewers while responsibilities remain provisional.
6. Verify valid and rejected interactions, including information boundaries, once code exists. Report unimplemented contracts and unavailable checks.

Keep canonical state separate from wire projections and authoritative rules on
the server. Do not authorize scaffolding or expand gameplay through this skill.
