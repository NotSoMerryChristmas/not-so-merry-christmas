---
name: game-mechanics
description: Plan or review movement, visibility, traps, abilities, cooldowns, lockdown, and victory against the GDD; implement only when authorized.
---

# Game Mechanics

Use for gameplay rules and their tests. Read root docs/GDD.md, docs/MVP.md,
docs/ARCHITECTURE.md, and docs/CONTRACTS.md.

- Map changed rules to confirmed requirements, provisional values, or TBDs. Do not guess blocking gameplay decisions.
- Keep canonical rules/validation server-side; React and Phaser present results. Use game-contract for cross-component changes before dependent code.
- Check cardinal one-tile movement, cooldown enforcement, removal of local visibility, and absence of unauthorized map/trap/location information where affected.
- For traps/doors enforce occupied-Thief-tile and route-blocking restrictions. Resolve unavoidable-repeat-penalty prevention before implementing that path.
- Preserve 10-second heist-wide lockdown, continuing timer, unaffected Saboteur, and immediate gift victory with no extraction. Match and movement timing values remain provisional.
- Keep Watcher/guards out of four-player mode; no cameras or extra Watcher abilities.
- Once implemented, test normal, boundary, and failure cases, including bypass attempts. Report unresolved timing/overlap cases rather than inventing outcomes.
