# Painted Valley build review

The prototype from milestones 01–08 remains the foundation. The following work extends it on the feature branch. The Enchanted Countryside additions use procedural Three.js geometry, canvas textures and shaders alongside the existing GLB vegetation.

## The Silver Current · iterations 17–24

Press **M** or tap **Map**. Select a district, then choose **Harbor**. At the pier press **E** or tap **Board**. Hold **W** to follow the river, **S** to reverse, **A/D** to steer across the main channel and **Space** to brake. Touch players can use the stick and Brake. At a named stop press **E** or tap **Land**. The bicycle travels to the landing. The route is a continuous circuit through all seven districts. The side canals and the back of the lake are scenery outside the steering lane.

For a sky crossing, walk inland from the pier to the brass rings and press **E**, or choose **Sky bridge** directly from the map. Walk or hold **Shift** to run to the island. Press **E** or tap **Descend** anywhere on the crossing or island to return to the quay. No seals are needed for the bridges. The two seal rewards still offer instant travel. If you reload during a boat or sky trip, you resume on foot at the last harbor.

| District | Harbor | Floating destination |
| --- | --- | --- |
| Painted Valley | Willow Quay | Moonfall |
| Rimehold | Frosthook | Cloud Spires |
| Saffron Reach | Amber Caravan | Sun Observatory |
| Jade Stair | Rainmill | Rain Pavilion |
| Rosewake | Petal Fair | Sky Village |
| Lumen Fen | Glowreed | Garden of Stars |
| Cinderfall | Kiln Wharf | Star Willow |

- **17** adds stepped cliffs, warped ravines, cracked soil and walkable stone passages. The generator leaves room for the existing district roads.
- **18** adds the river, lake basin, canals, six road crossings, seven piers and a steerable skiff. The painted water uses sky and pigment reflections.
- **19** adds harbors with regional roof shapes, produce stalls, small fields and residents with daytime routines.
- **20** connects seven sky destinations with suspended paths. Small crystal satellites drift overhead as scenery. Look up at night for the boat constellation and occasional meteor.
- **21** adds one memory stone in a vaulted passage behind each market. Walk near the crystal to read it. The district map keeps the text and tally by seed. Shared previews do not overwrite discoveries.
- **22** adds flocks of cranes and shoals of jumping fish. They reverse course in autumn and react to an approaching player.
- **23** adds rowing, a travel chart, panniers and a brake light.
- **24** adds moving shafts of sunlight, passing river squalls, and wind, rain and rowing sounds. Listen with ambience enabled.

The additions use generated Three.js geometry and the existing paint materials. The main geometry and collision coordinates live together in `src/voyage/basin.ts`. Use `src/voyage/ports.ts` to replace the market or waterfront models and `src/voyage/sky.ts` to adjust landings. Run `npm run typecheck`, `npm test -- --maxWorkers=1` and `VITE_BASE_PATH=/Dream/ npm run build` before publishing.

## District routes · iteration 16

Use **M → Travel** with seed 2718. The map and road surface use the same bends as the collision and terrain tests. The compass points along the approach when you are near it. The distance is still measured straight to the seal. Keep the bicycle on the painted trail through the curved sections.

- **Painted Valley** has a working orrery. Watch its moons from the waterfall.
- **Rimehold** descends through blue ice vaults. Look for a ray gliding between the spires.
- **Saffron Reach** starts high in the dunes and runs through a fossil skeleton. Watch the eclipse above the gate.
- **Jade Stair** climbs a stone path through bamboo and hanging lanterns. Look for the koi over the temple.
- **Rosewake** passes under a canopy of blossom trees. Floating lanterns rise as you approach the seal.
- **Lumen Fen** follows a painted wooden path between glowing mushrooms and rippling shallows. The harp carries moving pearls.
- **Cinderfall** winds between vents and ember fields. Fragments of the caldera orbit the beacon.

These effects use the world clock. Lighting changes gradually at district borders and keeps the current time of day. The fen surface and hot fissures are visual treatments on traversable terrain. No new assets, downloads or save format changes are required.

## Seven Districts · iterations 13–15

The world now spans 1,536 × 1,536 metres. The original village, roads and saves stay in the central district. Six outer districts share a circular road 536 metres from the centre. The border highlands frame the playable area.

Press **M** or tap **Map** to pause and open the north-up map. Select a name and choose **Mark seal** for a compass bearing and straight-line distance. **Travel** brings the bicycle and keeps the current riding mode. Travel is available from the start. Ride or walk across the golden circle to earn its seal. Each seed keeps its own progress in this browser. A shared preview only saves discoveries when you choose to keep it.

| District | Landscape | Monument |
| --- | --- | --- |
| Painted Valley | River meadows | Moonfall Orrery above the falls, with the seal at Moon Gate |
| Rimehold | Glacial ridges | Cathedral of Ice |
| Saffron Reach | Sandstone and dunes | Gate of Two Suns |
| Jade Stair | Bamboo terraces | Temple of Rain |
| Rosewake | Flowering hills | The First Bough |
| Lumen Fen | Luminous mushroom hollows | Harp of Echoes |
| Cinderfall | Volcanic basalt | Beacon of Embers |

- **13** adds a masked keeper near each seal. They patrol by day and gather by their rings after dusk. Approach or ring **F** on the bicycle to see a lantern salute and nearby wildlife react.
- **14** adds the districts, map, seals and two island routes. Collect the Saffron Reach or Lumen Fen seal, then select that district on the map to visit the Sun Observatory or Garden of Stars. Travel to any ground district to descend.
- **15** splits the ground into 64 patches, batches distant groves and adjusts render resolution after sustained slow frames on hardware WebGL. The map supports touch and keyboard navigation.

The new models are procedural. For replacement models, use the anchors in `src/districts/atlas.ts` and the local coordinates in `src/districts/monuments.ts`. For each outer monument, the base sits at elevation 23 m and local +Z faces the ring road. Update collision footprints with the models.

## Try the ride

Use Node 22 or newer. Run `npm install` and `npm run dev`. Open the local URL printed by Vite.

1. Start with seed **2718**. Press **Enter**, then **B** at Lantern Oak. Steer with **A/D**, pedal with **W**, brake with **Space**, ring with **F** and park with **B**. On touchscreens use the stick and hold Brake.
2. Follow the trail across Stonebow Bridge. At Mill Green, look for the hanging bread and apple signs. Dismount and use **E** by a bench. Walk with **WASD** and run with **Shift**.
3. Open **Menu → Views**. Compare Market Corner with Ridge Night. Return to the traveler to recover the original season, weather and time. Use **H** for an unobstructed view.
4. For a shared seed, expand **Preview** to keep the valley or go back to a previous save if one exists.

## Enchanted Countryside · Dreamlike Fantasy

Open **Menu → Views** on seed **2718** and choose **Moonfall** for an overview. **Star Willow** shows the garden at dusk, **Moon Gate** looks through the arch in autumn, and **Sky Village** shows the floating roofs in winter. Select **Follow traveler** to restore the previous weather, season and time. The camera moves independently of the traveler. For a walk through Sky Village, select Rosewake and choose **Sky bridge** on the map.

| Art iteration | What to look for |
| --- | --- |
| 5 | Flower clusters, spotted mushrooms, branching crystals, moss, berry bushes and star willows with hanging lights and dappled shade. |
| 6 | Tiled turrets, hanging porch lights, a windmill finial, lanterns along bridge parapets and suspended settlements. |
| 7 | Stags and foxes that react to an approaching traveler, koi circling above water, floating jellyfish and evening fireflies. |
| 8 | Moonfall pours into the river west of the crossing. Follow the southern bank to a ruined arch. Approach the center to raise its crystal. The gates, willows and falls have arrival cues. |
| 9 | A ringed planet, glowing currents, seasonal foliage, snow highlights, mist, wind and waterfall sound. Graphics quality adjusts the viewing distance of small props and animals and the number of particles. |

The new modules live in `src/dream/`. The seeded layout reserves space for trees, gate posts and wildlife before rendering. Passages stay open. Discoveries are proximity effects and can be repeated. They add no fields to saved games.

Run `npm run typecheck`, `VITE_BASE_PATH=/Dream/ npm run build` and `npm test -- --maxWorkers=1`. The tests in `tests/dream.test.ts` cover landmark placement, arch clearance, determinism, seasonal and quality changes and removing the scene. For manual review, ride from Lantern Oak to the bridge, try the four views, return to the traveler and approach an arch with ambience enabled.

## Art iterations 10–12

Use seed **2718** to compare **Menu → Views → Lantern Court** with **Market Corner**. The first looks toward the bakery at dusk and the second looks across the fountain toward the windmill. Visit **Bridge Deck** for river plants and **Forest Floor** for the woodland. Choose **Follow traveler** to resume the ride.

| Iteration | Changes and checks |
| --- | --- |
| 10 | Balanced and High apply a directional brush pass after the world renders. Low skips the screen copy. Terrain shadows use a wider filter, and backlit hills pick up more haze. The existing season palettes are unchanged. |
| 11 | Young trees grow in pockets at Copper Wood and Northlight Ridge. Instanced flower drifts, ferns and rushes respond to wind, contact and snow. Lower quality shortens the visible range and draws fewer plants. |
| 12 | Check the courtyard paving, raised flower beds, lamps, bunting, porch roofs, glazed jars, bakery shelves and varied cottage rooflines. Counters and raised beds have collision shapes. Building interiors remain outside the playable area. |

The procedural additions require no asset downloads beyond the existing vegetation. The new `tests/countryside.test.ts` checks rendering resources, ground cover placement, garden collisions and clear aisles. Use the commands above for the full suite. Verify frame rates and memory on actual phones or integrated graphics before raising quality defaults.

## Earlier prototype implementation passes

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

## Earlier prototype verification

Run `npm run typecheck`, `npm test` and `VITE_BASE_PATH=/Dream/ npm run build` in a POSIX shell. For PowerShell, set `$env:VITE_BASE_PATH="/Dream/"` before the build.

- TypeScript and production build passed. All 24 tests passed across five files.
- The opening ride test uses the engine at 60 simulation steps per second, steering with analog inputs on seeds 2718, 0, 1, 73021 and 4294967295. Each crossed the bridge and finished within 1.4 m of the route endpoint. The pedal contact test samples 64 crank angles.
- A separate local sweep checked 305 generated layouts, including those five seeds and 300 seeds of the form 97i + 13 starting at i = 0. No validation issues were reported. The maximum sampled main road grade was about 8.9%. These checks sample route centerlines. The five simulated rides cover only the opening route.
- Chromium with software WebGL loaded the production build under /Dream/. Checks covered mounting and parking across four seasons, all six scenic cameras and touch controls at 390 × 844 and 844 × 390. The mobile test tapped Ride, Brake, Bell and Dismount. No page, shader or HTTP errors were recorded in these runs.

## Remaining review

- Check frame times and battery use on physical phones and integrated graphics. Software WebGL and emulated touch do not establish hardware performance.
- Play the longer loop in both directions and inspect seams, roadside collisions and vegetation transitions. Meadow tiles reduce rendering work but the valley is still built in memory.
- The style uses layered painted textures and stylized geometry. Close-up foliage, contact shadows and character clothing need further art review against the visual references.
- Review the branch before merging. After merging into `main`, check the GitHub Pages deployment run and verify the public build.
