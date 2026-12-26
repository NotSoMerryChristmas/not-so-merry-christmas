# Issue 42 PNG integration

Source: user-supplied approved Downloads/nsmc-issue42-assets.zip. The supplied
README.md and manifest.json retain the pack's provenance and limitations; no
external license or originality guarantee is asserted by this integration.
All 19 PNGs were checked against manifest SHA-256, dimensions and RGB/RGBA mode.
PNG bytes are unchanged. Asset validation is repeated by factory/art.test.ts.

Logical tiles remain 32x32. World drawing uses a 2x backing transform and integer
CSS sizing: 64 source pixels remain 64 backing/display pixels. The Thief viewport
is 96x96 logical / 192x192 backing pixels. Larger maps scroll within the mount
instead of fractional scaling. Nearest-neighbor sampling is used throughout.
Navigator annotations use the same transform; pointer picking remains logical.

The 192x128 Thief sheet has 64x64 frames: columns idle, step A, step B and rows
right, left. Step A is shown for 0–119ms, step B for 120–239ms, then idle from 240ms.
Reduced motion always uses idle.
Saboteur-facing follows authorized horizontal position changes. Thief-facing uses
only horizontal movement requests originating inside this adapter; it is cosmetic
input intent, not confirmation of a successful server move. Vertical input retains
facing. Direction for keyboard/other input outside this adapter cannot be recovered
from the coordinate-free Thief projection; it stays at the last available facing.
No direction is inferred from hidden state, terrain changes or global coordinates.

Floor-metal-1 remains unchanged. #73 now uses the supplied six wall autotiles
for authorized full maps; Thief retains wall-panel to avoid exposing hidden
adjacency. Horizontal autotile pixels equal wall-panel. Seven static overlays
use server projections; see [wall integration](../issue73/walls/INTEGRATION.md).
Each overlay fills one logical tile. The bottom boundary stays plain.
Floor-metal-2, pipes, the old vent wall and trees remain unused.

Gates use open/locked textures for Saboteur and neutral for Navigator. The supplied
neutral and open PNGs have identical checksums; this is preserved. Thief still sees
blocked/walkable terrain with optional visible wall motifs. Trap/occupied overlays are Saboteur-only. Gift art
is static and is drawn only in authorized full-map views. All artwork stays within
its tile, without extra light, sparkle or exploration effects.

Images load per adapter instance. Until every required texture is ready, the canvas
stays cleared/hidden. Completion renders only the current view; null/disposed views
cannot be restored. Teardown detaches image callbacks and releases references.
Load errors/dimension mismatches leave the canvas hidden and log a generic error;
there is no rejected-art fallback or automatic retry.

The dev preview no longer renders the old procedural crew portrait strip. Existing
role selectors and navigation tools remain. Browser visual approval is still needed;
production main-menu integration is outside this asset-only task.
