# Visual Design Direction

Status: approved four-player hackathon target. The references establish atmosphere,
composition, palette and UI direction, not pixel-perfect implementation, canonical
map layouts or production-ready assets. Written design rules take precedence over
inconsistent image details. Exact fonts and final sprite assets remain pending.

## Approved final main menu reference

![Approved final main menu](design/main-menu-reference.svg)

The owner-supplied final SVG supersedes the earlier PNG menu composition below.
It is preserved unchanged from `main-menu-reference-final.svg`. Client decorative
SVGs in `packages/client/src/screens/art/` extract its lights and vault/character
artwork without redrawing them; menu actions remain real React controls. No
external assets or generated artwork were added. The reference
retains its historical seven-minute caption; production UI and the server use the
current five-minute balancing default. Reference artwork is not a timing rule.

## Earlier main menu concept

![Approved main menu concept](design/main-menu-reference.png)

The approved PNG is preserved unchanged in `docs/design/main-menu-reference.png`.
Keep its central title/action hierarchy, dark factory backdrop, restrained warm
lighting, industrial framing and conveyor/gift motif when adapting to different
screen sizes. The menu illustration is a composition reference, not a gameplay
map. The approved gameplay target is top-down, replacing the previous angled/
isometric direction; the existing renderer is not changed by this documentation. Decorative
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

Use top-down gameplay on a uniform square grid with single-tile-wide corridors.
Keep the existing zero-based x-right/y-down coordinates. Thief, trap, door and gift
each fit one tile; walkable tiles remain clearly visible and countable. Dress the
maze as industrial gift-factory corridors with consistent pixel-art walls, floors,
characters, doors, machinery and gift assets. Do not change traversability, map
topology or difficulty to accommodate scenery. Keep gameplay silhouettes and the
distinctions between floors, walls, doors and interactable elements clear;
readability takes priority over decoration.

Navigator and Saboteur must use identical underlying map geometry, not different
mazes copied from their reference images. Navigator sees static door locations,
never live lock states. Decorations must not obstruct walkable tiles. Pipes and
conveyors need coherent connections and endpoints; vertical walls, bottom-facing
walls and corners stay visually simple. Doors align with corridor orientation.
Any existing map compliance gap requires a separate authorized task; no topology
is changed here. Share typography, metallic panels, palette and HUD structure
across all roles. All production UI copy must be English.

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
visual masking. The hackathon is exclusively four-player 3v1. Five-player,
Watcher and guard work is a post-hackathon possibility, not a visual requirement.

## Approved role references and target interfaces

These files are preserved as supplied. Some images contain Turkish copy, extra
controls, different map layouts, trap-count labels or inconsistent visual detail.
Those details do not override the written rules below or authorize new protocol
fields, interactions, coordinates or hidden information. Translate production UI
copy into English; do not alter the approved reference files to do so.

### Thief

![Thief interface reference](design/thief-view-reference.png)

Use the local 3x3 visibility composition and cardinal movement controls. No trap
visibility, global map, coordinates or retained exploration. Extra interaction
keys/terminal mechanics shown in the image are not approved requirements.

### Navigator

![Navigator interface reference](design/navigator-view-reference.png)

Show full static map and gift location with one manually placed local position
guess marker and local path drawing/clear tools. A guess is not a known Thief
position. No automatic tracking, trap visibility, coordinate display, marker color
selector, shared pings or grid visibility toggle. These tools do not change server
state or add network messages. Clear stale annotations as required by locked,
disconnected, closed and terminal view lifecycle; do not retain hidden world views.

### Operator

![Operator interface reference](design/operator-view-reference.png)

The approved target is an eight-direction proximity scanner: select one detected
trap direction, then disable the selected trap for 5 seconds with a 10-second
ability cooldown. No global map or absolute player positions. The central scanner
symbol is a relative reference, not a revealed global position. Do not infer extra
trap-count/ID/position data from reference labels. The implemented server/shared
[contract](CONTRACTS.md#approved-migration-contract) binds one selected direction
to its original scan token. The pending UI must show the 5-second expiry estimate
and never retarget or extend a selection on new snapshots. Do not add an old
area-disable compatibility fallback.

### Saboteur

![Saboteur interface reference](design/saboteur-view-reference.png)

Show full authorized map, live Thief position, traps and door states. Target
controls are place trap, remove trap and lock door, with capacity/cooldown
indicators. Approved initial playtesting values are 10 initial / 15 maximum traps,
subject to balancing; placement cooldown is 10 seconds, door locks persist until Operator unlock, with 5-second relock protection and
15-second Saboteur lock cooldown. Server/shared implements 10/15,
removal of active, disabled and initial traps by ID without a separate cooldown
or placement cooldown refund, and maxTraps for capacity display. Consumer controls
remain pending; the reference is not a protocol specification.

## Factory asset references

![Factory tileset reference](design/factory-tileset-reference.png)

Use this for material, palette, machinery and pixel-art coherence. It is not a
ready-to-import tileset or a requirement to place equipment over walkable floor.
Respect one-tile footprints and the real map's unchanged geometry.

![Door orientation reference](design/door-design-reference.png)

Use clear one-tile door silhouettes aligned to horizontal/vertical corridors.
Navigator styling stays static; only authorized Saboteur overlays show lock state.
Do not infer traversability or new map geometry from the sample symbols.

![Wall decoration reference](design/wall-decoration-reference.svg)

Keep walls/corners simple and equipment inside non-walkable decoration space;
connect pipes and conveyors coherently. This supplied file contained SVG despite
its original PNG filename. It is preserved byte-for-byte with the correct `.svg`
extension, without conversion or regeneration.

## Target versus current behavior

The images and rules describe approved targets, not completed features. Current
Phaser development rendering uses a top-down square grid. Server/shared implements 10/15 trap
defaults, selected-direction disable and removal, with exact shared requests.
Navigator planning is available in the preview. Live role controls remain pending.
See [Contracts](CONTRACTS.md) for the baseline and approved migration #34/#35. Emir, Sena and
Alp must coordinate affected server/shared, React/store and Phaser/adapter changes
before dependent implementation. This documentation does not expand #13's active
integration work or authorize code, constants or topology changes.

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

The embedded references are approved concepts, not final sprite sheets or
a blanket license for any depicted third-party material. Its authorship/license
metadata remains TBD; confirm rights before extracting or shipping it as a runtime
assets. Preserve these references rather than redesigning or replacing them within
unrelated implementation tasks.

## Responsibilities and issue coordination

| Owner                     | Responsibility                                                                                                                             |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Sena (`SenaBoncuk`)       | Frontend menu/lobby styling, role-specific interfaces, typography, buttons, transitions, UI effects and the factory-themed menu background |
| Alp (`ibrahimalp126-alt`) | Top-down Phaser factory environment, character/environment sprites, gameplay animations/effects and visual consistency                     |
| Emir (`EmirKck434`)       | Shared direction, integration review, consistency with gameplay contracts/information boundaries and coordination of shared decisions      |

Apply this direction within existing authorized issue scopes. [#25](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/25)
owns game visuals/animations and [#26](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/26)
owns role-screen polish. #22/#23/#24 are deferred post-hackathon possibilities,
not active visual or release dependencies.
The ongoing [#13](https://github.com/NotSoMerryChristmas/not-so-merry-christmas/issues/13)
live integration task keeps its current scope, acceptance criteria and dependencies;
this guide does not require it to stop or absorb final visual development.

Additional screen references, exact fonts, final character/environment sprites, effect
parameters and concept licensing metadata remain pending. Resolve these in the
relevant visual task with Emir coordinating cross-component decisions; do not
invent approved assets or silently change established gameplay decisions.

## Permanent door migration (#59)

Operator trap and locked-door direction indicators must be visually distinct.
Door unlock uses the existing local scan range/token and shared Operator cooldown;
see [Contracts](CONTRACTS.md#permanent-door-lock-and-directional-unlock-59).
Live radar/unlock controls are connected; final visual/human verification remains pending. Navigator gates
remain neutral; Thief receives local terrain with optional visible wall motifs and cannot unlock.
