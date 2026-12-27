# Painted Valley

Ride through a living oil painting and find somewhere worth stopping. A single-player Three.js WebGL2 valley exploration game across four seasons.

## Features

- **World-anchored oil-paint renderer**: procedural 3×2 bristle brush atlas, directional triplanar strokes on terrain/stone/plaster/wood/cloth/bicycle, instanced leaf/blossom/spruce dabs, swaying grass strokes, flowing downstream water, softened 3-band lighting with plum/blue/teal shadows, night lantern pool, and winter northern lights (aurora).
- **Seven generated landmarks** across a continuous 768 × 768 m valley (deterministic unsigned 32-bit seeds, default `2718`): Lantern Oak, Stonebow Bridge, Mill Green (windmill, bakery, fountain, village square), Ribbon Fields (terraced crops, orchard, farmsteads), Northlight Ridge (spruce trail, lookout cabin, crest bench), Reedwater (pond, jetty, western footbridge), and Copper Wood.
- **Articulated traveler & vintage bicycle**: walk, run, sit on benches/logs, mount/dismount, kinematic steering & leaning, downhill coasting, uphill grade resistance, braking, brass bell (`F`), and camera clearance.
- **Living valley & four seasons**: 8 scheduled residents who step aside when you ring the bell and head home at dusk, grazing sheep, pecking chickens, pond ducks, soaring birds, chimney smoke, floating petals/leaves/snow/rain, 32-minute day clock, and procedural Web Audio soundscape.
- **Local persistence & sharing**: versioned IndexedDB saves with localStorage fallback, shareable URLs (`?v=1&seed=2718&season=autumn&hour=16`) with non-destructive preview mode, responsive touch controls, and 6 art-review camera presets.

## Controls

| Action | Key |
| --- | --- |
| Move / steer / pedal & brake | `WASD` or Arrow keys |
| Run | `Shift` (or toggle in Graphics) |
| Orbit camera / zoom / recenter | Drag / Wheel / `C` |
| Sit or stand at a bench | `E` |
| Mount or dismount bicycle | `B` |
| Ring bicycle bell | `F` |
| Return to last safe path | `R` |
| Hide / show interface | `H` |
| Pause menu | `Esc` |

## Commands

```sh
npm install
npm run dev
npm run typecheck
npm run test
npm run test:world
npm run build
npm run preview
```
