---
name: security-review
description: Review security-sensitive multiplayer changes for trust-boundary failures, hidden information exposure, forged actions, and secrets.
---

# Security Review

Use before reviewing security-sensitive changes and multiplayer boundaries.
Read root docs/ARCHITECTURE.md, docs/CONTRACTS.md, and affected GDD rules.
Trace actual paths rather than assuming configuration or UI proves enforcement.

## Project checklist

- Are runtime payload, session identity, membership, role, phase, and canonical action checks server-enforced?
- Can forged movement/targets, cooldown claims, duplicate events, or lockdown actions mutate state incorrectly?
- Do snapshots, deltas, broadcasts, acknowledgments, errors, and reconnect responses reveal only authorized information?
- Can Thief outputs expose maps/traps/coordinates, or Navigator outputs provide automatic Thief tracking?
- Are session restoration and event-abuse behavior explicitly defined and enforced, rather than assumed from room codes or connectivity?
- Can rejection affect another room/player, leak state, or return misleading success?
- Are credentials absent from source, examples, logs, and browser bundles?

Exercise concrete unauthorized cases and valid controls when code exists. Report
confirmed findings with severity, file/line, impact, reproduction/check evidence,
and focused fixes. Distinguish hypotheses and untested paths. Self-review is not
independent developer review. Do not resolve gameplay TBDs or add infrastructure
outside scope.
