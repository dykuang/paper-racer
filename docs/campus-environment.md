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

## M3.1 — requested landmark additions

- Correction: the photo previously shown for the academicians' residence was Haiqin 3. These are separate models. Haiqin 3 houses marine science and marine engineering (https://fgw.sysu.edu.cn/zhuhai/article/2724); the academicians' apartment project is three storeys west of Wushui Lake (https://fgw.sysu.edu.cn/zhuhai/article/163). Wushui Lake and a distinct low residential model are added. The official 2019 apartment rendering was inaccessible, so its facade is explicitly a neutral schematic, not a verified reconstruction.
- Tianqin Center: official construction account https://fgw.sysu.edu.cn/zhuhai/article/872 and exterior photograph https://gzdaily.dayoo.com/pc/html/2024-11/12/content_869_872705.htm; red walls, green layered central roof, lower wings, columned entrance; lakeside schematic placement.
- Gym: 2017 multi-purpose gym, rather than the older blue barrel-roof hall. Architect's account https://www.archcollege.com/49533.html and https://www.archdaily.cn/cn/953577/zhong-shan-da-xue-zhu-hai-xiao-qu-ti-yu-guan-bei-jing-shi-jian-zhu-she-ji-yan-jiu-yuan-hua-nan-she-ji-zhong-xin describe stepped heights, green sloped roof and open ground-level spaces. Building northeast of teaching block: https://fgw.sysu.edu.cn/zhuhai/node/1402.
- Sun Yat-sen statue: stepped plinth and intersecting laminated silhouette with extended arm, near teaching axis; context https://fgw.sysu.edu.cn/zhuhai/node/3354. Not a portrait likeness or exact sculptural reproduction.
- Hanlin (official common spelling 瀚林): five representative blocks with courtyard wings/bridges, numbered for overview only. The university confirms 瀚林1/2/3 and 3's C/D/E blocks (https://phil-zh.sysu.edu.cn/zh-hans/article/2010, https://fgw.sysu.edu.cn/zhuhai/article/2556), and 2–5 in campus network coverage (https://inc.sysu.edu.cn/article/481). No surveyed per-building footprint; exact numbering/placement not asserted.
- Liyuan and Rongyuan each expanded from three to five representative blocks, with distinct massing and facade/balcony palettes; not actual dorm counts or verified facade colors. Additional structures share road-safe placement, collision and minimap/focus data.
