const fs = require('node:fs');
const path = require('node:path');

// Publish only the offline studio. World needs its own server.
const output = path.join(__dirname, 'dist', 'studio');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
fs.mkdirSync(path.join(output, 'world/vendor'), { recursive: true });
fs.mkdirSync(path.join(output, 'grove'), { recursive: true });
fs.mkdirSync(path.join(output, 'docs', 'grove'), { recursive: true });
for (const name of ['gallery.html', 'grove.html', 'grove.js', 'grove-weather.js', 'world/vendor/three.module.min.js', 'index.html', 'meadow.js', 'fieldwork-core.js', 'fieldwork-biomes.js', 'fieldwork-clip.js', 'fieldwork-theme.js', 'fieldwork-ui.css', 'fieldwork-ui.js', 'presets.jpg', 'preview.jpg']) {
  fs.copyFileSync(path.join(__dirname, name), path.join(output, name));
}
for (const name of ['package.json', 'world.js', 'biomes.js', 'walk.js', 'daylight.js', 'ecosystem.js', 'people.js', 'meshes.js', 'export.js']) {
  fs.copyFileSync(path.join(__dirname, 'grove', name), path.join(output, 'grove', name));
}
for (const name of ['template-pine-coast.jpg', 'template-rain-ridge.jpg', 'template-storm-watch.jpg', 'template-snowfall-hollow.jpg', 'moment-cherry-golden.jpg', 'moment-void-night.jpg', 'moment-sunstone-dusk.jpg', 'moment-glacier-dawn.jpg']) {
  fs.copyFileSync(path.join(__dirname, 'docs', 'grove', name), path.join(output, 'docs', 'grove', name));
}
fs.writeFileSync(path.join(output, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n');
