import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GroveWorld, CELL, CORE_N, CHUNK_CELLS, DEFAULT_SETTINGS, validateProjectFile
} from '../grove/world.js';
import { placeEcosystem } from '../grove/ecosystem.js';
import { PeopleSim } from '../grove/people.js';
import {
  exportR16, exportPinesCSV, exportOBJ, encodeGLB, parseGLB, mergePrimitives, buildMetadata
} from '../grove/export.js';

const round = (v, d = 4) => Math.round(v * 10 ** d) / 10 ** d;
const strokeAt = (world, tool, target, seconds, fps = 60, stroke = null) => {
  const source = stroke?.source ?? world.snapshot();
  const st = stroke || { source, level: target.y };
  const frames = Math.max(1, Math.round(seconds * fps));
  const dt = seconds / frames;
  let changed = false;
  for (let i = 0; i < frames; i++) {
    const res = world.applyBrush(tool, target, world.settings, dt, st);
    changed = changed || res.changed;
  }
  return changed;
};
const strokePath = (world, tool, from, to, seconds, hz) => {
  const source = world.snapshot();
  const st = { source, level: from.y };
  const frames = Math.max(1, Math.round(seconds * hz));
  const dt = seconds / frames;
  for (let f = 0; f < frames; f++) {
    const t0 = f / frames, t1 = (f + 1) / frames;
    const ax = from.x + (to.x - from.x) * t0, az = from.z + (to.z - from.z) * t0;
    const bx = from.x + (to.x - from.x) * t1, bz = from.z + (to.z - from.z) * t1;
    const dist = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / (world.settings.radius * 0.28))));
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      world.applyBrush(tool, { x: ax + (bx - ax) * u, z: az + (bz - az) * u, y: from.y }, world.settings, dt / steps, st);
    }
  }
};

test('brush defaults are gentle and frame-rate independent', () => {
  assert.equal(DEFAULT_SETTINGS.radius, 2.2);
  assert.equal(DEFAULT_SETTINGS.strength, 0.15);
  assert.equal(DEFAULT_SETTINGS.hardness, 0.25);
  const a = new GroveWorld(42), b = new GroveWorld(42);
  const target = { x: 1.5, z: 0.5, y: 0.6 };
  const baseline = a.heightAt(target.x, target.z);
  strokeAt(a, 'raise', target, 2.0, 60);
  strokeAt(b, 'raise', target, 2.0, 20);
  const riseA = a.heightAt(target.x, target.z) - baseline;
  const riseB = b.heightAt(target.x, target.z) - baseline;
  assert.ok(riseA > 0.05 && riseA < 1.2, 'two seconds of Raise stays gentle: ' + riseA);
  assert.ok(Math.abs(riseA - riseB) < 0.06, `60 fps ${riseA} vs 20 fps ${riseB}`);
});

test('hardness, falloff and slope limit shape the brush response', async () => {
  const { falloffWeight } = await import('../grove/world.js');
  assert.equal(falloffWeight(0, 0.25, 'smooth'), 1);
  assert.equal(falloffWeight(1, 0.25, 'smooth'), 0);
  assert.ok(falloffWeight(0.5, 0.8, 'smooth') > falloffWeight(0.5, 0, 'smooth'));
  assert.ok(falloffWeight(0.5, 0.25, 'linear') < falloffWeight(0.5, 0.25, 'smooth'));
  const soft = new GroveWorld(42), hard = new GroveWorld(42);
  soft.settings.hardness = 0.05; hard.settings.hardness = 0.85;
  const target = { x: 1, z: 1, y: 0.4 };
  strokeAt(soft, 'raise', target, 1.2, 60);
  strokeAt(hard, 'raise', target, 1.2, 60);
  assert.ok(hard.heightAt(1.8, 1) > soft.heightAt(1.8, 1), 'harder brush keeps more strength toward the rim');
  const loose = new GroveWorld(42), strict = new GroveWorld(42);
  loose.settings.slopeLimit = 0.5; strict.settings.slopeLimit = 2.2;
  const t = { x: 0.5, z: 1.5, y: 0.4 };
  strokeAt(loose, 'raise', t, 1.5, 60);
  strokeAt(strict, 'raise', t, 1.5, 60);
  assert.ok(strict.heightAt(t.x, t.z) > loose.heightAt(t.x, t.z), 'a looser slope limit allows a taller hill');
  const peakLoose = loose.heightAt(t.x, t.z), peakStrict = strict.heightAt(t.x, t.z);
  const slope = w => Math.abs(w.heightAt(1.5, 1.5) - w.heightAt(1.0, 1.5)) / 0.5;
  assert.ok(slope(loose) <= 0.5 + 0.06, 'strict slope limit keeps the edited flank near the configured slope');
  assert.ok(peakStrict > peakLoose);
});

test('pointer sampling frequency along the same path produces the same landform', () => {
  const a = new GroveWorld(42), b = new GroveWorld(42);
  const from = { x: -2, z: 1.2, y: 0.4 }, to = { x: 2.2, z: 1.2, y: 0.4 };
  strokePath(a, 'raise', from, to, 1.6, 60);
  strokePath(b, 'raise', from, to, 1.6, 12);
  let maxDiff = 0;
  for (let ix = -16; ix <= 16; ix++) {
    for (let iz = -8; iz <= 12; iz++) {
      const x = ix * CELL, z = iz * CELL;
      maxDiff = Math.max(maxDiff, Math.abs(a.heightAt(x, z) - b.heightAt(x, z)));
    }
  }
  assert.ok(maxDiff < 0.045, 'sampling frequency difference ' + maxDiff);
});

test('repeated raise, lower and smooth remain bounded with slope limits', () => {
  const w = new GroveWorld(42);
  const target = { x: 1, z: 2, y: 0.4 };
  const initial = w.heightAt(target.x, target.z);
  w.settings.strength = 0.6;
  strokeAt(w, 'raise', target, 4, 60);
  const peak = w.heightAt(target.x, target.z);
  assert.ok(peak > initial && peak <= 7.001);
  assert.ok(peak < 7, 'even strong strokes do not create spikes above the ceiling');
  // Every raised cell stays within the slope limit relative to its lowest neighbour.
  const baseline = new GroveWorld(42);
  const maxStep = w.settings.slopeLimit * CELL;
  for (let iz = -20; iz <= 20; iz++) {
    for (let ix = -20; ix <= 20; ix++) {
      const h = w.getHeightCell(ix, iz);
      const before = baseline.getHeightCell(ix, iz);
      if (h > before + 0.01) {
        const minNeighbor = Math.min(
          w.getHeightCell(ix + 1, iz), w.getHeightCell(ix - 1, iz),
          w.getHeightCell(ix, iz + 1), w.getHeightCell(ix, iz - 1)
        );
        assert.ok(h - minNeighbor <= maxStep + 0.02, `slope at ${ix},${iz}: ${h - minNeighbor} > ${maxStep}`);
      }
    }
  }
  strokeAt(w, 'lower', target, 4, 60);
  const lowered = w.heightAt(target.x, target.z);
  assert.ok(Number.isFinite(lowered) && lowered >= -30 && lowered < peak);
  const smoothStroke = { source: w.snapshot(), level: 0 };
  strokeAt(w, 'smooth', target, 2, 60, smoothStroke);
  const smoothed = w.heightAt(target.x, target.z);
  assert.ok(Number.isFinite(smoothed));
  assert.ok(Math.abs(smoothed - lowered) < 2);
  // Applying smooth from the immutable snapshot converges instead of over-eroding.
  strokeAt(w, 'smooth', target, 8, 60, smoothStroke);
  const settled1 = w.heightAt(target.x, target.z);
  strokeAt(w, 'smooth', target, 8, 60, smoothStroke);
  const settled2 = w.heightAt(target.x, target.z);
  assert.ok(Math.abs(settled1 - settled2) < 0.03);
});

test('flatten locks to its starting elevation and erode softens ridges', () => {
  const w = new GroveWorld(42);
  const target = { x: 0.5, z: 1.8, y: w.heightAt(0.5, 1.8) };
  const st = { source: w.snapshot(), level: target.y };
  w.settings.strength = 0.5;
  strokeAt(w, 'flatten', target, 2, 60, st);
  for (const [dx, dz] of [[0, 0], [0.5, 0], [0, 0.5], [-0.5, 0.25]]) {
    const v = w.heightAt(target.x + dx, target.z + dz);
    assert.ok(Math.abs(v - target.y) < 0.3, `flatten near level at ${dx},${dz}: ${v} vs ${target.y}`);
  }
  const w2 = new GroveWorld(42);
  w2.settings.strength = 0.6;
  strokeAt(w2, 'raise', { x: 0.5, z: 1.8, y: w2.heightAt(0.5, 1.8) }, 3, 60);
  const peakBefore = w2.heightAt(0.5, 1.8);
  const est = { source: w2.snapshot(), level: 0 };
  w2.settings.strength = 0.7;
  strokeAt(w2, 'erode', { x: 0.5, z: 1.8, y: peakBefore }, 2, 60, est);
  const peakAfter = w2.heightAt(0.5, 1.8);
  assert.ok(peakAfter < peakBefore, 'erode lowers an exposed ridge');
});

test('expand land paints new land into the ocean and persists chunks', () => {
  const w = new GroveWorld(42);
  const x = 14, z = 0;
  assert.ok(w.heightAt(x, z) < -1, 'starting point is deep ocean');
  const before = w.chunks.size;
  const st = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 30; i++) w.applyBrush('expand', { x, z, y: 0 }, w.settings, 1 / 60, st);
  const y = w.heightAt(x, z);
  assert.ok(y > 0.12 && y < 1.2, 'new beach appears: ' + y);
  assert.ok(w.heightAt(x + 0.6, z) > 0.05, 'land has a walkable dry top');
  assert.ok(w.chunks.size >= before);
  const eco = placeEcosystem(w);
  const nearbyGrass = eco.grass.filter(p => Math.hypot(p.x - x, p.z - z) < 2.4);
  assert.ok(nearbyGrass.length > 0, 'new land supports ground cover immediately');
  assert.ok(nearbyGrass.every(p => w.heightAt(p.x, p.z) > 0.14));
  const project = w.toProject({ weather: 'rain', bearing: 120 });
  assert.ok(project.chunks.length > 0, 'expanded chunks are saved');
  assert.equal(validateProjectFile(project), null);
  const reopened = GroveWorld.fromProject(JSON.parse(JSON.stringify(project)));
  assert.ok(Math.abs(reopened.heightAt(x, z) - y) < 1e-5);
  assert.deepEqual(reopened.toProject({ weather: 'rain', bearing: 120 }), project);
});

test('expanding beyond the original footprint supports forests and exports', () => {
  const w = new GroveWorld(42);
  const x = 14, z = 0;
  const st = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 30; i++) w.applyBrush('expand', { x, z, y: 0 }, w.settings, 1 / 60, st);
  const planted = { source: w.snapshot(), level: 0 };
  const res = w.applyBrush('plant', { x, z, y: w.heightAt(x, z) }, w.settings, 0.2, planted);
  assert.ok(res.changed);
  const eco = placeEcosystem(w);
  const localTrees = eco.trees.filter(p => Math.hypot(p.x - x, p.z - z) < 2.2);
  assert.ok(localTrees.length > 0, 'painted forest grows on expanded land');
  assert.ok(localTrees.every(p => w.heightAt(p.x, p.z) > 0.2));
});

test('editing across core and chunk boundaries stays seamless', () => {
  const w = new GroveWorld(42);
  for (const [x, z] of [[4, 0], [-4, 2], [10, 0], [-10, -2], [0, 10], [0, -10]]) {
    const before = w.heightAt(x, z);
    strokeAt(w, 'raise', { x, z, y: before }, 0.8, 60);
  }
  for (let i = -12; i <= 12; i++) {
    const z = i * CELL;
    const left = w.heightAt(4 - 0.002, z), right = w.heightAt(4 + 0.002, z);
    assert.ok(Number.isFinite(left) && Number.isFinite(right));
    assert.ok(Math.abs(left - right) < 0.03, 'no gap at chunk boundary ' + i);
    assert.ok(Math.abs(w.heightAt(-10 - 0.002, z) - w.heightAt(-10 + 0.002, z)) < 0.04);
  }
  const p = w.toProject();
  assert.equal(p.heights.length, CORE_N * CORE_N);
  assert.ok(p.chunks.length > 0);
  const reopened = GroveWorld.fromProject(JSON.parse(JSON.stringify(p)));
  for (const [x, z] of [[4, 0], [-4, 2], [10, 0], [14, 0]]) {
    assert.ok(Math.abs(w.heightAt(x, z) - reopened.heightAt(x, z)) < 1e-4);
  }
  // Chunks either side of x = 4 m share the same border heights through the world grid.
  assert.ok(w.chunks.has('0,0') && w.chunks.has('1,0'));
  for (let lz = 0; lz < CHUNK_CELLS; lz++) {
    const border = w.getHeightCell(16, lz);
    assert.equal(border, w.heightAt(4, lz * CELL));
    assert.ok(Math.abs(w.heightAt(4 - 1e-6, lz * CELL) - w.heightAt(4 + 1e-6, lz * CELL)) < 1e-3);
  }
});

test('clear vegetation removes forest and ground cover while keeping terrain', () => {
  const w = new GroveWorld(42);
  const target = { x: 0, z: -2, y: w.heightAt(0, -2) };
  w.settings.radius = 2.8;
  const planted = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 10; i++) w.applyBrush('plant', target, w.settings, 0.02, planted);
  const height = w.heightAt(target.x, target.z);
  const before = placeEcosystem(w);
  assert.ok(before.grass.length > 0);
  assert.ok(before.trees.length > 0);
  w.applyBrush('clear', target, { ...w.settings, radius: 3.2 }, 0.3, { source: w.snapshot() });
  assert.equal(w.heightAt(target.x, target.z), height);
  const after = placeEcosystem(w);
  assert.ok(after.grass.length < before.grass.length);
  assert.ok(after.trees.length < before.trees.length);
  assert.ok(after.grass.every(p => w.getClearedCell(Math.round(p.x / CELL), Math.round(p.z / CELL)) === 0));
});

test('undo and redo restore complete strokes and expansion', () => {
  const w = new GroveWorld(42);
  const initial = w.toProject();
  const target = { x: 0.5, z: 1.5, y: w.heightAt(0.5, 1.5) };
  const snap = w.snapshot();
  strokeAt(w, 'raise', target, 1, 60, { source: snap, level: target.y });
  assert.ok(w.heightAt(target.x, target.z) > initial.heights[46 * 81 + 42]);
  w.commitStroke(snap, true);
  assert.ok(w.canUndo());
  const raised = w.toProject();
  assert.ok(w.undo());
  assert.deepEqual(w.toProject(), initial);
  assert.ok(w.canRedo());
  assert.ok(w.redo());
  assert.deepEqual(w.toProject(), raised);
  // Expansion undo removes newly allocated chunks.
  const beforeExpand = w.snapshot();
  const st = { source: beforeExpand, level: 0 };
  for (let i = 0; i < 20; i++) w.applyBrush('expand', { x: 14, z: 0, y: 0 }, w.settings, 1 / 60, st);
  w.commitStroke(beforeExpand, true);
  assert.ok(w.toProject().chunks.length > 0);
  assert.ok(w.undo());
  assert.equal(w.toProject().chunks.length, 0);
  assert.ok(w.heightAt(14, 0) < -1);
  assert.ok(w.redo());
  assert.ok(w.heightAt(14, 0) > 0.1);
});

test('legacy grove-1 projects load and keep their exact core heights', () => {
  const base = new GroveWorld(42);
  const legacy = base.toProject({ weather: 'fair', bearing: 90 });
  const old = {
    format: 'grove-1', seed: 42, heights: legacy.heights.slice(), trees: legacy.trees.slice(),
    weather: 'fair', bearing: 90
  };
  assert.equal(validateProjectFile(old), null);
  const w = GroveWorld.fromProject(old);
  for (let iz = -40; iz <= 40; iz += 7) for (let ix = -40; ix <= 40; ix += 9) {
    assert.equal(w.getHeightCell(ix, iz), old.heights[(iz + 40) * 81 + ix + 40]);
  }
  assert.deepEqual(w.toProject({ weather: 'fair', bearing: 90 }).heights, old.heights);
  assert.equal(w.toProject({ weather: 'fair', bearing: 90 }).chunks.length, 0);
  assert.match(validateProjectFile({ ...old, seed: 0 }), /Seed/);
  assert.match(validateProjectFile({ ...old, format: 'other' }), /grove-1/);
});

test('saving and reopening an edited world is byte-stable and deterministic', () => {
  const w = new GroveWorld(42);
  const st = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 24; i++) w.applyBrush('expand', { x: 13.5, z: 1, y: 0 }, w.settings, 1 / 60, st);
  strokeAt(w, 'raise', { x: 1, z: 1, y: w.heightAt(1, 1) }, 0.8, 60);
  strokeAt(w, 'erode', { x: 2, z: 2, y: w.heightAt(2, 2) }, 0.6, 60);
  w.applyBrush('plant', { x: 1, z: 1, y: w.heightAt(1, 1) }, w.settings, 0.2, { source: w.snapshot() });
  const sim = new PeopleSim(w, { placements: placeEcosystem(w) });
  sim.spawnOne(1, 1);
  sim.populate(w, 4);
  w.people = sim.serialize();
  const a = JSON.stringify(w.toProject({ weather: 'snow', bearing: 300 }));
  const reopened = GroveWorld.fromProject(JSON.parse(a));
  const b = JSON.stringify(reopened.toProject({ weather: 'snow', bearing: 300 }));
  assert.equal(a, b);
  const sim2 = new PeopleSim(reopened);
  assert.equal(sim2.count(), sim.count());
  assert.deepEqual(sim2.serialize(), sim.serialize());
  assert.deepEqual(placeEcosystem(reopened).counts, placeEcosystem(w).counts);
});

test('vegetation is deterministic, dry and rooted on the terrain after deformation', () => {
  const w = new GroveWorld(42);
  const eco1 = placeEcosystem(w);
  assert.deepEqual(placeEcosystem(new GroveWorld(42)).counts, eco1.counts);
  for (const list of [eco1.pines, eco1.deciduous, eco1.birch, eco1.bushes, eco1.rocks, eco1.grass, eco1.flowers]) {
    for (const p of list) {
      const y = w.heightAt(p.x, p.z);
      assert.ok(Number.isFinite(p.y) && p.y >= y - 0.06, `floating placement ${p.key}`);
      assert.ok(y > 0.02, 'vegetation stays out of deep water');
    }
  }
  assert.ok(eco1.pines.length > 0 && eco1.grass.length > 0 && eco1.flowers.length > 0);
  const treeSet = new Set(eco1.trees.map(p => p.key));
  assert.ok(eco1.pines.every(p => p.y === w.heightAt(p.x, p.z)));
  // Painted forest on dry land grows trees, and only on dry land.
  const st = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 12; i++) w.applyBrush('plant', { x: 2, z: -2, y: w.heightAt(2, -2) }, { ...w.settings, radius: 2.6 }, 0.02, st);
  const eco2 = placeEcosystem(w);
  const newTrees = eco2.trees.filter(p => !treeSet.has(p.key));
  assert.ok(newTrees.length > 0, 'painting forest adds trees');
  for (const t of newTrees) {
    assert.ok(w.heightAt(t.x, t.z) > 0.3);
    assert.ok(w.slopeAt(t.x, t.z) < 1.1);
  }
  // Deforming terrain changes tree roots or removes trees that end up underwater.
  const before = eco2.trees.length;
  const lowerStroke = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 240; i++) w.applyBrush('lower', { x: 2, z: -2, y: w.heightAt(2, -2) }, { ...w.settings, strength: 1, radius: 4, slopeLimit: 4 }, 1 / 60, lowerStroke);
  const eco3 = placeEcosystem(w);
  assert.ok(eco3.trees.length <= before);
  for (const t of eco3.trees) assert.ok(w.heightAt(t.x, t.z) > 0.3);
  assert.ok(eco3.trees.every(t => t.y === w.heightAt(t.x, t.z)));
});

test('islanders wander deterministically, avoid water and relocate after terrain loss', () => {
  const w = new GroveWorld(42);
  const obstacles = placeEcosystem(w);
  const a = new PeopleSim(w, { placements: obstacles });
  const b = new PeopleSim(w, { placements: obstacles });
  assert.equal(a.populate(w, 8), 8);
  b.populate(new GroveWorld(42), 8);
  // Use an identical obstacle layout for deterministic comparison.
  const b2 = new PeopleSim(new GroveWorld(42), { placements: obstacles });
  for (const p of b.people) b2.people.push(JSON.parse(JSON.stringify(p)));
  b2.nextId = b.nextId; b2.nextGroup = b.nextGroup;
  for (let i = 0; i < 360; i++) { a.step(1 / 60); b2.step(1 / 60); }
  assert.ok(a.count() >= 8);
  for (let i = 0; i < a.count(); i++) {
    assert.ok(Math.abs(a.people[i].x - b2.people[i].x) < 1e-9, 'deterministic simulation');
    assert.ok(Math.abs(a.people[i].z - b2.people[i].z) < 1e-9);
  }
  for (const p of a.people) {
    assert.ok(w.heightAt(p.x, p.z) > 0.1, 'islanders stay out of water');
    assert.ok(w.slopeAt(p.x, p.z) < 1.3, 'islanders stay off cliffs');
  }
  const moved = a.people.some(p => p.state === 'walk' || p.age > 0.5);
  assert.ok(moved);
  // Sink the island under them and verify relocation.
  const sim = new PeopleSim(w, { placements: obstacles });
  sim.populate(w, 6);
  w.people = sim.serialize();
  const sinkStroke = { source: w.snapshot(), level: 0 };
  for (let i = 0; i < 60; i++) w.applyBrush('lower', { x: 0, z: 0, y: w.heightAt(0, 0) }, { ...w.settings, strength: 1, radius: 8, slopeLimit: 4 }, 1 / 30, sinkStroke);
  sim.terrainChanged(w);
  assert.ok(sim.count() <= 6);
  assert.ok(sim.people.every(p => w.heightAt(p.x, p.z) > 0.13), 'relocated islanders stand on dry ground');
  const savedAfter = sim.serialize();
  const simSaved = new PeopleSim(w);
  simSaved.load(savedAfter);
  assert.deepEqual(simSaved.serialize(), savedAfter);
});

test('people save, restore and clear', () => {
  const w = new GroveWorld(42);
  const sim = new PeopleSim(w, { placements: placeEcosystem(w) });
  const p = sim.spawnOne(1, 1);
  assert.ok(p && p.look.length === 4);
  assert.equal(sim.spawnOne(14, 0), null, 'cannot spawn in ocean');
  const painted = sim.paint(1, 1, 2.2, 0.7, 0.1, {});
  assert.ok(painted >= 0);
  const saved = sim.serialize();
  const restored = new PeopleSim(w);
  restored.load(saved);
  assert.deepEqual(restored.serialize(), saved);
  w.people = restored.serialize();
  const project = w.toProject({ weather: 'fair', bearing: 249 });
  const reopened = GroveWorld.fromProject(project);
  assert.equal(reopened.people.length, saved.length);
  const beforeRemove = restored.count();
  const removed = restored.removeArea(1, 1, 1.5);
  assert.equal(restored.count(), beforeRemove - removed);
  const remaining = restored.count();
  assert.equal(restored.clearAll(), remaining);
  assert.equal(restored.count(), 0);
});

test('R16, pines CSV, OBJ and GLB exports agree with terrain and are deterministic', () => {
  const w = new GroveWorld(42);
  const r16 = exportR16(w);
  assert.equal(r16.length, 513 * 513 * 2);
  const view = new DataView(r16.buffer);
  const project = w.toProject();
  for (const [x, z] of [[0, 0], [80, 80], [40, 40], [15, 55], [65, 15]]) {
    const col = Math.floor(x * 512 / 80), row = Math.floor(z * 512 / 80);
    const value = view.getUint16(2 * (row * 513 + col), true);
    const height = (value - 32768) / 1024;
    const ix = Math.round((-10 + 20 * col / 512) / CELL), iz = Math.round((-10 + 20 * row / 512) / CELL);
    const expected = project.heights[(iz + 40) * 81 + ix + 40];
    assert.ok(Math.abs(height - expected) <= 1 / 2048 + 1e-6, `R16 sample ${x},${z}: ${height} vs ${expected}`);
  }
  const eco = placeEcosystem(w);
  const csv = exportPinesCSV(eco);
  const rows = csv.trim().split('\n');
  assert.equal(rows[0], 'x_m,y_m,z_m,yaw_rad,scale');
  assert.equal(rows.length - 1, eco.pines.length);
  assert.ok(eco.pines.length > 0);
  for (const row of rows.slice(1)) {
    const [x, y, z, yaw, scale] = row.split(',').map(Number);
    assert.ok([x, y, z, yaw, scale].every(Number.isFinite));
    assert.equal(y, w.getHeightCell(Math.round(x / CELL), Math.round(z / CELL)));
    assert.equal(y, w.heightAt(x, z));
  }
  // Small three-vertex triangle stands in for a merged geometry buffer.
  const tri = {
    positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
    normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    colors: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
    indices: new Uint32Array([0, 1, 2])
  };
  const merged = mergePrimitives([tri, tri]);
  assert.equal(merged.indices.length, 6);
  assert.equal(merged.positions.length, 18);
  const objects = [
    { name: 'Ground', positions: tri.positions, indices: tri.indices },
    { name: 'Water', positions: tri.positions, indices: tri.indices },
    { name: 'Pines', positions: tri.positions, indices: tri.indices }
  ];
  const obj1 = exportOBJ(objects);
  const obj2 = exportOBJ(objects.map(o => ({ name: o.name, positions: [...o.positions], indices: [...o.indices] })));
  assert.equal(obj1, obj2);
  assert.ok(obj1.includes('o Pines\nv '));
  assert.ok(obj1.includes('o Water'));
  assert.ok(!obj1.includes('NaN'));
  const metadata = buildMetadata(w, eco, eco.counts, { weather: 'rain', bearing: 120, includePeople: false });
  assert.equal(metadata.terrain.cellSize, 0.25);
  assert.ok(Array.isArray(metadata.staticGeometry));
  assert.ok(metadata.animation.includes('not baked'));
  const glb1 = encodeGLB({ nodes: [{ name: 'Terrain', primitives: [merged] }, { name: 'Pines', primitives: [tri] }], metadata });
  const glb2 = encodeGLB({ nodes: [{ name: 'Terrain', primitives: [merged] }, { name: 'Pines', primitives: [tri] }], metadata });
  assert.deepEqual(glb1, glb2);
  const parsed = parseGLB(glb1);
  assert.equal(parsed.json.asset.version, '2.0');
  assert.deepEqual(parsed.json.nodes.map(n => n.name), ['Terrain', 'Pines']);
  assert.equal(parsed.json.meshes[0].primitives[0].attributes.POSITION, 0);
  assert.equal(parsed.json.accessors[0].count, 6);
  assert.equal(parsed.json.buffers[0].byteLength, parsed.bin.length);
  assert.equal(parsed.json.scenes[0].extras.seed, 42);
  // All accessor ranges stay inside the binary chunk.
  for (const accessor of parsed.json.accessors) {
    const view = parsed.json.bufferViews[accessor.bufferView];
    assert.ok(view.byteOffset + view.byteLength <= parsed.bin.length);
  }
  assert.ok(parsed.bin.length > 0);
});
