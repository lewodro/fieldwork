# Fieldwork · Living Worlds

The first milestone is one small landscape you can sculpt, plant, weather and take into a game. Each release below is a target. Grove is the experimental workspace for these changes. The existing studio keeps its v2 scene contract.

| Target | Work | Ready when |
| --- | --- | --- |
| 2.2 · Weather | AllWeatherJS presets, wind direction, fog and precipitation | One weather state drives vegetation, water and sky. Test reduced motion, phone performance and weather transitions. |
| 2.3 · Forests | Seeded pine placement, clearings, rocks and mixed species | A given seed and paint mask produce the same transforms on reload and export. Check slope and water exclusions. |
| 2.4 · Painting | Raise, lower, smooth, flatten, biome layers and undo | A saved project reopens exactly. Terrain, heightmap, scatter and GLB agree in engine import tests. |
| 2.5 · Exploration | First-person traversal and streamed chunks | Bound memory on long walks, match borders and preserve edits on return. |
| 2.6 · Biomes | Selectable Grove biome palettes beyond the green temperate island: meadow, autumn, sakura, alpine, tropical | Switching biome restyles ground, flora mix, rock and sand tones and weather mood consistently. Default seed 42 and old `grove-1` saves stay unchanged; biome round-trips through share links, saves and export metadata. Check contrast, mobile FPS and engine exports. |
| 3.0 · Editor and SDK | Stable project schema, camera tracks and engine adapters | Publish migration tests, examples, compatibility matrix and measured budgets before tagging. |

## Grove editor status

Grove is the living test bed for the roadmap. The 2.4 painting foundation is now in place:

- **Terrain**: sparse 0.25 m heightfield with 4 m streaming chunks beyond the original 20 m core; time-based, interpolated strokes; immutable-snapshot Smooth; Flatten; Erode; Expand Land; configurable slope limit; stable raycast targeting; per-stroke undo/redo; dirty-chunk mesh updates and skirts.
- **Living ecosystems (2.3)**: seed-deterministic mixed pines, deciduous trees, birch, bushes, rocks, tall grass, wildflowers and sandy beaches with slope/water exclusion, growth animation and wind.
- **People**: original low-poly islanders with click/drag placement, density, remove mode, clear, optional initial population, procedural walk/idle/rest/social states, terrain following, water/obstacle avoidance, separation, relocation on terrain edits and project persistence.
- **Weather (2.2)**: AllWeatherJS presets and wind bearing drive vegetation, water, lighting and precipitation.
- **Editor and export**: floating tool palette, contextual brush settings, collapsible inspector, cinematic preview, keyboard shortcuts, responsive mobile layout; `grove-1` project JSON (core arrays preserved), R16 core tile, Pines CSV, static OBJ and complete static GLB with optional people; clean postcard PNG and 2–12 s WebM clips at the current view or fixed 16:9, 9:16 and 1:1 sizes. Metadata distinguishes static geometry from runtime animation/simulation. Today there is one temperate green biome; selectable biome palettes are the next milestone.

The Godot 4 helper checks pine roots against the 20 m core heightmap; expanded worlds export their full geometry in GLB/OBJ and their chunk data in JSON.

## Next targets

- **2.6 Biomes (next)**: add a pure biome table plus a Grove inspector and URL selector. Keep the default meadow unchanged, then layer autumn, sakura, alpine and tropical palettes over ground tint, flora species and weights, rock/sand colours and weather mood. Persist biome as optional project and share-link metadata with meadow as the fallback for old `grove-1` files; record it in GLB/OBJ export metadata; cover palette contrast, mobile FPS and exports with tests. The default island must stay visually and byte-stable when no biome is selected.
- **2.5 Exploration**: first-person traversal and streamed chunks, memory bounds on long walks, matching borders and edit preservation on return.
- **3.0 Editor and SDK**: stable project schema, camera tracks and engine adapters; publish migration tests, examples, compatibility matrix and measured budgets before tagging.
- Grove polish: more flora variants, shared water/terrain interaction, islander schedules and a Godot/Unity import fixture for GLB.
