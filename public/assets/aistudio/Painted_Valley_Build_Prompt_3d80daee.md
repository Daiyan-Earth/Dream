# Painted Valley
## World plan and master build prompt for a Three.js exploration game

**Working title** · Painted Valley  
**Release target** · A public, single-player browser game on GitHub Pages  
**Creative goal** · Ride through a living oil painting and find somewhere worth stopping.

Give this entire file to the coding agent in the game repository. The sections below are instructions to the builder. The game must remain playable without these notes, the reference images, or access to an AI service.

### How to start

> Read this file and the repository instructions. Inspect the existing project, then implement milestone 01. Run it in a browser, check the fixed views and movement, fix defects, and record evidence and the next step in BUILD_STATUS.md. Deliver working code in this turn. Keep the project local unless I separately authorize publishing.

For subsequent sessions, say **“Build iteration 02”**, **“Continue Painted Valley”** or **“Build through iteration 05.”** Treat iteration and milestone numbers as equivalent. For “continue”, resume the earliest incomplete acceptance check. If asked for the whole build, proceed in order through all authorized work. Respect an explicit stopping point. Never restart a working project simply because the next milestone has begun.

## 1. What the player experiences

Open on a traveler in a deep indigo coat beneath a leaning oak. Light breaks through gold leaves and crosses the worn path. A windmill turns in a gap between branches. A bicycle rests against a fence. Downhill, a little stone bridge carries the road into a village. The player can take the direct route, wander through the orchard, or sit and watch sheep move across the opposite slope.

The same bend should be recognizable in spring blossom, high summer, autumn copper and winter snow. At night a string of lit windows guides the rider home. On a clear winter evening the ridge opens to a green aurora. A bench at the crest frames the entire journey.

**The main loop** is to notice a distant landmark, choose a route, travel there, stop, and discover another view. Movement and observation are the reward. Leave out combat, currencies, compulsory objectives, login, multiplayer, a world editor and live AI generation. Keep the world active while the traveler sits.

### Design priorities, in order

1. Directional oil paint that holds still on the scenery as the camera moves.
2. Comfortable walking, running, sitting and bicycle riding with immediate controls.
3. A recognizable, navigable valley with surprising variations between seeds.
4. Dense signs of life around destinations, with open sightlines and quieter stretches between them.
5. Four seasons that alter the landscape and routines. Light and weather support each season.
6. A fast, stable public build that runs on modest hardware. Preserve the art direction on low settings.

The proposed dimensions, timings, colors and performance budgets below are starting values. Tune them after playtesting. Keep decisions and evidence in the repository.

## 2. Art direction and references

Use the four supplied images as complementary references. This description is sufficient if the images are unavailable.

| Reference | Borrow this visual principle | Apply it here |
| --- | --- | --- |
| Windmill hillside | A dark foreground frames sunlit grass, sculptural roofs and a receding blue valley | Place trees beside the opening view, keep the mill roof above the ridge, use sheep for scale |
| Terraced mountain valley | Horizontal ribbons of crops, blossom clusters, a stream and a high rock silhouette | Give the river district stepped orchards, one bright flower band and a distant natural arch |
| Autumn wood | Broken vertical bark marks, slanted strokes of sunlight, a dark traveler against gold | Use this as the primary test for close and medium distances |
| Aurora ridge | Thick snow marks on dark spruce, a warm lamp and long vertical curtains of color | Use this as the winter night test, preserving the dark spaces between lights |

The first two images guide composition. The last two guide how every surface is painted. Create original buildings, terrain, vegetation, character and bicycle. Use a consistent local language of curved slate roofs, pale plaster, stone plinths, painted shutters and timber bridges. Let orchards and terraces express the second reference without mixing unrelated architectural kits.

**Reference links**

- [Oil paint by Blendi](https://patch.gg/blendi/oil-paint) gives a technical reference for world-anchored marks, directional brushes and changing detail with distance.
- [Video reference A](https://youtu.be/qlkz5GG6AEg) and [video reference B](https://youtu.be/GOBBx8iJFdA) are supplied visual references. Their contents were not verified when preparing this brief. Inspect them if available. The build has no runtime dependency on them.

Inspect the Patch source and file-level licenses before reuse. If compatible, isolate any reused components behind the paint renderer, pin the exact revision and retain required notices. If unavailable or unsuitable, implement the techniques below independently. Do not ship the reference scenes, screenshots, characters or external demo URLs as game assets. Record the origin, license and modifications of every third-party component in THIRD_PARTY_NOTICES.md.

### Rules for a convincing painting

- At a glance, each view should have one focal point, a readable travel direction and three distinct depth layers. Check a small grayscale screenshot.
- Use large masses of color first. Add fine strokes near the player and along the light-facing edges of important forms. Leave some surfaces quiet.
- Give each material a shadow, middle and light color. Let shadows shift toward plum, blue or teal. Keep the brightest accents for sunlight, petals, moving water and lamps.
- Use visible bristle marks on the entire scene, including the rider. Avoid glossy default materials, identical spherical crowns, uniformly scattered flowers and a universal blur pass.
- Give the traveler a compact silhouette, a short coat clear of the back wheel, a warm ochre scarf, small satchel and expressive posture. Preserve an uninterrupted outline around the head and handlebars.
- Static paint stays anchored. Only wind, the water current, moving bodies, changing light and intentional animation should move visible marks.

## 3. A world people can learn

Build one continuous, bounded valley first. Start with a **768 × 768 meter** playable area centered at the origin. One Three.js unit equals one meter. Y points up, north is negative Z, east is positive X. Use distant mountains and sky beyond the playable edge. Turn the trail inward near steep ground, thick hedges and riverbanks to give natural boundaries. Provide a return-to-path action for any trapped player.

### Landmark plan

The coordinates are approximate centers for the reference seed `2718`, written as (X, Z) in meters. Keep the geography stable enough to recognize across seeds. Allow the generator to vary routes, grades, meanders, building plots and vegetation within the constraints in section 4.

| Place | Center | Why go there | Motion and sound |
| --- | --- | --- | --- |
| Lantern Oak | (0, 150) | Spawn, bike, fence and first sight of the mill | Fluttering leaves, distant bell |
| Stonebow Bridge | (0, 45) | Cross the river, look downstream, sit on the south bank | Foam on piers, swallows |
| Mill Green | (45, −65) | Windmill, bakery, fountain and village square | Mill sails, shoppers, oven smoke |
| Ribbon Fields | (195, −105) | Terraced crops, orchard and a second view into town | Pickers, bees, cloth on a line |
| Northlight Ridge | (−95, −235) | Spruce trail, cabin, night lookout and bench | Gusts, shutters, winter aurora |
| Reedwater | (−220, 20) | Pond, western footbridge and fishing jetty | Ripples, ducks, reeds |
| Copper Wood | (−145, 165) | Tall trunks, leaf litter, quiet alternate route home | Squirrels, falling leaves, woodpecker |

### Trails and framing

- **First ride** runs from Lantern Oak across Stonebow Bridge to Mill Green. Target 220–270 m along the winding road. At a walking speed of 1.7 m/s this is about 2–3 minutes. On a bicycle it takes roughly 30–45 seconds at cruising speed.
- **Orchard loop** leaves the square east through Ribbon Fields and returns along the north bank. Frame the bridge from a new angle between orchard rows. Include a gentle accessible route through the terraces.
- **Long circuit** leads from the square up to Northlight Ridge, down to Reedwater, across the western crossing, through Copper Wood and back to the oak. Aim for 1.1–1.5 km including bends. Give steep stretches switchbacks.
- **Quiet shortcuts** include a foot trail between the ridge and the orchards and a riverside path connecting both crossings. Keep the primary loop cyclable. Make the foot-only entrance visually distinct with stone steps.
- **River** flows west from falls near (285, 20) through Stonebow to the pond at Reedwater. Place the western bridge on a narrow outlet immediately south of the pond. Keep village and terraces above the floodplain. Ensure every road crossing has a traversable deck.
- Put a memorable detail at each fork. A blue gate leads to water, ochre pennants to the square and white cairns uphill. Echo the shapes on signposts so color is never the only cue.

### Populate in clusters

For the finished valley, start with 8–12 cottages and shops around a compact square, 2 outlying farmsteads, a cabin, a jetty, 2 bridges, 5 or more usable resting spots and 3 scenic overlooks. Give every occupied building a path to the road and a small sign of use such as stacked wood or a wash line. Exterior exploration is enough for release.

Use three levels of activity. A foreground event might be a chicken crossing the road. The middle distance might show a farmer leading sheep through a gate. In the far view, the sail and smoke give the settlement life. Ensure one moving detail is visible from every bench even if the nearby crowd has gone home.

## 4. Procedural generation contract

Keep artistic control over the landmark graph and opening view. Generate the land and settlement around those constraints. A different seed must visibly change the journey beyond swapping colors.

1. Normalize the seed to an unsigned 32-bit integer, including zero. Use a documented deterministic hash and PRNG. Derive independent streams from generator version, seed, feature name and stable feature ID. Never use frame time, load order or unseeded random numbers for world layout.
2. Generate a low-frequency height field for the entire valley with ridges, a basin and flatter areas around the square. Apply masks for each region. Jitter eligible landmark centers within safe areas by up to 20 m. Keep the oak, first bridge and opening sightline constrained.
3. Lay out the river as a decreasing elevation profile from east to west, widen it near the pond, carve the bed and banks, then choose two narrow crossings. Reserve the bridge footprints and their approaches.
4. Connect landmarks on a coarse cost grid. Penalize steep grades, water outside crossings, cliffs and occupied plots. Smooth each path, resample it and revalidate the grade. Aim for 3.5 m main roads, 2.4 m cycle trails and grades below 10% on required rides. Blend shoulders into the terrain. Give each bridge a level, collision-tested deck with smooth ramps.
5. Place the mill, cottages and farm plots along roads. Level foundations, face doors toward paths and reserve sightline corridors. Check road access and minimum spacing before decorating.
6. Derive humidity, exposure, canopy and slope maps. Place groves and meadows using clustered sampling with minimum distances. Fill the edges with smaller shrubs, flowers, mushrooms and dry grass. Suppress trunks, fences and large props on roads, benches, doors and spawn volumes.
7. Validate connectivity, crossing count, spawn clearance, resting spots, mill visibility, slope and water intersections. Retry a failed feature with deterministic attempt seeds up to four times. Fall back to a known valid local layout if necessary, then revalidate. Log the reason and seed in debug mode.
8. Split the result into 48 m tiles for rendering. Generate shared borders from identical global coordinates. Assign each prop to one owner tile. Preload along the current velocity and keep collision data ahead of the camera. Retain cheap distant proxies for the mill, ridge, trees and roofs. Unload unused visual resources explicitly.

The simulation and player must sample the same terrain, path and bridge functions as the renderer. Resolve deck height before terrain while on a bridge. Keep the global road graph and landmark records available even when a tile is hidden.

**Regression seeds** include `2718`, `0`, `1`, `73021` and `4294967295`. Test at least 100 seeds in a headless layout validation run before release. Snapshot quantized layout data for the reference seed. Add a test that reverses tile creation order. Season, time, quality and resize must leave layout hashes unchanged.

## 5. The paint renderer

Use Three.js WebGLRenderer with WebGL2, TypeScript and Vite. Start with plain modules. Keep the renderer replaceable without changing player physics or generation. Decide whether to reuse compatible Patch utilities after a small technical test. Avoid combining two render loops or two color output pipelines.

### First implementation

1. Generate a small seeded brush atlas once at startup or at build time. Include a loaded flat brush, dry split bristles, a leaf dab, tapered grass, broken scumble and a broad snow mark. Store coverage, streak variation and relief in separate channels. Pad atlas tiles for mipmaps.
2. Put an opaque painted base beneath layered marks to avoid holes. Sample a stable surface point and normal. Project the desired grain direction into the tangent plane and compute a perpendicular axis. Use a stable fallback axis for degenerate projections.
3. Batch strokes by tile and material family with instanced geometry. Store local anchor, tangent, normal, size, atlas cell, palette ID and stable variation. Transform moving props in their own local space. Attach clothing marks to animated parts or skin them with the garment.
4. Pick the material colors from a softened light ramp with slight per-stroke hue variance. Use bristle relief sparingly on sun-facing edges. Apply fog after shading. Define one linear-to-display color conversion and compare the result against palette swatches.
5. Favor opaque or alpha-tested marks with stable depth. Use a small deterministic layer separation for overlapping surfaces. Restrict alpha blending to effects that need it. Test grazing views for z-fighting, halos and depth-order changes.
6. Preserve a nested subset of marks as distance increases. Widen surviving marks gradually as neighbors fade. Use stable variation and hysteresis at detail boundaries. Keep distant silhouette masses and reduce high-frequency contrast.
7. Begin with soft painted contact shadows beneath feet, wheels and trees. Add cached or low-frequency sunlight shadows if measured cost allows. Update them when sun direction or foliage state changes enough to matter. Use a warm local pool of light near the traveler at night.

| Surface | Grain and motion |
| --- | --- |
| Path and fields | Sweep along the road tangent or terrain contour. Leave dirt visible in two worn tracks |
| Grass and crops | Cluster blades into angled strokes. Use one spatial wind field with phase offsets and anchored roots |
| Trunks and crowns | Follow bark vertically and branches outward. Layer darker leaf masses under a few bright edge dabs |
| Water | Flow short horizontal strokes downstream, stretch reflected colors, interrupt them near stones |
| Rock and plaster | Follow facets and wall planes. Break edges locally with moss, chipped paint or mineral streaks |
| Cloth and bicycle | Follow folds and tube axes. Keep the rim continuous at riding distance and simplify spinning spokes |
| Night sky and snow | Use broad cool strokes on upward faces, thin wind marks and slow translucent curtains over distant peaks |

**Visual test** — Freeze world time, wind and animation. Orbit a tree, reverse the route and return to the exact camera. Its painted details should stay attached. Review a moving recording as well as stills. Check the ground during a fast descent and inspect the rider's coat through a turn. Fix shimmer and swimming before adding decorative effects.

## 6. Traveler, bicycle and camera

Use an original articulated traveler from the first playable scene. Model recognizable clothing, hands, boots, satchel and hair or hat. Use a rigged GLB or a carefully proportioned procedural skeleton. Build simple colliders separately from visible artwork.

| Action | Desktop default | Touch equivalent |
| --- | --- | --- |
| Move or steer | WASD or arrows | Left thumb stick |
| Look and follow | Drag to orbit, wheel to zoom, C to recenter | Right-side drag, pinch, recenter button |
| Run | Hold Shift or enable toggle | Run toggle |
| Sit or stand | E at a seat, E or movement to stand | Context button |
| Mount or dismount | B near bicycle, B when slow | Bicycle button |
| Pedal and brake | W pedals, S brakes, A/D steer | Forward stick and brake button |
| Ring bell | F while mounted | Bell button |
| Pause and settings | Esc | Menu button |
| Hide interface | H | Hide control with tap to restore |

### Movement rules

- Use a fixed 60 Hz simulation with rendered interpolation, capped catch-up and cleared inputs on lost focus. Pause on hidden tabs. Support simultaneous touch, key and pointer input without stealing browser shortcuts or scrolling outside the game.
- Start with 1.7 m/s walking, 4.6 m/s running and 7–9 m/s cruising. Ease acceleration, yaw and braking. Match stride distance to ground speed. Blend idle, walk, run, sit-down, seated, stand-up, mount, ride, coast, brake and dismount poses.
- Use a swept capsule or equivalent against nearby static colliders in a spatial grid. Slide along walls, block deep water and steep cliffs, and handle railings and close corners. Follow terrain without visible foot hovering. Keep a last safe point.
- Seats have an approach point, pelvis anchor, facing direction, foot targets and clear exit. Only prompt within reach. Prevent double occupancy. Frame the intended scene while seated and allow free orbit. Stand into a clear location.
- The bicycle exists in the world when parked. Start it within 3 m of the spawn. On mount, align the rider with the saddle, hands to grips and feet to opposing pedals. Drive pedal angle while pedaling, wheel rotation by distance divided by radius, and wheel pitch from front and rear terrain samples. Use two-link leg posing or equivalent so feet follow the crank.
- Use a kinematic bicycle with wheelbase, forward speed, steering angle and yaw rate equal to speed times tangent of steer divided by wheelbase. Limit steering at speed. Lean gently into turns, coast downhill, slow uphill and allow braking to a full stop. Cap speed around 11 m/s. Stop pedaling while coasting. Brake before dismounting and check both sides for space. Park at the actual dismount point.
- Add “Bring bicycle to path” and “Return to last safe path” in the pause menu. Never drop a bicycle on a bench, in water or inside a building.
- Start the follow camera about 4.5 m behind and 2.1 m above ground, near 52° vertical field of view. Aim above the traveler's hips. Pull back a little for cycling. Test camera clearance with a sphere sweep, shorten quickly at walls, recover gently and fade intervening leaves. Respect manual orbit before recentering. Keep the horizon level. Offer reduced motion, sensitivity and inverted Y.

## 7. Season, time and a lived-in valley

Run one shared environment clock. For a new game use autumn at 16:00, clear after light rain. Default to a 32-minute day and three game days per season, with a menu to choose any season or hour, freeze the clock, or return to automatic progression. Use gradual interpolation during natural transitions and a short dissolve for manual previews. Keep the player, bicycle, NPC routes and generated land intact.

| Season | Suggested base colors | Physical changes | Activity and sound |
| --- | --- | --- | --- |
| Spring | #A3C97D #F4B7C5 #77BFC5 #544970 | Blossom clusters, wet river rocks, low crops, petals | Gardeners, lambs, frequent birds, passing showers |
| Summer | #589547 #E7BF54 #338983 #24495C | Full crowns, tall grain, bank reeds, bright cloud banks | Farm carts at walking pace, bees, shaded resting spots, cicadas |
| Autumn | #D89036 #A64D33 #F7D675 #493950 | Patchy leaf loss, leaf litter, orchard fruit, haystacks | Apple harvest, geese, rustling leaves, chimney smoke |
| Winter | #D7E8EC #7EB8CB #182E4D #F3BD72 | Bare deciduous branches, snow caps, frost at pond edges | Short markets, warm windows, visible breath, snow and occasional aurora |

Use stable per-tree transition offsets. Accumulate snow on upward surfaces and thin it where people walk. Keep the river flowing and water collision unchanged in winter. Place winter aurora on clear nights with an explicit preview option. Keep roads readable in fog and darkness. Tune the sky, shadow colors, lamp levels and ambient sound together.

### People, animals and small events

- Start the village with 6–10 distinct residents. Give each a home, destination, route, work gesture, idle variation and evening return. A baker opens shutters, a shepherd leads a small flock and a gardener visits the orchard. Close stalls at dusk and illuminate occupied houses.
- Move walking actors on the road graph with short local avoidance. Keep central lanes open for bicycles. A bell can make nearby walkers turn or step aside. Never make the user wait for an NPC to unblock a bridge.
- Put 5–9 sheep on the mill slope, a few chickens by the bakery, ducks at the pond and birds above tree gaps. Vary grazing, resting, waddling and short flights. Avoid synchronized loops and animals walking through walls.
- Use coarse, scheduled state for distant actors. Animate visible ones fully and interpolate when they approach. Spawn or remove detail out of view. Give residents stable IDs and keep schedule state continuous across tile boundaries.
- Add localized original or properly licensed sounds for water, steps, tires, bell, sails, wind, wildlife and village activity. Start audio only after a gesture. Supply master, ambience and effects levels and a mute control. Keep play fully understandable without sound. Music is optional and outside the first release.

## 8. Interface, saving and sharing

Open directly on the real valley with a small **Enter valley** or **Continue** button. Keep instructions brief and dismissible. Use a warm paper-colored surface, ink text, a restrained serif heading and a legible system font for controls. Hide the panel after entry. Avoid a persistent dashboard. During play show only a nearby action, a brief location name or an optional compass. Provide visible keyboard focus, readable contrast, large touch targets, safe-area insets and controls that fit a narrow screen.

The pause menu contains Resume, Controls, Season & time, Sound, Graphics, Share this valley, New seed, Recovery and Credits. Pause simulation while the menu is open. Preview a new season without unexpectedly advancing the clock. Confirm replacement of an existing local save. Skip minimaps and inventories until navigation testing shows a real need.

### Data contract

- Persist small settings locally and a versioned save in IndexedDB. Save on a safe interval, at explicit interactions and when the page is hidden. Track schema version, generator version, seed, traveler position and heading, last safe point, travel mode, bike transform, seat ID, clock, weather state and settings. Save references to generated features by stable ID.
- Validate reads. Restore a missing seat or invalid riding pose to the last safe path with bike nearby. On storage errors allow memory-only play with a brief warning. Migrate older saves or keep an untouched backup and offer a fresh start.
- Share the current path with query parameters, for example `?v=1&seed=2718&season=autumn&hour=16`. Use the active deployment base. Allow only known seasons and versions, valid numeric seeds and hours in [0,24). Reject invalid inputs without injecting raw text into the DOM. Give unsupported versions a clear message.
- An explicit shared link opens a separate preview at the oak. Never silently overwrite the visitor's existing progress. Offer “Keep this valley” or “Return to my save.” Plain visits resume locally. If clipboard access fails show a selectable link.
- A shared seed reproduces the layout for a given generator version. It does not synchronize players or promise identical live wildlife. Consider a UTC daily seed after release.

## 9. Implementation boundaries

Prefer a small maintainable game project. Use the existing package manager when one is present, otherwise npm with a committed lockfile. Pin compatible Three.js and TypeScript definitions. Keep Node and the package manager documented. Use browser APIs and static files at runtime. No backend, paid service, API key, external runtime CDN or database server is required.

| Suggested location | Responsibility |
| --- | --- |
| `src/main.ts`, `src/game/` | Startup, input dispatch, lifecycle, fixed step, pause and cleanup |
| `src/world/` | Seed streams, terrain, water, route graph, plots, tile manifests, validation |
| `src/paint/` | Brush atlas, shaders, batching, palettes, atmosphere, shadow and detail management |
| `src/actors/` | Traveler rig, movement, seats, bicycle, residents and wildlife |
| `src/environment/` | Clock, seasons, weather, wind and local audio |
| `src/ui/`, `src/storage/` | Accessible DOM, input bindings, saves, share links and recovery |
| `src/debug/`, `tests/` | Seed inspection, fixed cameras, frame metrics, unit and browser tests |
| `public/assets/` | Optimized local assets with documented provenance |
| `.github/workflows/` | Checks, production build and authorized Pages deployment |

Keep numeric terrain and layout functions independent of rendering so they can run in tests. Define typed records for WorldSpec, Landmark, RoadEdge, TileManifest, Seat, TravelerState, BikeState, EnvironmentState and SaveGame. Keep static world data separate from changing simulation state. A renderer consumes both. Never recreate the whole scene on a season change.

**Frame order** — Read input, advance fixed simulation ticks, update active tiles and actor poses, solve camera clearance, update environment and visible batches, draw once, then collect metrics. Spread heavy generation work over frames or move numeric tile preparation into a worker if profiling warrants it. Pool transient particles. Dispose tile-specific GPU resources, preserve shared atlases and handle context loss with a recoverable message.

## 10. Performance and visual acceptance

The reference laptop has an Intel Core i5-7200U. Its GPU, available memory and browser performance are unverified. Treat these as profiling targets. Record actual hardware before making compatibility claims.

| Measure | Low / modest laptop | Balanced | High |
| --- | --- | --- | --- |
| Internal resolution | Up to 1280 × 720 | Up to 1600 × 900 | Up to 1920 × 1080 |
| Initial frame-rate goal | 30 fps | 45 fps | 60 fps |
| Starting draw-call budget, including extra passes | 130 | 200 | 300 |
| Full nearby vegetation | 24 m | 40 m | 60 m |
| Shadows | Contact and painted shade | Cached local sunlight | Higher detail near the camera |

- Aim for at most 8 MB transferred before the first controllable scene and 30 MB for the complete initial valley visit with cold cache. Track runtime transfer separately from the size of the published directory. Fetch additional audio and distant assets on demand. Show real loading progress or a short status with retry.
- Cap effective pixel ratio. Adapt only after sustained slow frames, with a cooldown. Reduce resolution, shadow updates, particles and distant mark counts before changing the nearby brushwork. Keep roads, colliders, seats, important silhouettes and gameplay identical across presets.
- Track frame time percentiles, draws, triangles, visible instances, tile count, generation time, textures and geometries. Compare repeated laps after warmup. A monotonically increasing resource count after equivalent loops is a defect.
- Benchmark a reproducible 90-second route after 15 seconds of warmup. Spend 15 seconds orbiting at the oak, 30 riding across the bridge, 20 circling the market, 15 among trees and 10 resting by water. On Low aim for median frame time at or below 33.3 ms and p95 below 50 ms. Record stalls separately. Report software rendering separately from physical devices.
- Test WebGL2 availability before starting. On unavailable hardware show a clear compatibility message and retry action. A blank canvas is a release blocker.

## 11. Execution plan

Build in small playable increments. At each milestone, inspect the current implementation, preserve working behavior, implement the requested increment, run relevant tests and a production build, inspect the result in motion, repair regressions and update BUILD_STATUS.md. Avoid speculative scaffolding for later features. If a browser or device is unavailable, finish independent checks and name the exact unverified behavior.

### 01 · The first painted walk

**Build** a working Vite project with one permanent renderer, a fixed seed, sloping terrain and roughly 100 m of the opening road. Include the leaning oak, grass clumps, staggered autumn trunks, scattered leaves, a fence, a bench, a parked bike, the river ahead and the rotating mill silhouette. Create a movable, articulated indigo traveler with walk, run, sit and stand, a follow camera, basic trunk collision and a reset key. Implement the brush atlas and world-anchored strokes on ground, bark, foliage and cloth. Keep the horizon layered and the path immediately visible. Provide a temporary debug camera that travels at cycling speed.

**Pass** when a fresh visitor can move within the rendered scene, walk to the bench, sit, orbit, stand and run downhill. The initial frame must show the mill, the path and a dark traveler against warm light. Inspect a stationary view, an orbit and a fast pass. Save comparison views with a hidden UI. No console or shader errors. Skip unrelated menus and full map generation until this works.

### 02 · The first ride

**Build** the full road from oak to square, bridge ramps, shallow river, railings, simple village facades and a working bicycle. Add steering, pedals, coast, braking, dismount, parking, wheel contact, camera collision and bike recovery.

**Pass** when the player can mount at the fence, cross the bridge in both directions, pedal uphill, coast downhill, park by the mill, walk to a seat and return to the parked bicycle. Verify the camera never dives below the bridge, and painted ground remains stable at maximum speed.

### 03 · The generated valley

**Build** the versioned generator, seven landmarks, all routes and both crossings. Add tile streaming, distant proxies, road signs, original building variations, benches and recovery. Keep seed 2718 as the opening art baseline.

**Pass** when the regression seeds produce traversable loops, the same seed repeats in different tile orders and at least two seeds produce visibly different paths, terrain and building plots. Complete a full long circuit in both directions. Inspect tile edges, camera turns and fast approaches to bridges.

### 04 · A place with daily life

**Build** the village, farm and pond populations, environmental animation and spatial sound. Introduce a controllable clock with dawn, noon, sunset and night lighting. Add evening windows, the traveler's lantern and a debug time selector.

**Pass** when a seated player sees activity for a full minute without every actor repeating the same motion. Verify morning departures, evening returns, clear bridge lanes, audible changes between districts and silent play after muting.

### 05 · Four seasons

**Build** the shared seasonal state, climate palettes, growth, leaf loss, snow, weather, activity changes and winter night sky. Add natural progression, manual selection and frozen time.

**Pass** when four screenshots from the same camera show physical differences as well as palette changes. Switch seasons while seated and cycling, then cross a tile boundary. Confirm no resets, duplicate actors, disappearing road or mismatched neighboring tiles. Run a full accelerated year.

### 06 · Shareable play

**Build** the entry overlay, pause menu, accessible settings, keyboard and touch controls, local persistence, seed input, preview links, credits and error recovery. Finish responsive layouts and focus handling.

**Pass** when a returning player resumes correctly, a shared link works in a clean browser profile, existing saves survive previews, and a touch user can complete the first ride and sit. Test blocked storage, invalid URLs, tab switching, orientation changes, reduced motion and interrupted input.

### 07 · Performance and release candidate

**Build** adaptive quality, resource cleanup, automated layout checks and a repeatable benchmark. Optimize the slowest measured issue first. Fix visual regressions, audit licenses and finalize the README.

**Pass** when the reference route, 100-seed suite, repeated-lap checks, production subpath preview and available browser tests are documented. Record actual metrics, open risks and untested devices. If a target is missed, explain the result and next specific fix. Do not report measured performance from estimates.

### 08 · GitHub Pages delivery

**Build** the static production workflow, project-path smoke test, manual release guide and rollback procedure. Prepare these files locally even when publishing has not been requested. Only push, change repository visibility, enable Pages or publish with authorization for that action.

**Pass locally** when a clean checkout installs from the lockfile, all checks pass, and a production build served under the real or simulated repository subpath handles direct links, reloads and assets correctly.

**Pass publicly** only after an authorized deployment. Open the actual URL in a clean session, enter the valley, ride, sit, change season, open a copied link and reload. Check network failures and console errors. Report the verified public URL and deployed commit. If deployment is pending, label the result “release candidate” and state the outstanding step.

## 12. Test and delivery contract

### Commands and checks

Expose comparable scripts using the repository's package manager. For npm the expected commands are:

```sh
npm ci
npm run dev
npm run typecheck
npm run test
npm run build
npm run preview
npm run test:e2e
npm run test:world
```

Document first-install steps for a new project and browser test dependencies. Keep the development and preview servers separate from commands intended to terminate. Make the automated browser test start and stop its own production preview. Create each script when the corresponding feature exists. Empty scripts that always pass are prohibited.

- **Unit checks** cover seed normalization, terrain seam equality, path grades, bridge precedence, seat exit clearance, rider state transitions, time wrap, save migration and share parsing.
- **Browser checks** cover entering, moving, sitting, standing, mounting, braking, parking, season selection, a saved restore, touch input and a shared seed. Fail on uncaught page errors, missing assets and shader compilation failures.
- **Art review** uses fixed camera presets named OakOpening, BridgeDeck, MarketCorner, OrchardSteps, ForestFloor and RidgeNight. Save the seed, time, weather, quality and camera transform with each capture. Review daylight, night, all seasons and motion. Use image comparisons with tolerance on the same renderer. Human review of composition and shimmer is still necessary.
- **Device review** covers Chromium and Firefox on desktop, a real modest laptop when accessible and at least one touch phone. Check Safari on supported Apple hardware when available. Distinguish simulated touch from a physical phone.
- **Status record** lists the last completed milestone, changed files, commands run, links or paths to captures, measured results, known defects, unavailable checks and the next concrete action. Keep large recordings and raw benchmark dumps out of the Pages artifact.

### GitHub Pages checklist

1. Determine the repository owner, name, default branch and deployment URL from the actual repository. Never hardcode an example account. Use a public repository for the GitHub Free route only when its visibility is authorized.
2. For a project site, set Vite's production base to `/<repository>/`. Use `/` for an account root site or a custom domain served at root. Import assets through Vite or prefix runtime fetches with `import.meta.env.BASE_URL`. Check models, textures, audio, workers, icons and any decoders. Avoid root-relative asset paths and history-based routes.
3. Run install, type check, tests and production build on pull requests. Restrict publishing to authorized default-branch updates or manual dispatch. Use maintained official checkout, Node setup, Pages configuration, artifact upload and deployment actions. Scope Pages write and identity-token permissions to deployment. Publish only `dist/`, with the `github-pages` environment and deployment concurrency control.
4. In repository Settings → Pages, select GitHub Actions as the source when authorized. Confirm the generated site loads over HTTPS at its subpath. Test a direct query-string link before announcing it.
5. Keep the published site well below GitHub Pages' 1 GB site limit. Its documented soft bandwidth limit is 100 GB per month. Monitor demand, compress assets and consider moving large optional downloads if necessary. Avoid promising unlimited traffic.
6. Record the last good commit and retain its exact lockfile. If an authorized release breaks play, redeploy the known-good revision through the workflow, then verify the public route again. Keep save migrations backward-safe where possible.

### Primary references for the builder

- [Patch Oil paint technical notes](https://patch.gg/blendi/oil-paint)
- [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)
- [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html)
- [Vite static deployment guide](https://vite.dev/guide/static-deploy.html#github-pages)
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- [GitHub Pages custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)

## 13. Final acceptance

A new visitor can follow a link without an account, understand where to go, ride from an autumn oak to a busy village, explore side trails, stop and sit, see the same valley under snow, and share its seed. A returning player can continue safely. The painting remains convincing while moving, the bicycle feels controllable, and the valley stays recognizable as the year turns.

When reporting progress, lead with what the player can actually do. Include how to run it, the controls added, the evidence collected and any limitations. Keep planned features separate from working features.
