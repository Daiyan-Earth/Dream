# Painted Valley build review

The prototype from milestones 01–08 remains the foundation. The following work extends it on the feature branch. All new world assets are procedural Three.js geometry, canvas textures or shader effects.

## Try the ride

Use Node 22 or newer. Run `npm install` and `npm run dev`. Open the local URL printed by Vite.

1. Start with seed **2718**. Press **Enter**, then **B** at Lantern Oak. Steer with **A/D**, pedal with **W**, brake with **Space**, ring with **F** and park with **B**. On touchscreens use the stick and hold Brake.
2. Follow the trail across Stonebow Bridge. At Mill Green, look for the hanging bread and apple signs. Dismount and use **E** by a bench. Walk with **WASD** and run with **Shift**.
3. Open **Menu → Views**. Compare Market Corner with Ridge Night. Return to the traveler to recover the original season, weather and time. Use **H** for an unobstructed view.
4. For a shared seed, expand **Preview** to keep the valley or go back to a previous save if one exists.

## Implementation passes

| Iteration | Changes |
| --- | --- |
| 09 | Graded road approaches and bridge landings, pond bypass, obstacle indexing, centerline validation and safer mounting and parking. |
| 10–11 | Reusable procedural asset modules, tiled meadow batches and painted ground layers with wheel tracks. |
| 12–14 | Forked trees and groves, seasonal undergrowth, wildflowers and a more varied mountain skyline. |
| 15–16 | Shore and ripple shading, pond frost, sky and aurora work, nighttime lights and a bicycle headlamp pool. |
| 17–18 | Connected masonry arches, lantern caps, half-timbered facades, shutters, attic windows, market counters and paving. |
| 19–20 | Articulated rider contact with handlebars and crank, pedal leveling, pitch and riding detail. |
| 21–23 | Bounded resident routes, staggered shifts, grazing breaks, gliding birds, winter pond changes and shop badges. |
| 24–25 | Scenic view restoration, compact preview controls, touch brake, distance culling and reversible grass quality. |
| 26 | Local release checks and Pages subpath verification. Publication remains pending. |

## Verification

Run `npm run typecheck`, `npm test` and `VITE_BASE_PATH=/Dream/ npm run build` in a POSIX shell. For PowerShell, set `$env:VITE_BASE_PATH="/Dream/"` before the build.

- TypeScript and production build passed. All 24 tests passed across five files.
- The opening ride test uses the engine at 60 simulation steps per second, steering with analog inputs on seeds 2718, 0, 1, 73021 and 4294967295. Each crossed the bridge and finished within 1.4 m of the route endpoint. The pedal contact test samples 64 crank angles.
- A separate local sweep checked 305 generated layouts, including those five seeds and 300 seeds of the form 97i + 13 starting at i = 0. No validation issues were reported. The maximum sampled main road grade was about 8.9%. These checks sample route centerlines. The five simulated rides cover only the opening route.
- Chromium with software WebGL loaded the production build under /Dream/. Checks covered mounting and parking across four seasons, all six scenic cameras and touch controls at 390 × 844 and 844 × 390. The mobile test tapped Ride, Brake, Bell and Dismount. No page, shader or HTTP errors were recorded in these runs.

## Remaining review

- Check frame times and battery use on physical phones and integrated graphics. Software WebGL and emulated touch do not establish hardware performance.
- Play the longer loop in both directions and inspect seams, roadside collisions and vegetation transitions. Meadow tiles reduce rendering work but the valley is still built in memory.
- The style uses layered painted textures and stylized geometry. Close-up foliage, contact shadows and character clothing need further art review against the visual references.
- Review and merge the feature branch before a public release. The existing GitHub Pages workflow is manual. This pass left main, repository settings and deployment untouched.
