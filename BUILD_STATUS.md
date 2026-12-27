# Build Status — Painted Valley

## Current State
Full valley implementation complete locally (milestones 01–08 prepared).

## Implemented Modules
- `src/world/rng.ts`, `src/world/noise.ts`, `src/world/generate.ts`: deterministic 32-bit seeded 768×768 m valley with 7 landmarks, river/waterfall/pond/outlet, 2 bridges, winding road graph, cottages/windmill/bakery/fountain/farmsteads/cabin/jetty, terraced crops, seats, fences, fork cues, and headless validation.
- `src/paint/atlas.ts`, `src/paint/palettes.ts`, `src/paint/shaders.ts`, `src/paint/worldRenderer.ts`: procedural 3×2 bristle brush atlas, tileable world-anchored oil-paint grain, 4 seasonal palettes, softened lighting ramp with cool shadow tint, night lantern pool, instanced foliage/grass/crop strokes, flowing water, sky dome with winter aurora curtains, and distant rock arch.
- `src/actors/traveler.ts`, `src/actors/bicycle.ts`, `src/actors/livingWorld.ts`: articulated indigo traveler rig with ochre scarf and lantern, vintage touring bicycle rig with kinematic physics, 8 scheduled residents, 8 sheep, 5 chickens, 5 ducks, 14 birds, chimney smoke, and seasonal particles.
- `src/environment/clock.ts`, `src/environment/audio.ts`: 32-minute day / 3-day season clock, wind gusts, and procedural Web Audio soundscape (wind, spatial river, footsteps, tires, brass bell).
- `src/storage/save.ts`, `src/game/engine.ts`, `src/ui/hud.ts`, `src/styles.css`, `src/main.ts`: fixed 60 Hz engine with software-WebGL guard, WebGL2 & context-loss recovery, warm paper-and-ink UI, pause menu, 6 camera presets, responsive touch controls, IndexedDB save persistence, and non-destructive share-link previews.
- `tests/world.test.ts`: deterministic seed, bridge precedence, 5 regression seeds, 100-seed headless validation, clock wrap, share-link parsing, and save validation.
- `.github/workflows/deploy.yml`: manual GitHub Pages workflow (not pushed or published).

## Remaining Manual Steps
- Run browser visual capture review across all 6 camera presets (`OakOpening`, `BridgeDeck`, `MarketCorner`, `OrchardSteps`, `ForestFloor`, `RidgeNight`) and all 4 seasons on target physical hardware.
- Authorize GitHub Pages publishing if deploying publicly.
