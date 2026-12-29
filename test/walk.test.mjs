import test from 'node:test';
import assert from 'node:assert/strict';
import { GroveWorld, WATER_LEVEL } from '../grove/world.js';
import {
  WALK_EYE, WALK_FOV, ORBIT_FOV, WALK_SHORE_MARGIN, WALK_STROLL_SPEED,
  loadedCellHeight, loadedGroundAt, walkClearAt, findWalkSpawn, walkMove, walkStep,
  strollHeading, turnToward
} from '../grove/walk.js';

// A single flat 4 m chunk (cells 0..15 in x and z) for exact boundary tests.
function flatWorld(height) {
  const w = new GroveWorld(1);
  w.chunks.clear();
  w.chunks.set('0,0', { cx: 0, cz: 0, h: new Float32Array(16 * 16).fill(height) });
  return w;
}

test('walk preview constants and loaded-land rules', () => {
  assert.ok(WALK_EYE > 1.4 && WALK_EYE < 1.9, 'eye height is human scale');
  assert.ok(WALK_FOV > ORBIT_FOV, 'walking widens the field of view');
  const w = new GroveWorld(42);
  assert.ok(w.heightAt(1, 1) < 0 || w.heightAt(0, 0) < 0, 'seed 42 has water near the middle');
  // Loaded land near the middle of the island.
  const spawn = findWalkSpawn(w, 0, 0);
  assert.ok(spawn, 'island centre has a walkable spot');
  assert.ok(walkClearAt(w, spawn.x, spawn.z));
  assert.ok(spawn.height >= WATER_LEVEL + WALK_SHORE_MARGIN);
  assert.equal(loadedGroundAt(w, spawn.x, spawn.z), spawn.height);
  // Water inside the loaded core and unloaded chunks both reject the walker.
  let waterFound = false;
  for (let z = -11; z <= 11 && !waterFound; z += 0.5) {
    for (let x = -11; x <= 11; x += 0.5) {
      if (w.heightAt(x, z) < WATER_LEVEL) {
        assert.equal(loadedGroundAt(w, x, z), null, `water at ${x},${z}`);
        waterFound = true; break;
      }
    }
  }
  assert.ok(waterFound, 'procedural island has ocean within the loaded core');
  assert.equal(loadedGroundAt(w, 100, 100), null, 'unloaded ocean is never walkable');
  assert.equal(loadedCellHeight(w, 999, 999), null);
});

test('flat chunk: dry margins, water rejection and wall sliding', () => {
  const dry = flatWorld(1);
  assert.ok(walkClearAt(dry, 2, 2));
  assert.equal(walkClearAt(dry, 0.2, 2), false, 'shoulder margin keeps the camera off the chunk edge');
  assert.equal(walkClearAt(dry, 3.8, 2), false);
  assert.equal(loadedGroundAt(dry, 4.5, 2), null, 'neighbouring unloaded chunk is not walkable');

  // Water level and the dry margin both reject ground.
  assert.equal(walkClearAt(flatWorld(WATER_LEVEL), 2, 2), false, 'water level rejects walkers');
  assert.equal(walkClearAt(flatWorld(WATER_LEVEL + WALK_SHORE_MARGIN * 0.5), 2, 2), false);
  assert.ok(walkClearAt(flatWorld(WATER_LEVEL + WALK_SHORE_MARGIN + 0.01), 2, 2));

  // Sliding: a diagonal step into the blocked +z edge keeps the x component.
  const pos = { x: 2, z: 3.3 };
  const moved = walkMove(dry, pos, 0.5, 0.5);
  assert.ok(Math.abs(moved - 0.5) < 1e-6, 'slid along x');
  assert.ok(Math.abs(pos.x - 2.5) < 1e-6 && Math.abs(pos.z - 3.3) < 1e-6);
  // Fully blocked in the corner: position is unchanged and the move reports zero.
  const corner = { x: 3.4, z: 3.3 };
  assert.equal(walkMove(dry, corner, 0.2, 0.2), 0);
  assert.deepEqual(corner, { x: 3.4, z: 3.3 });
});

test('walkStep follows the heading, clamps to loaded land and never enters water', () => {
  const w = new GroveWorld(42);
  const spawn = findWalkSpawn(w, 0, 0);
  const pos = { x: spawn.x, z: spawn.z };
  // Walk toward -X (yaw -PI/2) for far longer than the island is wide.
  const west = -Math.PI / 2;
  for (let i = 0; i < 400; i++) {
    walkStep(w, pos, west, 1, 0, 2.9, 0.05);
    assert.ok(walkClearAt(w, pos.x, pos.z), 'stays on dry loaded land');
    assert.ok(Math.abs(pos.x) <= 11.8 && Math.abs(pos.z) <= 11.8, 'clamped inside the loaded core');
    assert.ok(loadedGroundAt(w, pos.x, pos.z) >= WATER_LEVEL + WALK_SHORE_MARGIN);
  }
  assert.ok(pos.x < spawn.x - 2, 'actually walked toward the west shore');
  // At the shoreline heading further west is blocked and reports no movement.
  const atShore = { ...pos };
  assert.equal(walkStep(w, pos, west, 1, 0, 2.9, 0.05), 0);
  assert.deepEqual(pos, atShore);
  // Yaw 0 faces +Z; turning around faces -Z; strafing moves along X only.
  const p2 = { x: spawn.x, z: spawn.z };
  assert.ok(walkStep(w, p2, 0, 1, 0, 1, 0.1) > 0);
  assert.ok(p2.z > spawn.z + 0.05 && Math.abs(p2.x - spawn.x) < 1e-9);
  const p3 = { x: spawn.x, z: spawn.z };
  assert.ok(walkStep(w, p3, Math.PI, 1, 0, 1, 0.1) > 0);
  assert.ok(p3.z < spawn.z - 0.05 && Math.abs(p3.x - spawn.x) < 1e-9);
  const p4 = { x: spawn.x, z: spawn.z };
  assert.ok(walkStep(w, p4, 0, 0, 1, 1, 0.1) > 0);
  assert.ok(p4.x > spawn.x + 0.05 && Math.abs(p4.z - spawn.z) < 1e-9, 'strafe right moves +X');
  // Zero input and zero dt are no-ops.
  const still = { x: spawn.x, z: spawn.z };
  assert.equal(walkStep(w, still, 1.1, 0, 0, 2.9, 0.05), 0);
  assert.equal(walkStep(w, still, 1.1, 1, 0, 2.9, 0), 0);
  assert.deepEqual(still, { x: spawn.x, z: spawn.z });
});

test('auto-stroll steers around shorelines and stays on dry loaded land', () => {
  const w = new GroveWorld(42);
  const spawn = findWalkSpawn(w, 0, 0);
  const pos = { x: spawn.x, z: spawn.z };
  let yaw = Math.PI / 2; // start heading straight toward the +X shore
  let blocked = 0, turned = 0, travelled = 0;
  const dt = 1 / 30;
  for (let i = 0; i < 2400; i++) {
    const steer = strollHeading(w, pos, yaw, dt, Math.sin(i * 0.05) * 0.2 * dt);
    if (steer.blocked) { blocked++; break; }
    if (Math.abs(steer.yaw - yaw) > 1e-6) turned++;
    yaw = steer.yaw;
    travelled += walkStep(w, pos, yaw, 1, 0, WALK_STROLL_SPEED, dt);
    assert.ok(walkClearAt(w, pos.x, pos.z), `step ${i} stays on dry loaded land`);
    assert.ok(loadedGroundAt(w, pos.x, pos.z) >= WATER_LEVEL + WALK_SHORE_MARGIN);
    assert.ok(Math.abs(pos.x) <= 11.8 && Math.abs(pos.z) <= 11.8);
  }
  assert.equal(blocked, 0, 'strolling never gets boxed in on seed 42');
  assert.ok(turned > 20, 'steering turned away from the shoreline');
  assert.ok(travelled > 60, `strolled a long way (${travelled.toFixed(1)} m)`);
  // The walker visited multiple directions instead of getting stuck in a corner.
  assert.ok(Math.hypot(pos.x, pos.z) > 1.5 || travelled > 100);

  // A tiny 1 m dry patch has nowhere to go: steering reports blocked.
  const tiny = flatWorld(WATER_LEVEL - 0.2);
  const chunk = tiny.chunks.get('0,0');
  for (let iz = 7; iz <= 10; iz++) for (let ix = 7; ix <= 10; ix++) chunk.h[iz * 16 + ix] = 0.5;
  assert.ok(walkClearAt(tiny, 2.125, 2.125), 'the tiny patch itself is walkable');
  const boxed = strollHeading(tiny, { x: 2.125, z: 2.125 }, 0, dt);
  assert.equal(boxed.blocked, true);
  assert.equal(boxed.yaw, 0);
});

test('turnToward takes the shortest arc across the ±PI seam', () => {
  const yaw = turnToward(3.1, -3.1, 0.05);
  assert.ok(yaw > 3.1 && yaw < 3.2, 'turned across +PI rather than the long way round');
  assert.ok(Math.abs(turnToward(-3.1, 3.1, 0.05) + 3.2) < 0.1);
  assert.equal(turnToward(0.5, 0.9, 1), 0.9, 'clamps to the target when within reach');
  assert.equal(turnToward(0.5, 2.5, 0.2), 0.7);
});
