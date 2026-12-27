#!/usr/bin/env node
/*
 * Fieldwork CLI — build, validate and preview procedural field scenes.
 * No dependencies. Run `fieldwork --help`.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const core = require('../fieldwork-core.js');

const ROOT = path.resolve(__dirname, '..');
const FORMATS = ['instances', 'gltf', 'glb', 'obj', 'ply', 'json', 'wind', 'html'];

// Runtime integration packs, copied by `fieldwork pack <engine>`.
const ENGINES = {
  unity: {
    label: 'Unity (C# component + HLSL shader)',
    files: ['FieldworkWind.cs', 'FieldworkGrass.shader', 'README.md']
  },
  godot: {
    label: 'Godot 4 (GDScript node + spatial shader)',
    files: ['fieldwork_wind.gd', 'fieldwork_grass.gdshader', 'README.md']
  },
  unreal: {
    label: 'Unreal Engine 5 (HLSL material function)',
    files: ['FieldworkWind.usf', 'README.md']
  },
  three: {
    label: 'three.js (ES module material patcher + demo)',
    files: ['fieldwork-wind.js', 'index.html', 'README.md', 'package.json']
  },
  blender: {
    label: 'Blender (glTF import helper)',
    files: ['import_fieldwork.py', 'README.md']
  }
};

function parseArgs(argv) {
  const flags = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const body = arg.slice(2);
      const eq = body.indexOf('=');
      if (eq !== -1) {
        flags[body.slice(0, eq)] = body.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('-')) {
        flags[body] = argv[++i];
      } else {
        flags[body] = true;
      }
    } else if (arg.startsWith('-') && arg.length > 1) {
      flags[arg.slice(1)] = true;
    } else {
      flags._.push(arg);
    }
  }
  return flags;
}

function readScene(name) {
  if (!name) return core.presetScene('morning-meadow');
  const file = path.resolve(String(name));
  if (fs.existsSync(file)) {
    let parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (parsed && parsed.scene && !parsed.flora && !parsed.mode) parsed = parsed.scene;
    return core.normalizeScene(parsed).scene;
  }
  const preset = core.findPreset(name);
  if (preset) return core.normalizeScene(preset.scene).scene;
  throw new Error('Unknown scene file or preset: ' + name);
}

function applyOverrides(scene, flags) {
  const patch = { ...scene, terrain: { ...scene.terrain } };
  if (flags.flora !== undefined) patch.flora = flags.flora;
  if (flags.seed !== undefined) patch.seed = flags.seed;
  if (flags.wind !== undefined) patch.wind = flags.wind;
  if (flags.density !== undefined) patch.density = flags.density;
  if (flags.height !== undefined) patch.height = flags.height;
  if (flags.hills !== undefined) patch.terrain.hills = flags.hills;
  if (flags.roughness !== undefined) patch.terrain.roughness = flags.roughness;
  if (flags.rough !== undefined) patch.terrain.roughness = flags.rough;
  if (flags.light !== undefined) patch.light = flags.light;
  if (flags.sun !== undefined) patch.sun = flags.sun;
  if (flags.water !== undefined) patch.water = flags.water;
  if (flags.fall !== undefined) patch.fall = flags.fall;
  if (flags.time !== undefined) patch.time = flags.time;
  if (flags.name !== undefined) patch.name = flags.name;
  return core.normalizeScene(patch).scene;
}

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  const size = typeof data === 'string' ? Buffer.byteLength(data) : data.length;
  const relative = path.relative(process.cwd(), file);
  const label = relative.startsWith('..') ? file : relative;
  console.log('  ' + label + '  ' + (size / 1024).toFixed(1) + ' KB');
}

function parseFormats(value) {
  const list = String(value || 'gltf,glb,obj,ply,json,wind')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  if (list.includes('all')) return FORMATS.slice();
  const unknown = list.filter((entry) => !FORMATS.includes(entry));
  if (unknown.length) throw new Error('Unknown format: ' + unknown.join(', ') + '. Use ' + FORMATS.join(', ') + '.');
  return list;
}

function commandBuild(flags) {
  const input = flags.scene || flags._[1] || flags._[0] || 'morning-meadow';
  const scene = applyOverrides(readScene(input), flags);
  const formats = parseFormats(flags.format);
  const out = path.resolve(String(flags.out || 'dist'));
  const frames = Number(flags.frames || 0);
  const options = {
    blades: flags.blades,
    segments: flags.segments,
    aspect: flags.aspect,
    time: flags.time,
    frames,
    fps: flags.fps,
    duration: flags.duration,
    ground: !flags['no-ground'], tileSize: flags['tile-size']
  };
  const slug = core.slugify(flags.name || scene.name);

  console.log('Fieldwork ' + core.VERSION + ' — ' + scene.name);
  if (formats.includes('instances')) {
    write(path.join(out, slug + '.instances.glb'), core.buildInstancedGLB(scene, options));
  }
  const baked = formats.some(f => ['glb', 'gltf', 'obj', 'ply'].includes(f))
    ? core.bakeScene(scene, options) : null;
  if (baked) console.log('  flora ' + scene.flora + ' · seed ' + scene.seed + ' · ' + baked.meta.blades + ' blades · '
    + baked.meta.vertices + ' vertices · ' + Math.round(baked.meta.triangles) + ' triangles'
    + (baked.meta.frames ? ' · ' + baked.meta.frames + ' frames' : ''));

  if (formats.includes('gltf')) {
    write(path.join(out, slug + '.gltf'), JSON.stringify(core.buildGLTF(baked), null, 1));
  }
  if (formats.includes('glb')) {
    write(path.join(out, slug + '.glb'), core.buildGLB(baked));
  }
  if (formats.includes('obj')) {
    write(path.join(out, slug + '.obj'), core.buildOBJ(baked));
  }
  if (formats.includes('ply')) {
    write(path.join(out, slug + '.ply'), core.buildPLY(baked));
  }
  if (formats.includes('json')) {
    write(path.join(out, 'scene.json'), core.buildSceneJSON(scene));
  }
  if (formats.includes('wind')) {
    write(path.join(out, 'wind.json'), core.buildWindJSON(scene, {
      frames: flags['wind-frames'] || 60,
      duration: flags.duration || 2
    }));
  }
  if (formats.includes('html')) {
    const renderer = fs.readFileSync(path.join(ROOT, 'meadow.js'), 'utf8');
    write(path.join(out, 'index.html'), core.buildStandaloneHTML(scene, {
      rendererSource: renderer,
      time: flags.time
    }));
  }

  console.log('Done. Import the glTF/GLB in Godot, Blender, Unity, Unreal, three.js or Babylon.js.');
}

function commandNew(flags) {
  const input = flags.preset || flags._[1] || 'morning-meadow';
  const scene = applyOverrides(readScene(input), flags);
  const slug = core.slugify(scene.name);
  const out = path.resolve(String(flags.out || slug + '.json'));
  write(out, core.buildSceneJSON(scene));
  console.log('Edit the JSON or open the studio, then run: fieldwork build ' + path.basename(out));
}

function commandValidate(flags) {
  const input = flags._[1] || flags.scene;
  if (!input) throw new Error('Usage: fieldwork validate <scene.json>');
  const file = path.resolve(input);
  if (!fs.existsSync(file)) throw new Error('No such file: ' + file);
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    console.error('Invalid JSON: ' + error.message);
    process.exitCode = 1;
    return;
  }
  const result = core.validateScene(parsed.scene || parsed);
  console.log(JSON.stringify(result.scene, null, 2));
  for (const warning of result.warnings) console.warn('warning: ' + warning);
  if (!result.ok) process.exitCode = 1;
  else console.log('\nScene is valid. Build it with: fieldwork build ' + path.basename(file));
}

function commandList(flags) {
  if (flags.json) {
    console.log(JSON.stringify({
      version: core.VERSION,
      flora: core.FLORA_ORDER,
      lighting: core.LIGHT_ORDER,
      presets: core.PRESETS
    }, null, 2));
    return;
  }
  console.log('Presets');
  for (const preset of core.PRESETS) {
    console.log('  ' + preset.slug.padEnd(18) + preset.name);
  }
  console.log('\nFlora     ' + core.FLORA_ORDER.join(', '));
  console.log('Lighting  ' + core.LIGHT_ORDER.join(', '));
  console.log('\nBuild one with: fieldwork build lavender-dusk --out dist');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.obj': 'text/plain; charset=utf-8',
  '.ply': 'application/octet-stream',
  '.md': 'text/markdown; charset=utf-8'
};

function commandServe(flags) {
  const port = Number(flags.port || 8080);
  const host = String(flags.host || '127.0.0.1');
  const server = http.createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400);
      response.end('Bad request');
      return;
    }
    let file = path.join(ROOT, pathname);
    if (!file.startsWith(ROOT)) {
      response.writeHead(403);
      response.end('Forbidden');
      return;
    }
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    fs.readFile(file, (error, data) => {
      if (error) {
        response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        response.end('Not found: ' + pathname);
        return;
      }
      response.writeHead(200, {
        'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'cache-control': 'no-store'
      });
      response.end(data);
    });
  });
  server.listen(port, host, () => {
    console.log('Fieldwork studio: http://' + host + ':' + port + '/');
    console.log('Press Ctrl+C to stop.');
  });
}

function commandInfo() {
  console.log('Fieldwork ' + core.VERSION);
  console.log('  Node        ' + process.version);
  console.log('  Presets     ' + core.PRESETS.length);
  console.log('  Flora       ' + core.FLORA_ORDER.join(', '));
  console.log('  Lighting    ' + core.LIGHT_ORDER.join(', '));
  console.log('  Formats     ' + FORMATS.join(', '));
  console.log('  Engines     ' + Object.keys(ENGINES).join(', '));
  console.log('  Dependencies none');
}

function commandEngines() {
  console.log('Runtime packs (fieldwork pack <engine> [--out <dir>] [--preset <name>])');
  for (const [name, engine] of Object.entries(ENGINES)) {
    console.log('  ' + name.padEnd(9) + engine.label);
    console.log('  ' + ' '.repeat(9) + 'files: ' + engine.files.join(', '));
  }
  console.log('\nEach pack also gets scene.json and wind.json for the chosen preset.');
  console.log('Docs: engines/README.md');
}

function commandPack(flags) {
  const name = flags._[1] || flags.engine;
  if (!name) {
    console.log('Usage: fieldwork pack <engine> [--out <dir>] [--preset <name>]');
    console.log('Engines: ' + Object.keys(ENGINES).join(', '));
    return;
  }
  const engine = ENGINES[String(name).toLowerCase()];
  if (!engine) throw new Error('Unknown engine "' + name + '". Use ' + Object.keys(ENGINES).join(', ') + '.');
  const key = String(name).toLowerCase();
  const out = path.resolve(String(flags.out || path.join('packs', key)));
  const scene = applyOverrides(readScene(flags.preset || flags._[2] || 'quiet-pond'), flags);
  const source = path.join(ROOT, 'engines', key);

  fs.mkdirSync(out, { recursive: true });
  for (const file of engine.files) {
    const from = path.join(source, file);
    if (!fs.existsSync(from)) throw new Error('Missing pack file: ' + from);
    fs.copyFileSync(from, path.join(out, file));
  }
  write(path.join(out, 'scene.json'), core.buildSceneJSON(scene));
  write(path.join(out, 'wind.json'), core.buildWindJSON(scene, { frames: 60, duration: 2 }));

  console.log('Packed ' + engine.label + ' into ' + path.relative(process.cwd(), out) + '/');
  console.log('Next: follow the README in that folder.');
}

function help() {
  console.log(`Fieldwork ${core.VERSION} — procedural 3D fields for any engine.

Usage
  fieldwork build <preset|scene.json> [options]
  fieldwork new [preset] [options]
  fieldwork validate <scene.json>
  fieldwork list [--json]
  fieldwork engines
  fieldwork pack <engine> [--out <dir>] [--preset <name>]
  fieldwork serve [--port 8080] [--host 127.0.0.1]
  fieldwork info

Build options
  --out <dir>          Output directory (default: dist)
  --tile-size <m>      Instance tile width, 2-32 metres (default: 8)
  --format <list>      instances,gltf,glb,obj,ply,json,wind,html or all (default: gltf,glb,obj,ply,json,wind)
  --blades <n>         Blade count (default: 12000, or 2000 with --frames)
  --segments <n>       Blade segments, 1-8 (default: 4)
  --aspect <n>         Composition aspect (default: 1.7778)
  --time <seconds>     Bake time (default: scene time)
  --frames <n>         Bake an animated glTF with n morph frames (default: 0)
  --fps <n>            Animation sampling rate (default: 12)
  --duration <n>       Animation duration in seconds (default: 2)
  --no-ground          Omit the terrain mesh
  --flora <name>       grass, wheat, lavender, reeds, fern, wildflowers
  --seed <n>           Integer seed, 1-99999
  --wind <n>           0-2
  --density <n>        0.2-1
  --height <n>         0.5-1.5
  --hills <n>          0-2
  --roughness <n>      0-2
  --light <name>       morning, noon, golden, dawn, dusk, night, storm
  --sun <n>            Sun height, 0.3-0.95
  --water <n>          Pond fill, 0-1
  --fall <n>           Waterfall, 0-1
  --name <text>        Scene name

Examples
  fieldwork build lavender-dusk --out dist
  fieldwork build morning-meadow --format gltf,glb --blades 20000
  fieldwork build my-scene.json --format html
  fieldwork build moonlit-field --frames 24 --duration 2 --out moonlit
  fieldwork new reed-marsh --wind 0.9 --out reed.json
  fieldwork pack unity --preset mountain-falls --out packs/unity
  fieldwork serve`);
}

function main() {
  const flags = parseArgs(process.argv.slice(2));
  const command = flags._[0] || (flags.help || flags.h ? 'help' : 'help');

  try {
    switch (command) {
      case 'build': commandBuild(flags); break;
      case 'new': commandNew(flags); break;
      case 'validate': commandValidate(flags); break;
      case 'list': commandList(flags); break;
      case 'engines': commandEngines(); break;
      case 'pack': commandPack(flags); break;
      case 'serve': commandServe(flags); break;
      case 'info': commandInfo(); break;
      case 'help':
      default: help(); break;
    }
  } catch (error) {
    console.error('error: ' + error.message);
    process.exitCode = 1;
  }
}

main();
