const fs = require('node:fs');
const path = require('node:path');

// Publish only the offline studio. World needs its own server.
const output = path.join(__dirname, 'dist', 'studio');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
for (const name of ['index.html', 'meadow.js', 'fieldwork-core.js', 'presets.jpg', 'preview.jpg']) {
  fs.copyFileSync(path.join(__dirname, name), path.join(output, name));
}
fs.writeFileSync(path.join(output, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n');
