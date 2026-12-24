# Visual Design Direction

Status: approved visual direction. The main menu concept below is the primary
reference for future frontend and Phaser visual development. It establishes
atmosphere, composition, palette and interface direction, rather than a mandatory
pixel-perfect implementation. Other screen references, exact fonts and final
sprite assets remain pending.

## Approved main menu reference

![Approved main menu concept](design/main-menu-reference.png)

The approved PNG is preserved unchanged in `docs/design/main-menu-reference.png`.
Keep its central title/action hierarchy, dark factory backdrop, restrained warm
lighting, industrial framing and conveyor/gift motif when adapting to different
screen sizes. The menu illustration is a composition reference, not a gameplay
map or a replacement for the existing isometric rendering perspective. Decorative
sector/security labels in the concept do not establish new systems or features.

## Identity and source of truth

- Build an immersive indie game interface rather than a conventional web app.
- Set the atmosphere inside Santa's gift factory at midnight: dark, mischievous
  Christmas with cohesive 16-bit-inspired pixel art.
- Use machinery, conveyor belts, pipes, gift boxes, warm overhead lighting and
  restrained red security lights to reinforce the heist setting.
- Use original Grinch-inspired Christmas-hating gang characters, not elves or
  copied protected character designs.
- Maintain one visual language across the main menu, lobby, role screens and
  gameplay, using retro pixel typography and sharp-edged buttons.
- [Krillion](https://krillion.io/) is an interface inspiration reference only.
  Do not copy its assets, branding, logo or interface wholesale.

[GDD](GDD.md) remains the gameplay authority; [MVP](MVP.md) and
[Roadmap](ROADMAP.md) determine release scope. [Architecture](ARCHITECTURE.md)
and [Contracts](CONTRACTS.md) govern server authority, role information and the
React/Phaser boundary. This guide specifies presentation, not new mechanics,
protocol fields, map topology or difficulty.

## Approved palette

| Purpose            | Color     |
| ------------------ | --------- |
| Primary background | `#101D24` |
| Factory surfaces   | `#283B38` |
| Primary action     | `#843335` |
| Gold accents       | `#D8B36D` |
| Primary text       | `#F1DFB9` |
| Alarm accents      | `#CE5650` |

Use dark surfaces for depth, gold sparingly for emphasis, and alarm red for
restrained accents. Preserve legibility against the factory background. Verify
contrast in actual text, focus, disabled and control states; palette approval is
not a claim that every combination meets accessibility requirements. Do not use
color alone to distinguish actionable or gameplay states.

## Main menu composition and flow

Present a full-screen factory interior with the supplied reference's clear central
hierarchy. Keep the title and actions readable over environmental detail:

1. Large **NOT SO MERRY CHRISTMAS** title.
2. Tagline: **STEAL THE GIFT. RUIN CHRISTMAS.**
3. Primary action: **HOST A HEIST**.
4. Secondary action: **JOIN A HEIST**.
5. **HOW TO PLAY** option.

Player-name and room-code inputs appear only after selecting the corresponding
action. Host flow needs a player name; join flow needs a player name and room code,
under the existing validation contract. The initial menu should not be an exposed
form or dashboard. Avoid excessive rounded cards, generic dashboard layouts and
conventional web-form styling. Use semantic, accessible inputs and buttons even
when their presentation is highly stylized.

Retain the composition's hierarchy on narrow screens without clipping controls or
making text unreadably small. Preserve existing loading/error behavior, keyboard
operation and focus visibility as the visual implementation evolves. This guide
does not authorize new lobby features or changes to networking flows.

## Gameplay environment and information boundaries

Preserve the existing isometric presentation and grid coordinate system. Dress the
maze as industrial gift-factory corridors with consistent pixel-art walls, floors,
characters, doors, machinery and gift assets. Do not change traversability, map
topology or difficulty to accommodate scenery. Keep gameplay silhouettes and the
distinctions between floors, walls, doors and interactable elements clear;
readability takes priority over decoration.

Render only role-authorized projections. In particular:

- Thief visibility remains the immediate local 3x3 with no remembered map, global
  coordinates, trap hints or decorative previews of unseen corridors.
- Navigator receives no automatic Thief tracking or trap-dependent visual cues.
- Operator receives only the reviewed directional trap information and controls.
- Saboteur presentation uses its own authorized projection, not a shared hidden
  world also loaded into other clients.
- A locked heist view replaces the active view and removes world, timer and
  cooldown information. Clear Phaser via the existing null-view adapter behavior;
  recovery uses fresh authorized state. Disconnect, closure and terminal states
  clear stale visuals, cached tiles, input and animations.

Reflections, shadows, particles, alarm lights, animation timing, minimap-like
decorations and off-screen assets must not disclose hidden traps, guards or player
locations. Do not put hidden information in client state or assets and rely on
visual masking. Five-player-specific visuals wait for the relevant reviewed
contracts and authorized feature task; this guide introduces no guard or Watcher
mechanics into four-player mode.

## Animation, atmosphere and accessibility

Where practical, animate conveyor belts, moving gifts, machinery and security
lights in the menu. Subtle CRT scanlines and atmospheric effects may support the
setting, but must not obscure typography, focus, controls or gameplay elements.
Gameplay animation presents server state and never commits authoritative movement,
cooldowns, penalties or outcomes.

Respect reduced-motion preferences: provide a calm/static presentation for
nonessential machinery, transitions, CRT flicker and ambient motion. Avoid
excessive flashing, strobing, distracting shake and rapid alarm pulses. Provide
readable text, visible keyboard focus, accessible control names and adequate touch
targets. Verify actual contrast and navigation at desktop and narrow viewports.
Exact fonts are TBD; do not label a specific font or font asset as approved.

## Asset rights and provenance

Use original or appropriately licensed assets only, recording the source/author,
license and required attribution when assets are introduced. Do not copy Krillion
assets/branding or protected Grinch character designs. Pixel typography also needs
an appropriate font license. No paid asset or service is authorized.

The embedded PNG is the approved concept reference, not a final sprite sheet or
a blanket license for any depicted third-party material. Its authorship/license
metadata remains TBD; confirm rights before extracting or shipping it as a runtime
asset. Preserve this reference rather than redesigning or replacing it within
unrelated implementation tasks.

## Responsibilities and issue coordination

| Owner                     | Responsibility                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Sena (`SenaBoncuk`)       | Frontend menu/lobby styling, role-specific interfaces, typography, buttons, transitions, UI effects and the factory-themed menu background |
| Alp (`ibrahimalp126-alt`) | Isometric Phaser factory environment, character/environment sprites, gameplay animations/effects and visual consistency                    |
| Emir (`EmirKck434`)       | Shared direction, integration review, consistency with gameplay contracts/information boundaries and coordination of shared decisions      |

Apply this direction within existing authorized issue scopes. [#25](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/25)
owns game visuals/animations and [#26](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/26)
owns role-screen polish. [#24](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/24)
uses this direction when its five-player contracts/dependencies are ready.
The ongoing [#13](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/13)
live integration task keeps its current scope, acceptance criteria and dependencies;
this guide does not require it to stop or absorb final visual development.

Other screen references, exact fonts, final character/environment sprites, effect
parameters and concept licensing metadata remain pending. Resolve these in the
relevant visual task with Emir coordinating cross-component decisions; do not
invent approved assets or silently change established gameplay decisions.
