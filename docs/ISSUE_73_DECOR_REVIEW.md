# Wall decorations for #73

Reviewed against main `e03ee7e` and the [#42 / #45 integration notes](../packages/client/src/assets/issue42/INTEGRATION.md).
The original pack README describes the earlier deferral. The
[updated contract](CONTRACTS.md) specifies the #73 exception.

## Visibility decision

Previously a local blocked cell could be a wall, a locked door or the map
edge. Relative offsets change during movement. They cannot identify the
same wall or distinguish these cases. The server now selects motifs from
one private table, independent of players, traps and door state. Only the
two authorized full maps include placements. Thief receives just the motif
on a visible decorated wall. Its presence confirms a wall. Remembering
patterns or comparing views can aid orientation. To limit this effect each
motif repeats in both halves of the maze. The updated density is 36 placements
(previously 18); up to four motifs can share a playable 3x3 view on the authored
map. Visible combinations remain navigation landmarks, not unique transmitted IDs. The renderer keeps no exploration
history. It loads the whole image pack regardless of the visible motif.

## Verification

- Projection tests compare each traversable viewpoint against both static
  maps and check the plain bottom boundary. Movement tests follow a wall
  across three offsets, loss of visibility, a locked door and lockdown.
- The Socket.IO test oracle rejects leaked lists, IDs, unknown motifs,
  decorations on walkable cells and invalid full-map placements.
- Edge screenshots below use the synthetic development fixture. Run
  `pnpm --filter @nsmc/client dev`, open `/maze.html` and select each role.
  In Thief, use **Next snapshot** to move east. The bell shifts left one
  tile and the vent leaves view. The preview does not ship the real layout.

[Navigator](issue73/navigator.png) | [Saboteur](issue73/saboteur.png) |
[Thief before](issue73/thief.png) | [Thief after](issue73/thief-next.png)

## Wall autotiling follow-up

Full-map rendering uses the supplied six wall textures and static wall adjacency;
Navigator and Saboteur geometry is identical. Thief keeps the neutral panel plus
its existing visible decor field: no out-of-view adjacency, orientation or
coordinates are transmitted or inferred. Horizontal source pixels equal the
original neutral panel. Operator/locked/terminal payloads are unchanged.

All 36 server-private placements require W/E wall neighbours, no N/S wall
neighbours, a walkable south/front tile and a non-bottom row. Vertical, junction,
corner, end and isolated pieces never receive overlays. Seven motifs repeat in
both halves. The authored geometry, collisions and actions are unchanged. See
[asset provenance and orientation](../packages/client/src/assets/issue73/walls/INTEGRATION.md).
The earlier screenshots above predate this autotiling/density update. In the
updated synthetic preview, vent/candy/bell occupy the top row; moving east shifts
the bell left and removes the vent, without changing preview geometry.
