# Three paper racing biomes

The three existing non-campus circuits keep their original ids, points, elevations, widths, laps, physics, and timing records. Only scenery changes.

- Paper Loop / 海岛: layered sea, lagoon, beach and land, ink ripples, radial paper palms, huts, red-and-cream lighthouses and folded sailboats.
- Fold Valley / 森林: cross-slotted pine and birch cards, stepped hills, cabins, bushes and clearings.
- Kraft Canyon / 荒原峡谷: stacked warm paper strata, three-layer cutout arches, cactus cards, boulders and sparse scrub.

Inspired by [xikhar/papercraft](https://github.com/xikhar/papercraft), especially its worlds and look references (MIT). All meshes here are original Three.js procedural geometry; no upstream code, imagery or dependency is included. Existing paper textures and lighting are reused. Each track uses a fixed independent seed and shared instanced geometry/material batches. Placement rejects overlapping footprints and reserves the entire road plus its 12 m bank. Campus racing, campus tour and driving school retain their previous scenery. Sea and props are decorative, not new collision surfaces; going off track behaves as before. 

## Validation
- npm run build; npm test (includes biome planning, clearance, disposal and isolation tests).
- Browser: open ?scene=race&track=paper-loop&seed=123456, repeat with fold-valley and kraft-canyon. Drive each lap in both cameras; inspect bends, hill crests, horizon, silhouettes and shadow quality. Repeat with weather=rain and time=night, and restart to check resource disposal.
- Check campus tour, campus race and tutorial for unchanged appearance. Use existing render benchmark to compare draw calls and performance on representative hardware. Visual acceptance requires a real browser; no screenshot is implied by the unit tests.
