# M6 — campus storybook (work in progress)
Base: 2b1704b0d969dd226aef894f2d6424695164af9d (M5.4). Classic and racing retain the old simulation, map, collisions and camera loop. Style choice is pre-entry, with a stable deep link and independent remembered selection.
## M6.1 / M6.2
- Original procedural page and shared illustrated atlas, two page textures, colored tile mesh, cell-indexed exploration, shared instanced cutout batches and local shadows. No reference photograph used as a texture.
- Rigid card rotation; independently hinged walls, roof/top linkage, shared-progress cross halves, segmented elevated teaching block and separate original pier locations. Courtyard-specific bars, radial Tianqin, irregular gym and oval hall, hill sails, rainbow arch, printed field markings and road furniture. These are stylized representative models, not cadastral geometry.
- Overview is a visual override; driving restores reveal history. Pause freezes reveal; replay resets reveal alone. Campus life uses current pose gating, and chapter display is gated without altering collection/navigation. Reduced motion opens immediately.
- Scene owns shared atlas and geometry disposal; classic static campus shadows are not attached in storybook. Map stays at original road grade.
## References
Design techniques consulted: xikhar/papercraft, MIT, Copyright (c) 2026 Shikhar, revision 30e9aaff8aa244e2237f3ea8921952dcd2e8cda8, references/procedural-art.md, structures.md, mechanisms.md, motion.md, look.md, three-js.md and assets/lib/paperkit-3d.js. Implementation is original TypeScript using the concepts, not copied library source or demo assets. X video not verified.
## Validation and outstanding items
Unit tests and browser smoke are included; GitHub Actions results must be checked separately. No local runtime or device FPS measurement. Screenshots/video explicitly deferred. Artistic fidelity, exact card interpenetration and road visibility while folding, all landmark silhouettes and texture quality require actual visual review. M6.3 and M6.4 (full miniature camera, mobile, quality and measured performance) remain outstanding. Do not merge before review.

- Final M6.1/M6.2 art pass: sixteen semantic print types, cut-silhouette rim geometry with pale inner lips, soft local shadow instances, layered printed lake color, non-overlapping coplanar page tiles and extended bounds for long pieces. `debug=storybook` enables DOM state diagnostics for the dedicated browser smoke; no capture is needed for this check.

## Northeast gate opening revision
The user-marked Haiqin aerial defines the opening direction. Added a northeast gate approach and short No.5 southern return, then follows existing east/west side road traces back to Yixian Avenue and teaching. The prefix is traversed as actual graph edges before full-network coverage, not a camera animation. A new full tour restarts at the northeast gate; pause/resume and destination navigation are unchanged. Both styles share the topology; race graph is untouched. Coordinates remain adapted to the existing schematic, not surveyed.
