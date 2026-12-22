# Fieldwork · Living Worlds

The first milestone is one small landscape you can sculpt, plant, weather and take into a game. Each release below is a target. Grove is the experimental workspace for these changes. The existing studio keeps its v2 scene contract.

| Target | Work | Ready when |
| --- | --- | --- |
| 2.2 · Weather | AllWeatherJS presets, wind direction, fog and precipitation | One weather state drives vegetation, water and sky. Test reduced motion, phone performance and weather transitions. |
| 2.3 · Forests | Seeded pine placement, clearings, rocks and mixed species | A given seed and paint mask produce the same transforms on reload and export. Check slope and water exclusions. |
| 2.4 · Painting | Raise, lower, smooth, flatten, biome layers and undo | A saved project reopens exactly. Terrain, heightmap, scatter and GLB agree in engine import tests. |
| 2.5 · Exploration | First-person traversal and streamed chunks | Bound memory on long walks, match borders and preserve edits on return. |
| 3.0 · Editor and SDK | Stable project schema, camera tracks and engine adapters | Publish migration tests, examples, compatibility matrix and measured budgets before tagging. |

## First preview

Use Grove for terrain elevation and pine masks, local weather previews, project JSON and static OBJ geometry. Start with a rainy pond, lift a shoreline and plant a ridge. Export the same scene twice and compare the geometry. Keep animation separate from static assets.

Grove now exports 513 × 513 R16 terrain and pine transforms. The Godot 4 test checks root placement against the original JSON grid. Flatten locks a stroke to its starting elevation.

Next, add mixed species, slope exclusions and a GLB round trip. Keep the experimental project format separate while validating compatibility.
