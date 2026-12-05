# Issue #5 — Render quality and performance baseline

## Reproducible measurement
The pre-M1 baseline is commit `f5ba3bf4e5aef05c013a52e84cdf0ecb034c7eee` (before #2). The render regression workflow checks out that commit and the candidate separately, installs locked application dependencies, builds/tests the candidate and runs the same Playwright harness against both. Chromium uses ANGLE/SwiftShader, 960×540, DPR 1, Paper Dart, seed 42, chase camera. Four cases: Paper Loop clear/day, Fold Valley rain/day, Kraft Canyon clear/night, SYSU Zhuhai fog/day. Each legacy case is compared with low/medium/high candidate settings; the old version has only a fixed 2048 shadow map, not equivalent quality tiers.

The benchmark uses the original Game.frame on a deterministic route, bypassing physics and resetting the player pose to 2.5-metre increments at a fixed 1/60 s visual timestep; opponents start in their original grid positions. After 30 warmup frames, 60 samples are recorded. This isolates rendering and environment update cost; it is **not** a full driving/physics workload. Screenshots are taken at the same 90 m track position. CPU frame wall time includes simulation-independent JS and GL submission, rAF cadence includes browser scheduling; GPU elapsed time is measured only if EXT_disjoint_timer_query_webgl2 is available and valid. No synthetic or extrapolated hardware FPS. The same case is rebuilt three times, checking geometry/texture counts against the first render.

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
git worktree add --detach ../paper-racer-before f5ba3bf4e5aef05c013a52e84cdf0ecb034c7eee
(cd ../paper-racer-before && npm ci)
npm ci
npm run build && npm test
npm install --no-save --package-lock=false playwright@1.55.0
npx playwright install chromium
BASELINE_DIR=../paper-racer-before node scripts/render-benchmark.mjs
```

Report is in benchmark-results/report.md and report.json plus 16 PNG screenshots; CI uploads these as paper-racer-render-report. The script creates and removes temporary HTML/JS benchmark entry files only, never edits production code. Set BENCHMARK_FRAMES (20–600) and BENCHMARK_WARMUP (10–300) for longer runs. Keep identical values for both versions.

## Acceptance and regression policy
- Fail for JS/WebGL errors, missing scenes, differing track layouts/lengths, invalid timings, or geometry/texture growth >2 counts after three same-scene rebuilds. Preserve raw counts and samples.
- Warn on medium CPU p95 exceeding both +30% and +3 ms or rAF p95 exceeding both +30% and +8 ms against the legacy baseline. These are provisional software-runner regression indicators, not product FPS limits. High/low are reported, not graded against an unmatched baseline.
- Review screenshots for shadow clipping/shimmer, paper grain aliasing, road readability, fog/night visibility. A screenshot does not prove motion quality. Repeat on a representative physical GPU, browser and display; compare matched route/quality and record actual frame times. Hardware acceptance remains separate.
- CI report records actual measured values; no measurements are claimed in this static document.
