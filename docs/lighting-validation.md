# Issue #2 — Lighting and shadow validation

## What changed
- Player-centred, light-space texel-snapped directional shadow; medium 1024 / 96 m, high 2048 / 128 m. Low skips the directional shadow pass.
- Warm matte daylight, diffuse rainy/foggy fill and cool night fill. The existing sky, weather, and physics are unchanged.
- Procedural soft contact decals for player and rivals, projected onto the road and bank. Contact fades when airborne, hides outside 100 m / in player cockpit, and is disposed with each world.
- Settings → 阴影画质 is saved locally for all players, including guests.

## Automated checks
Run `npm ci`, `npm run build`, and `npm test`. Added coverage for shadow snapping, quality switching and render target disposal, global settings, and contact shadow terrain projection.

## Visual and performance comparison (manual, not yet measured)
Use the same device/browser, resolution, device pixel ratio, car, seed and camera on the parent commit and this branch. Run `npm run dev` on each. Open the following URL paths, with the same query on both builds:
- `/?scene=race&track=paper-loop&seed=42&weather=clear&time=day`
- `/?scene=race&track=fold-valley&seed=42&weather=rain&time=day`
- `/?scene=race&track=kraft-canyon&seed=42&weather=clear&time=night`
- Select the campus race from the menu (record the seed and layout), and test tutorial as well.

Capture the same grid start, hill crest, turn, airborne landing, off-road shoulder and reset. Compare all three quality options; switch quality repeatedly in pause settings, restart the race, change tracks, and switch to cockpit and back. Check for detached shadows, acne, shimmering, obvious clipping, decals bleeding through hills, and incorrect positioning after reset.
Record screenshots, browser performance traces (30 seconds on a repeatable route, after warmup), median and p95 frame time, and GPU timing if available. F1 displays FPS and the shadow quality; FPS is not a substitute for frame timing.

| Scene / quality | Before median / p95 ms | After median / p95 ms | Screenshots | Result |
|---|---|---|---|---|
| Paper Loop / medium | Pending | Pending | Pending | Not measured |
| Fold Valley / high | Pending | Pending | Pending | Not measured |
| Kraft Canyon / low | Pending | Pending | Pending | Not measured |
| Campus and tutorial / all | Pending | Pending | Pending | Not measured |

Do not claim visual or performance acceptance until the manual comparison is recorded.
