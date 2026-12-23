---
name: frontend-development
description: Build or review React lobby and role interfaces, responsive layouts, accessibility, and rendering efficiency using authorized projections.
---

# Frontend Development

Use for React/UI work. Read root docs/ARCHITECTURE.md, docs/CONTRACTS.md,
and affected GDD role and lockdown rules.

- Identify authorized screen data and contract dependencies; do not invent start, join, reconnect, or payload behavior.
- Keep UI, transport integration, and Phaser lifecycle boundaries clear without speculative state libraries or frameworks.
- Hidden DOM elements are not security boundaries. Consume only role-authorized data.
- Present pending/rejected actions under reviewed contracts, not optimistic authoritative outcomes. Lockdown UI does not replace server enforcement.
- Use semantic controls, accessible names, keyboard support, visible focus, and readable error/status feedback; check affected responsive layouts.
- Avoid duplicate subscriptions and unnecessarily broad state updates. Investigate re-rendering with evidence before adding memoization or abstraction.
- Once implemented, check relevant loading/error/disabled states and valid flows. Preserve GDD constraints and disclose unavailable browser/test verification.
