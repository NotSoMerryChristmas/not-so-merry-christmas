---
name: phaser-development
description: Work on Phaser maze rendering, tilemaps, sprites, movement presentation, and scenes while preserving server authority.
---

# Phaser Development

Use for game-world presentation. Read root docs/ARCHITECTURE.md,
docs/CONTRACTS.md, and relevant GDD visibility requirements.

- Render only authorized projections; do not load a hidden full map into a Thief scene.
- Distinguish grid positions from presentation. Follow docs/VISUAL_DESIGN.md for the approved top-down target; the existing angled development fixture is not the release target. Do not copy reference-image map layouts.
- Movement input requests server actions. Animation never commits canonical positions, cooldowns, penalties, or victory.
- Remove visible tiles when they leave the Thief's local area; do not retain an exploration history in the view.
- Define the React/Phaser integration boundary before coding it. Clean up scenes, listeners, and resources to avoid duplicate input subscriptions.
- Keep rendering focused; do not rebuild authoritative mechanics in scenes or introduce extra Watcher abilities.
- When implemented, check projection rendering, update/removal, and scene lifecycle using available checks. Do not create scenes during planning-only work.
