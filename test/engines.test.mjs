import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import core from '../fieldwork-core.js';
import {
  hash2, noise2, terrainHeight, windPhase, windGust, bladeBend,
  windUniforms, patchMaterial, updateWind
} from '../engines/three/fieldwork-wind.js';

test('three.js wind math matches the Fieldwork contract', () => {
  for (let i = 0; i < 40; i++) {
    const x = (i - 20) * 0.37;
    const y = i * 0.19 - 2;
    assert.equal(hash2(x, y), core.hash2(x, y));
    assert.equal(noise2(x, y), core.noise2(x, y));
  }
  const terrain = { hills: 1.3, roughness: 0.8 };
  for (const [x, z] of [[0, 4], [-3.2, 9.5], [7.1, 18]]) {
    assert.equal(terrainHeight(x, z, 42, terrain), core.terrainHeight(x, z, 42, terrain));
  }

  const scene = { seed: 18, wind: 0.45 };
  const seed = scene.seed;
  const i = 1234;
  const kx = (i % 317) + seed;
  const ky = Math.floor(i / 317) + seed * 0.163;
  const a = core.hash2(kx - 9.2, ky - 9.2);
  const b = core.hash2(kx + 4.9, ky + 4.9);
  const x = 1.7, z = 6.2, t = 1.25;
  const patch = core.noise2(x * 0.51 + seed, z * 0.8 + seed);

  const phase = x * 1.52 + z * 0.97 - t * (1.65 + 0.63 * scene.wind) + patch * 2.7;
  const gust = Math.sin(phase) + 0.42 * Math.sin(phase * 1.85 + z * 0.5 + t);
  const bend = (b - 0.48) * 0.95 + scene.wind * (
    0.34 + 0.24 * gust + 0.09 * Math.sin(t * 5 + a * 15 + x * 4)
  );

  assert.equal(windPhase(scene, t, x, z, patch), phase);
  assert.equal(windGust(scene, t, x, z, patch), gust);
  assert.equal(bladeBend(scene, t, x, z, a, b, gust), bend);
});

test('patchMaterial injects uniforms and sway while keeping the old hook', () => {
  let previousCalled = false;
  const material = {
    onBeforeCompile() { previousCalled = true; }
  };
  const uniforms = patchMaterial(material, { seed: 7, wind: 1.1 }, { baseY: 0.2, height: 2.4 });
  assert.equal(uniforms.fwWind.value, 1.1);
  assert.equal(uniforms.fwSeed.value, 7);
  assert.equal(uniforms.fwBase.value, 0.2);
  assert.equal(uniforms.fwHeight.value, 2.4);
  assert.equal(material.customProgramCacheKey(), 'fieldwork-wind');

  const shader = { uniforms: {}, vertexShader: 'void main(){\n#include <begin_vertex>\n}' };
  material.onBeforeCompile(shader, {});
  assert.equal(previousCalled, true);
  assert.equal(shader.uniforms.fwTime, uniforms.fwTime);
  assert.match(shader.vertexShader, /uniform float fwWind;/);
  assert.match(shader.vertexShader, /fwGust/);
  assert.equal((shader.vertexShader.match(/#include <begin_vertex>/g) || []).length, 1);

  updateWind(uniforms, 3.5);
  assert.equal(uniforms.fwTime.value, 3.5);
  assert.equal(windUniforms({}).fwWind.value, 0.85);
});

test('CLI packs an engine with scene and wind data', () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const cli = path.join(root, 'bin', 'fieldwork.js');
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'fw-pack-')), 'godot');
  const stdout = execFileSync(process.execPath, [
    cli, 'pack', 'godot', '--preset', 'mountain-falls', '--out', out
  ], { encoding: 'utf8' });
  assert.match(stdout, /Packed Godot/);
  for (const file of ['fieldwork_wind.gd', 'fieldwork_grass.gdshader', 'README.md', 'scene.json', 'wind.json']) {
    assert.ok(fs.existsSync(path.join(out, file)), 'missing ' + file);
  }
  const scene = JSON.parse(fs.readFileSync(path.join(out, 'scene.json'), 'utf8'));
  assert.equal(scene.name, 'Mountain falls');
  assert.equal(scene.fall, 0.9);
  const wind = JSON.parse(fs.readFileSync(path.join(out, 'wind.json'), 'utf8'));
  assert.equal(wind.model, 'fieldwork-wind-v1');
  assert.equal(wind.scene.water, 0.92);

  const list = execFileSync(process.execPath, [cli, 'engines'], { encoding: 'utf8' });
  for (const engine of ['unity', 'godot', 'unreal', 'three', 'blender']) {
    assert.match(list, new RegExp(engine));
  }
  assert.throws(() => execFileSync(process.execPath, [cli, 'pack', 'nope'], { stdio: 'pipe' }));
});
