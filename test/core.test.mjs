import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import core from '../fieldwork-core.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const cli = path.join(root, 'bin', 'fieldwork.js');

test('every preset normalizes to a valid, unique scene', () => {
  assert.equal(core.PRESETS.length, 10);
  const slugs = new Set();
  for (const preset of core.PRESETS) {
    assert.ok(!slugs.has(preset.slug), 'duplicate slug ' + preset.slug);
    slugs.add(preset.slug);
    const scene = core.normalizeScene(preset.scene).scene;
    assert.equal(scene.version, 2);
    assert.ok(core.FLORA[scene.flora], 'unknown flora in ' + preset.slug);
    assert.ok(core.LIGHTING[scene.light], 'unknown light in ' + preset.slug);
    assert.ok(scene.seed >= 1 && scene.seed <= 99999);
    assert.ok(scene.wind >= 0 && scene.wind <= 2);
    assert.ok(scene.density >= 0.2 && scene.density <= 1);
    assert.ok(scene.height >= 0.5 && scene.height <= 1.5);
    assert.ok(scene.water >= 0 && scene.water <= 1);
    assert.ok(scene.fall >= 0 && scene.fall <= 1);
  }
});

test('the pond carves terrain only when water is set', () => {
  const scene = core.presetScene('quiet-pond');
  assert.equal(scene.water, 0.85);
  const dry = core.terrainHeight(core.POND.x, core.POND.z, scene.seed, scene.terrain, 0);
  const wet = core.terrainHeight(core.POND.x, core.POND.z, scene.seed, scene.terrain, scene.water);
  assert.ok(wet < dry - 0.4, 'pond should be deeper than the surrounding terrain');
  assert.equal(core.pondMask(core.POND.x, core.POND.z), 1);
  assert.equal(core.pondMask(core.POND.x + 20, core.POND.z), 0);
  assert.ok(core.pondLevel(undefined, undefined, scene.seed, scene.terrain, scene.water) > wet);
  const level = core.pondLevel(undefined, undefined, scene.seed, scene.terrain, scene.water);
  const far = core.terrainHeight(8, 18, scene.seed, scene.terrain, scene.water);
  assert.ok(far > level, 'shore terrain should sit above the pond level');

  const falls = core.presetScene('mountain-falls');
  assert.equal(falls.water, 0.92);
  assert.equal(falls.fall, 0.9);
  const lifted = core.terrainHeight(core.POND.x, core.cliffLine(core.POND.x) + 0.6, falls.seed, falls.terrain, falls.water, falls.fall);
  const flat = core.terrainHeight(core.POND.x, core.cliffLine(core.POND.x) + 0.6, falls.seed, falls.terrain, falls.water, 0);
  assert.ok(lifted > flat + 0.5, 'the waterfall escarpment should rise above the field');
  assert.ok(core.streamMask(core.POND.x, core.cliffLine(core.POND.x) + 1.5) > 0);
  assert.equal(core.streamMask(core.POND.x + 6, core.cliffLine(core.POND.x) + 1.5), 0);

  const legacy = core.normalizeScene(['grass', 12345, 0.5, 0.92, 1.02, 0, 0.85]).scene;
  assert.equal(legacy.water, 0.85);
  assert.equal(legacy.fall, 0);
  const legacyFall = core.normalizeScene(['grass', 2025, 0.6, 0.9, 1, 0, 0.92, 0.9]).scene;
  assert.equal(legacyFall.water, 0.92);
  assert.equal(legacyFall.fall, 0.9);
  const old = core.normalizeScene(['lavender', 18, 0.45, 0.94, 1.16, 2]).scene;
  assert.equal(old.water, 0);
  assert.equal(old.fall, 0);
  const clamped = core.normalizeScene({ water: 4, fall: -3 }).scene;
  assert.equal(clamped.water, 1);
  assert.equal(clamped.fall, 0);
});

test('legacy arrays and aliases keep old links working', () => {
  const legacy = core.normalizeScene(['lavender', 18, 0.45, 0.94, 1.16, 2]).scene;
  assert.equal(legacy.flora, 'lavender');
  assert.equal(legacy.light, 'dusk');
  assert.equal(legacy.time, 2);
  assert.equal(legacy.terrain.hills, 1);

  const aliased = core.normalizeScene({ mode: 'wheat', seed: '71', light: 'golden', rough: '1.4' }).scene;
  assert.equal(aliased.flora, 'wheat');
  assert.equal(aliased.seed, 71);
  assert.equal(aliased.terrain.roughness, 1.4);

  const clamped = core.normalizeScene({ seed: 999999, wind: 9, density: 0, height: 4 }).scene;
  assert.equal(clamped.seed, 99999);
  assert.equal(clamped.wind, 2);
  assert.equal(clamped.density, 0.2);
  assert.equal(clamped.height, 1.5);

  const unknown = core.normalizeScene({ flora: 'palm', light: 'laser' });
  assert.equal(unknown.scene.flora, 'grass');
  assert.equal(unknown.warnings.length, 2);
});

test('terrain and wind physics are finite and deterministic', () => {
  const scene = core.presetScene('windswept-hills');
  for (let x = -8; x <= 8; x += 2) {
    for (let z = 1; z <= 20; z += 4) {
      assert.ok(Number.isFinite(core.terrainHeight(x, z, scene.seed, scene.terrain)));
    }
  }
  const a = core.windSample(scene, 1.25);
  const b = core.windSample(scene, 1.25);
  assert.deepEqual(a, b);
  assert.ok(Number.isFinite(a.gust));
});

test('bake is deterministic and keeps the requested blade budget', () => {
  const scene = core.presetScene('morning-meadow');
  const one = core.bakeScene(scene, { blades: 500, segments: 4, ground: true });
  const two = core.bakeScene(scene, { blades: 500, segments: 4, ground: true });
  assert.equal(one.meta.blades, 500);
  assert.equal(one.blades.count, 500 * 10);
  assert.equal(core.hashMesh(one.blades), core.hashMesh(two.blades));
  assert.ok(one.ground && one.ground.count > 0);
  assert.equal(one.meta.triangles, (one.blades.indices.length + one.ground.indices.length) / 3);
});

test('OBJ, PLY, glTF and GLB exports contain usable geometry', () => {
  const scene = core.presetScene('golden-wheat');
  const baked = core.bakeScene(scene, { blades: 120, ground: true });
  const obj = core.buildOBJ(baked);
  assert.match(obj, /^# Fieldwork/);
  assert.match(obj, /\nv /);
  assert.match(obj, /\nf \d+\/\/\d+ /);

  const ply = core.buildPLY(baked);
  const header = new TextDecoder().decode(ply.subarray(0, 200));
  assert.match(header, /^ply\nformat binary_little_endian 1\.0/);
  assert.ok(ply.length > baked.meta.vertices * 27);

  const gltf = core.buildGLTF(baked);
  assert.equal(gltf.asset.version, '2.0');
  assert.equal(gltf.meshes[0].primitives.length, 2);
  assert.ok(gltf.accessors.length >= 8);
  const buffer = Buffer.from(gltf.buffers[0].uri.split(',')[1], 'base64');
  assert.equal(buffer.length, gltf.buffers[0].byteLength);

  const glb = core.buildGLB(baked);
  assert.equal(new DataView(glb.buffer).getUint32(0, true), 0x46546c67);
  assert.equal(new DataView(glb.buffer).getUint32(4, true), 2);
});

test('water and waterfall scenes bake pond, stream and waterfall meshes into exports', () => {
  const dry = core.bakeScene(core.presetScene('morning-meadow'), { blades: 60, ground: true });
  assert.equal(dry.water, null);
  assert.equal(dry.stream, null);
  assert.equal(dry.waterfall, null);
  assert.equal(core.buildGLTF(dry).meshes[0].primitives.length, 2);
  assert.equal(core.buildGLTF(dry).materials.length, 1);

  const pond = core.bakeScene(core.presetScene('quiet-pond'), { blades: 60, ground: true });
  assert.ok(pond.water && pond.water.count > 100);
  assert.equal(pond.stream, null);
  assert.equal(pond.waterfall, null);
  assert.equal(pond.meta.water, true);
  const pondDoc = core.buildGLTF(pond);
  assert.equal(pondDoc.meshes[0].primitives.length, 3);
  assert.deepEqual(pondDoc.materials.map((m) => m.name), ['Fieldwork vertex colours', 'Fieldwork water']);
  assert.equal(pondDoc.materials[1].alphaMode, 'BLEND');
  assert.deepEqual(pondDoc.meshes[0].primitives.map((p) => p.material), [0, 0, 1]);

  const falls = core.bakeScene(core.presetScene('mountain-falls'), { blades: 60, ground: true });
  assert.ok(falls.water && falls.stream && falls.waterfall);
  assert.equal(falls.meta.waterfall, true);
  const parts = [falls.blades, falls.ground, falls.water, falls.stream, falls.waterfall];
  assert.equal(falls.meta.vertices, parts.reduce((sum, m) => sum + m.count, 0));
  assert.equal(falls.meta.triangles, parts.reduce((sum, m) => sum + m.indices.length, 0) / 3);
  for (let i = 0; i < falls.water.count; i++) {
    assert.ok(core.pondMask(falls.water.positions[i * 3], falls.water.positions[i * 3 + 2]) > 0);
  }
  const doc = core.buildGLTF(falls);
  assert.equal(doc.meshes[0].primitives.length, 5);
  assert.deepEqual(doc.materials.map((m) => m.name), [
    'Fieldwork vertex colours', 'Fieldwork water', 'Fieldwork stream', 'Fieldwork waterfall'
  ]);
  assert.deepEqual(doc.meshes[0].primitives.map((p) => p.material), [0, 0, 1, 2, 3]);
  assert.ok(doc.meshes[0].primitives.every((p) => p.targets === undefined));
  for (const material of doc.materials.slice(1)) assert.equal(material.alphaMode, 'BLEND');

  const glb = core.buildGLB(falls);
  const jsonLen = new DataView(glb.buffer).getUint32(12, true);
  const glbDoc = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)));
  assert.equal(glbDoc.meshes[0].primitives.length, 5);
  assert.equal(glbDoc.materials.length, 4);

  const obj = core.buildOBJ(falls);
  assert.equal((obj.match(/^v /gm) || []).length, falls.meta.vertices);
  const plyHeader = new TextDecoder().decode(core.buildPLY(falls).subarray(0, 260));
  assert.match(plyHeader, new RegExp('element vertex ' + falls.meta.vertices + '\\n'));

  const animated = core.bakeScene(core.presetScene('mountain-falls'), { blades: 60, frames: 4, ground: true });
  const animDoc = core.buildGLTF(animated);
  assert.deepEqual(animDoc.meshes.map((m) => m.name), ['Mountain falls', 'Ground', 'Water', 'Stream', 'Waterfall']);
  assert.equal(animDoc.nodes.length, 5);
  assert.equal(animDoc.meshes[0].primitives[0].targets.length, 4);
  assert.ok(animDoc.meshes.slice(1).every((m) => m.primitives.length === 1 && !m.primitives[0].targets));
  assert.deepEqual(animDoc.materials.map((m) => m.name), [
    'Fieldwork vertex colours', 'Fieldwork water', 'Fieldwork stream', 'Fieldwork waterfall'
  ]);
  assert.equal(animDoc.animations[0].channels[0].target.node, 0);
  const animGlb = core.buildGLB(animated);
  const animGlbDoc = JSON.parse(new TextDecoder().decode(animGlb.subarray(20, 20 + new DataView(animGlb.buffer).getUint32(12, true))));
  assert.equal(animGlbDoc.meshes.length, 5);
  assert.equal(animGlbDoc.animations.length, 1);
});

test('animated glTF gets one morph target per requested frame', () => {
  const baked = core.bakeScene(core.presetScene('moonlit-field'), {
    blades: 80, frames: 6, duration: 1.5, ground: false
  });
  assert.equal(baked.frames.length, 6);
  const gltf = core.buildGLTF(baked);
  assert.equal(gltf.meshes[0].primitives[0].targets.length, 6);
  assert.equal(gltf.meshes[0].weights.length, 6);
  assert.equal(gltf.animations.length, 1);
  assert.equal(gltf.animations[0].samplers[0].interpolation, 'STEP');
});

test('scene query strings round-trip through the normalizer', () => {
  const scene = core.presetScene('reed-marsh');
  scene.sun = 0.81;
  const query = core.sceneToQuery(scene, 3.5);
  const params = new URLSearchParams(query);
  const parsed = core.normalizeScene({
    flora: params.get('flora'),
    seed: params.get('seed'),
    wind: params.get('wind'),
    density: params.get('density'),
    height: params.get('height'),
    hills: params.get('hills'),
    roughness: params.get('rough'),
    light: params.get('light'),
    sun: params.get('sun'),
    time: params.get('t')
  }).scene;
  const { name, ...actual } = parsed;
  const { name: ignoredName, ...expected } = scene;
  assert.deepEqual(actual, { ...expected, time: 3.5 });
  assert.ok(name.length > 0);
});

test('standalone HTML embeds the renderer and the scene', () => {
  const scene = core.presetScene('fern-hollow');
  const html = core.buildStandaloneHTML(scene, {
    rendererSource: fs.readFileSync(path.join(root, 'meadow.js'), 'utf8'),
    time: 1.5
  });
  assert.match(html, /window\.meadow = function meadow/);
  assert.match(html, /Fern hollow/);
  assert.match(html, /let time=1\.5/);
  assert.doesNotMatch(html, /<button/);
});

test('CLI builds scene, OBJ and scene JSON', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldwork-cli-'));
  try {
    const output = execFileSync(process.execPath, [
      cli, 'build', 'lavender-dusk', '--out', out, '--format', 'obj,json', '--blades', '200'
    ], { encoding: 'utf8' });
    assert.ok(output.startsWith('Fieldwork ' + core.VERSION + ' '));
    assert.ok(fs.statSync(path.join(out, 'lavender-dusk.obj')).size > 1000);
    const scene = JSON.parse(fs.readFileSync(path.join(out, 'scene.json'), 'utf8'));
    assert.equal(scene.flora, 'lavender');
    assert.equal(scene.seed, 18);
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('CLI validates and rejects unknown formats', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'fieldwork-cli-'));
  try {
    const file = path.join(out, 'scene.json');
    fs.writeFileSync(file, core.buildSceneJSON({ flora: 'wheat', seed: 3, wind: 9 }));
    const output = execFileSync(process.execPath, [cli, 'validate', file], { encoding: 'utf8' });
    assert.match(output, /Scene is valid/);
    assert.equal(JSON.parse(output.split('\nScene is valid')[0]).wind, 2);

    assert.throws(() => execFileSync(process.execPath, [
      cli, 'build', 'morning-meadow', '--out', out, '--format', 'stl'
    ], { encoding: 'utf8', stdio: 'pipe' }));
  } finally {
    fs.rmSync(out, { recursive: true, force: true });
  }
});

test('R16 elevations match terrain at corners and interior samples', () => {
  const scene = core.presetScene('quiet-pond');
  const bytes = core.buildHeightmap(scene);
  assert.equal(bytes.length, 513 * 513 * 2);
  const data = new DataView(bytes.buffer);
  for (const [x, z] of [[0,0], [512,512], [125,310], [256,120]]) {
    const h = core.terrainHeight(-14 + x * 28 / 512, 1.05 + z * 24.95 / 512,
      scene.seed, scene.terrain, scene.water, scene.fall);
    assert.equal(data.getUint16(2 * (z * 513 + x), true), Math.round(32768 + h * 2048));
  }
});

test('100k instances share two prototypes with tile-local transforms', () => {
  const bytes = core.buildInstancedGLB({ seed: 42 }, { blades: 100000 });
  assert.ok(bytes.length < 4500000);
  const length = new DataView(bytes.buffer).getUint32(12, true);
  const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  assert.deepEqual(doc.extensionsRequired, ['EXT_mesh_gpu_instancing']);
  assert.equal(doc.meshes.length, 3);
  const groups = doc.nodes.filter(node => node.extensions);
  assert.equal(groups.length, 32);
  let count = 0;
  for (const group of groups) {
    assert.ok(group.mesh === 0 || group.mesh === 1);
    const attrs = group.extensions.EXT_mesh_gpu_instancing.attributes;
    const pos = doc.accessors[attrs.TRANSLATION];
    const view = doc.bufferViews[pos.bufferView];
    const xyz = new Float32Array(bytes.buffer, 28 + length + view.byteOffset, pos.count * 3);
    assert.equal(pos.count, doc.accessors[attrs.ROTATION].count);
    assert.equal(pos.count, doc.accessors[attrs.SCALE].count);
    for (let i = 0; i < xyz.length; i += 3) {
      assert.ok(xyz[i] >= 0 && xyz[i] <= 8 && xyz[i+2] >= 0 && xyz[i+2] <= 8);
      assert.ok(Number.isFinite(xyz[i+1]));
    }
    count += pos.count;
  }
  assert.equal(count, 100000);
});
