# Factory wall autotiles (#73)

Source: owner-supplied factory-wall-tiles.zip. README.txt is preserved unchanged;
all six 64x64 RGB PNGs retain the supplied bytes, recorded in manifest.json.
No external license, authorship or redistribution permission is inferred beyond
the supplied project-use authorization. No new artwork or dependency was added.

The client draws 32x32 logical tiles with the existing 2x backing resolution and
nearest-neighbor sampling. Horizontal connects W/E, Vertical N/S, Corner E/S,
T W/E/S, Cross all four and End W. Corner/T/End rotate clockwise in quarter turns
about the tile centre; isolated walls use the original neutral panel. Doors never
contribute connections. Only the authorized static full map drives these shapes;
Navigator and Saboteur use identical geometry, independent of live lock/trap state.

Thief deliberately keeps the neutral wall panel: a local blocked cell may be a
wall, locked door or boundary, and all visible wall cells touch the 3x3 edge.
No outside neighbour mask, orientation, ID or global coordinate is added to its
projection. The horizontal PNG is byte-identical to that existing neutral panel.
Server-supplied visible decorations still render on top of it, without history.
The seven existing decoration PNGs are unchanged. Full-map overlays are accepted
only on straight horizontal walls with a walkable south/front face, not the
bottom boundary. The server owns 36 fixed placements (previously 18), repeating
motifs across regions; altered synthetic maps filter out ineligible placements.
