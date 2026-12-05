# Campus Explorer M3 — paper construction and sources

Style reference: [xikhar/papercraft](https://github.com/xikhar/papercraft) at 30e9aaff8aa244e2237f3ea8921952dcd2e8cda8 (MIT). Reviewed SKILL.md, structures.md, worlds.md, look.md and paperkit-3d.js API. This implementation adapts the construction vocabulary in original TypeScript, without importing the upstream harness, shader patches, example art or image assets. Existing Paper Racer renderer and texture lifecycle remain authoritative.

- Folded box/prism: Haiqin courtyard wings and dormitories use separate roof sheets, folded gables, visible edge materials and raised window layers. Existing M2 book wings and teaching block gain layered window mullions/lips and matte paper.
- Nested die-cut relief: five mountain clusters with eleven stepped, nested green sheets; no sculpted low-poly peaks.
- Printed water: four stylised lake patches and a layered east coast, with separate ink ripples. Road-safe siting uses deterministic search around approximate anchors.
- Slotted cross: seeded groves of upright intersecting extruded tree cards and raised leaf marks, with shared instanced geometry.
- Ground collision: new scenery cannot block the shared road network; hill and water patches are not driveable. Camera focus and minimap include scenery points.

References (not distributed as assets):
- https://www.sysu.edu.cn/sysuen/index/Visitors.htm (official August 2022 campus master plan)
- https://ce.sysu.edu.cn/zh-hans/article/1154 (older labeled campus map)
- https://fgw.sysu.edu.cn/zhuhai/article/2695 (official campus highlights, mountains and sea)
- https://fgw.sysu.edu.cn/zhuhai/article/2724 (Haiqin buildings and campus context)
- https://fgw.sysu.edu.cn/zhuhai/node/2408 (library book silhouette)

These are game-scale interpretations, not surveyed placements or elevations. Dormitory groups and six Haiqin blocks are representative silhouettes, not exact building-by-building reproductions; the lake shapes and east coast are stylised. Hills use collision boundaries rather than drivable elevation, preserving M1's flat road physics. The east atlas edge is extended to show the coast. Dynamic hinge animations, macro lens and soft-shadow pipeline are M4; no upstream PCSS shader replacement in M3. Browser visual inspection and comparison with reference photographs remain required.
