# Issue #5 — Render quality and performance baseline

## Reproducible measurement
PR regression runs use the actual PR base commit, not the obsolete pre-M1 version. Manual dispatch uses the pre-optimization biome commit `0fdc7917605bfe112bef9addd1bb43d49cfa1ef8`. Both versions use the same harness, Chromium/ANGLE SwiftShader, 960×540, DPR 1, Paper Dart, seed 42, chase camera and identical low/medium/high settings. Campus v3 route id and length must agree; no route mismatch is silently waived. Cases: Paper Loop clear/day, Fold Valley rain/day, Kraft Canyon clear/night, SYSU Zhuhai fog/day.

The benchmark uses the original Game.frame on a deterministic route, bypassing physics and resetting the player pose to evenly spaced points across the entire route at a fixed 1/60 s visual timestep; opponents start in their original grid positions. After 30 warmup frames, 60 samples are recorded. This isolates rendering and environment update cost; it is **not** a full driving/physics workload. Screenshots are taken at the same 90 m track position. CPU frame wall time includes simulation-independent JS and GL submission, rAF cadence includes browser scheduling; GPU elapsed time is measured only if EXT_disjoint_timer_query_webgl2 is available and valid. No synthetic or extrapolated hardware FPS. The same case is rebuilt three times, checking geometry/texture counts against the first render.

## Quality budgets (configured caps, not measured GPU usage)

| Setting | Low | Medium (default) | High |
|---|---|---|---|
| Sun shadow map | Off | 1024² | 2048² |
| Shadow region width | — | 96 m | 128 m |
| Contact shadow | Up to 4 decals, 64² each | Same | Same |
| Paper textures | 5 presets, 128² RGBA, mipmapped, shared | Same | Same |
| Rain strips | 100 | 220 | 350 |
| Optional foliage | 0 | 40 | 40 |
| Optional fog particles | 0 | 0 | 70 |
| Spray pool capacity | 160 | 160 | 160 |
| Dust pool capacity | 120 (hidden) | 120 | 120 |

Paper textures are about 427 KiB for five RGBA8 mipmapped tiles (not including driver overhead); shadow-map GPU memory depends on implementation. All caps assume the default shared seed. Physics, weather grip and race rules do not change.

## Running locally
From the candidate checkout:
```bash
git worktree add --detach ../paper-racer-before 0fdc7917605bfe112bef9addd1bb43d49cfa1ef8
(cd ../paper-racer-before && npm ci)
npm ci
npm run build && npm test
npm install --no-save --package-lock=false playwright@1.55.0
npx playwright install chromium
BASELINE_DIR=../paper-racer-before node scripts/render-benchmark.mjs
```

Report is in benchmark-results/report.md and report.json plus 24 matched scene PNG screenshots plus interface captures; CI uploads these as paper-racer-render-report. The script creates and removes temporary HTML/JS benchmark entry files only, never edits production code. Set BENCHMARK_FRAMES (20–600) and BENCHMARK_WARMUP (10–300) for longer runs. Keep identical values for both versions.

## Acceptance and regression policy
- Fail for JS/WebGL errors, missing scenes, differing track layouts/lengths, invalid timings, or geometry/texture growth >2 counts after three same-scene rebuilds. Preserve raw counts and samples.
- Warn on medium CPU p95 exceeding both +30% and +3 ms or rAF p95 exceeding both +30% and +8 ms against the same quality and route in the PR base; GPU p95 uses the same +30% / +8 ms warning when available. High/low are also matched and reported. These are provisional software-runner regression indicators, not product FPS limits.
- Review screenshots for shadow clipping/shimmer, paper grain aliasing, road readability, fog/night visibility. A screenshot does not prove motion quality. Repeat on a representative physical GPU, browser and display; compare matched route/quality and record actual frame times. Hardware acceptance remains separate.
- CI report records actual measured values; no measurements are claimed in this static document.

## Biome spatial rendering
- Whole-prop 48 m cells with conservative bounds, an expanded camera frustum and the directional light's actual shadow frustum. Off-screen casters that still affect visible road remain eligible.
- Near detail thresholds 52 / 82 / 112 m (low/medium/high) with 12 m hysteresis. Far cards use planar silhouettes, three palm fronds, four relief layers and fewer trim pieces; near geometry unchanged. Distant grain and shadow reception omitted. Fog distance limits visible scenery.
- Shared geometry, per-instance colors and compacted cell lists keep draw count tied to prop types rather than number of cells. Only changed lists upload instance matrices/colors. Near trim and small bush shadows skipped. No changes to physics or campus/tour layout.
- The smoke test owns rAF from Game construction; actual keyboard events are consumed deterministically by Game.handleKeys. Speed lines are required under throttle and suppressed during braking/handbrake, while tire marks must remain. Failures include a named stage. Timing thresholds are unchanged; matching each quality and recording draw calls/triangles improves diagnosis.
