# Fieldwork · Living Worlds

The first milestone is one small landscape you can sculpt, plant, weather and take into a game. Each release below is a target. Grove is the experimental workspace for these changes. The existing studio keeps its v2 scene contract.

| Target | Work | Ready when |
| --- | --- | --- |
| 2.2 · Weather | AllWeatherJS presets, wind direction, fog and precipitation | One weather state drives vegetation, water and sky. Test reduced motion, phone performance and weather transitions. |
| 2.3 · Forests | Seeded pine placement, clearings, rocks and mixed species | A given seed and paint mask produce the same transforms on reload and export. Check slope and water exclusions. |
| 2.4 · Painting | Raise, lower, smooth, flatten, biome layers and undo | A saved project reopens exactly. Terrain, heightmap, scatter and GLB agree in engine import tests. |
| 2.5 · Exploration | First-person traversal and streamed chunks | Bound memory on long walks, match borders and preserve edits on return. |
| 2.6 · Biomes | Nine Grove biome presets: Jungle, Cherry Grove, Plains, Savanna, Snowy Tundra, Swamp, Void-Ink Iridescent, Sunstone Copper-Gold and Glacier-Glass Periwinkle | Switching biome restyles ground, grass material, flora mix, rock and sand tones consistently; borders blend smoothly. Default seed 42 and old `grove-1` saves stay unchanged; biome round-trips through share links, saves and export metadata. **Delivered** — 5 Node biome tests and `test_biomes.py` cover it. |
| 3.0 · Editor and SDK | Stable project schema, camera tracks and engine adapters | Publish migration tests, examples, compatibility matrix and measured budgets before tagging. |

## Grove editor status

Grove is the living test bed for the roadmap. The 2.4 painting foundation is now in place:

- **Terrain**: sparse 0.25 m heightfield with 4 m streaming chunks beyond the original 20 m core; time-based, interpolated strokes; immutable-snapshot Smooth; Flatten; Erode; Expand Land; configurable slope limit; stable raycast targeting; per-stroke undo/redo; dirty-chunk mesh updates and skirts.
- **Living ecosystems (2.3)**: seed-deterministic mixed pines, deciduous trees, birch, bushes, rocks, tall grass, wildflowers and sandy beaches with slope/water exclusion, growth animation and wind.
- **People**: original low-poly islanders with click/drag placement, density, remove mode, clear, optional initial population, procedural walk/idle/rest/social states, terrain following, water/obstacle avoidance, separation, relocation on terrain edits and project persistence.
- **Weather (2.2)**: AllWeatherJS presets and wind bearing drive vegetation, water, lighting and precipitation.
- **Biomes (2.6)**: nine shared biome presets in zero-dependency `fieldwork-biomes.js` — six realistic grass palettes (Jungle `#59C93C`, Cherry Grove `#B6DB61`, Plains `#91BD59`, Savanna `#BFB755`, Snowy Tundra `#80B497`, Swamp `#6A7039`) and three magical materials (Void-Ink Iridescent with Fresnel cyan/violet/magenta + cursor/islander emissive ripple, Sunstone Copper-Gold metalness 0.82 / roughness 0.25 with metal reeds and faceted succulents, Glacier-Glass Periwinkle translucent needles with subsurface rim, 0.2 storm glow and terrain caustics). Species-specific ground geometry and biome-keyed instanced pools, 5×5 splat blending for terrain/foliage tint, ±5% per-instance hue/value jitter, height-scaled wind sway, inspector preset + Apply button, Biome brush (`B`), `?biome=` share links, optional `biomes`/chunk `b`/`settings.biome` save fields and GLB metadata. Studio's `meadow()` renderer accepts the same presets through the shared module.
- **Editor and export**: floating tool palette, contextual brush settings, collapsible inspector, cinematic preview, keyboard shortcuts, responsive mobile layout; `grove-1` project JSON (core arrays preserved), R16 core tile, Pines CSV, static OBJ and complete static GLB with optional people; clean postcard PNG and 2–12 s WebM clips at the current view or fixed 16:9, 9:16 and 1:1 sizes. Metadata distinguishes static geometry from runtime animation/simulation.

The Godot 4 helper checks pine roots against the 20 m core heightmap; expanded worlds export their full geometry in GLB/OBJ and their chunk data in JSON.

## Next targets

- **2.5 Exploration**: first-person traversal and streamed chunks, memory bounds on long walks, matching borders and edit preservation on return.
- **3.0 Editor and SDK**: stable project schema, camera tracks and engine adapters; publish migration tests, examples, compatibility matrix and measured budgets before tagging.
- Grove polish: more biome palettes and flora variants, per-biome ambient particles (falling cherry petals, drifting void motes), shared water/terrain interaction, islander schedules and a Godot/Unity import fixture for GLB.
