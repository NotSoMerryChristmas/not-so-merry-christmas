---
name: multiplayer-security
description: Secure Socket.IO handlers, player actions, room membership, and role-specific state distribution at the multiplayer trust boundary.
---

# Multiplayer Security

Use for network handlers and state delivery. Read root docs/ARCHITECTURE.md,
docs/CONTRACTS.md, and relevant GDD information boundaries. Use game-contract
when changing cross-component agreements.

- Trace input through runtime validation, session identity, room membership, role, phase, and canonical action checks. Identity/session design is TBD until approved.
- Reject forged positions, roles, room references, cooldown claims, and results; validate movement/abilities against server state.
- Enforce cooldowns and lockdown server-side. Disabled client controls are insufficient.
- Assess malformed/oversized payloads, rapid repeated events, stale/replayed actions, and cross-room requests. Define limits/order/duplicate policy in reviewed contracts; do not invent numeric limits.
- Build explicit projections for all outputs, including errors, acknowledgments, reconnect snapshots, and broadcasts. Never send canonical state for client filtering.
- Test unauthorized requests and valid controls: rejection must not mutate other rooms, bypass restrictions, leak state, or merely reject everything.
- Report blocking session/reconnect/abuse TBDs. Do not add authentication services or dependencies outside scope.
