# Papercraft Campus Explorer M2 — landmark references

## Reference photographs and layout
- [SYSU visitor map, August 2022](https://www.sysu.edu.cn/sysuen/index/Visitors.htm): campus spatial context.
- [SYSU aerial campus article](https://www.sysu.edu.cn/news/info/1971/247041.htm): old library and administration wings, Rainbow Gate, teaching axis.
- [SYSU Business School photo gallery](https://bus.sysu.edu.cn/en/PhotoGallery/Campus): blue curved arch, orange poles, teal glazing and white book-wing edges.
- [SYSU library branch introduction](https://library.sysu.edu.cn/campus-library-1): two connected 13-storey buildings.
- [SYSU construction-history interview](https://phil-zh.sysu.edu.cn/zh-hans/article/2000): public teaching building 571.2 × 37.2 × 22.6 m and five primary-colour egg panels.
- [SYSU software-engineering orientation guide](https://sse.sysu.edu.cn/article/596): teaching facade photo and old library near southern entry.

No reference photos or map image pixels are shipped or fetched at runtime. All geometry, palette, material and relief layers are original code. Papercraft is a stylistic reference, not a bundled dependency.

## Model scope and limitations
Positions are approximate game coordinates aligned to the M1 v3 hand-traced road network; exact survey footprints, elevations and architectural drawings were not available. The teaching block is compressed to 486 × 30 m to fit the schematic, with a raised continuous four-band facade, open ground-level passages and piers omitted wherever roads need clearance. The original building has a different internal floor layout. The two old book wings are individually named, with 13 facade bands, angled paper volumes and low connector. The arch uses a laminated blue band and orange inclined struts near the southern approach; its real lake setting is deferred to M3 along with natural terrain. The exact egg colour order, shape details and side-specific wing assignments remain artistic approximations.

M2 adds landmark-only focus in overview and minimap markers, not full M5 guide/navigation. Ground footprint checks affect only tour driving. Race geometry/scoring unchanged.

## Validation
Run `npm test` and `npm run build`; visit `?scene=campus-tour`, choose each landmark in the map select, orbit the model, return to full map, enter driving and pass through the teaching road crossing and arch. Confirm exit to track select and subsequent race still work. Unit tests cover model creation/disposal, ground-level footprints and sampled road centreline clearance. Browser visual inspection remains necessary.
