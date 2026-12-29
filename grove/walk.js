/*
 * Grove walk preview helpers: pure, dependency-free first-person movement rules.
 * A walker may only stand on dry, loaded land with a small shoulder margin, so
 * the camera never steps into water or past the edge of allocated chunks.
 */

import { CELL, CHUNK_CELLS, WATER_LEVEL, chunkKey, chunkOf, sampleHeightChunks } from './world.js';

export const WALK_EYE = 1.62;
export const WALK_FOV = 60;
export const ORBIT_FOV = 40;
export const WALK_SHOULDER = 0.3;
export const WALK_SHORE_MARGIN = 0.14;
export const WALK_SPEED = 2.9;
export const WALK_RUN_SPEED = 5.6;
export const WALK_STROLL_SPEED = 2.05;

// Height of a single grid cell, or null when that cell's chunk is not allocated.
export function loadedCellHeight(world, ix, iz) {
  const cx = chunkOf(ix), cz = chunkOf(iz);
  const chunk = world.chunks.get(chunkKey(cx, cz));
  if (!chunk) return null;
  const lx = ix - cx * CHUNK_CELLS, lz = iz - cz * CHUNK_CELLS;
  return chunk.h[lz * CHUNK_CELLS + lx];
}

// Interpolated ground height at (x, z) when the surrounding cell is loaded dry land.
export function loadedGroundAt(world, x, z) {
  const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL);
  const floor = WATER_LEVEL + WALK_SHORE_MARGIN;
  const a = loadedCellHeight(world, ix, iz);
  if (a === null || a < floor) return null;
  const b = loadedCellHeight(world, ix + 1, iz);
  if (b === null || b < floor) return null;
  const c = loadedCellHeight(world, ix, iz + 1);
  if (c === null || c < floor) return null;
  const d = loadedCellHeight(world, ix + 1, iz + 1);
  if (d === null || d < floor) return null;
  return sampleHeightChunks(world.chunks, world.seed, x, z);
}

export function walkClearAt(world, x, z) {
  if (loadedGroundAt(world, x, z) === null) return false;
  const m = WALK_SHOULDER;
  return loadedGroundAt(world, x + m, z) !== null && loadedGroundAt(world, x - m, z) !== null
    && loadedGroundAt(world, x, z + m) !== null && loadedGroundAt(world, x, z - m) !== null;
}

// Nearest walkable point to a preferred spot, spiralling outward in 0.25 m rings.
export function findWalkSpawn(world, preferX = 0, preferZ = 0) {
  if (walkClearAt(world, preferX, preferZ)) {
    return { x: preferX, z: preferZ, height: loadedGroundAt(world, preferX, preferZ) };
  }
  for (let r = 0.25; r <= 46; r += 0.25) {
    const steps = Math.max(8, Math.ceil(r * 2));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const x = preferX + Math.cos(angle) * r, z = preferZ + Math.sin(angle) * r;
      if (!walkClearAt(world, x, z)) continue;
      return { x, z, height: loadedGroundAt(world, x, z) };
    }
  }
  return null;
}

// Move with wall sliding: try the full step, then each axis; returns distance moved.
export function walkMove(world, pos, dx, dz) {
  for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
    if (Math.abs(mx) < 1e-9 && Math.abs(mz) < 1e-9) continue;
    if (walkClearAt(world, pos.x + mx, pos.z + mz)) {
      pos.x += mx; pos.z += mz;
      return Math.hypot(mx, mz);
    }
  }
  return 0;
}

// Heading convention: yaw 0 faces +Z; positive yaw turns toward +X (to the right).
export function walkStep(world, pos, yaw, forward, strafe, speed, dt) {
  const len = Math.hypot(forward, strafe);
  if (len <= 0 || dt <= 0) return 0;
  const f = forward / len, s = strafe / len;
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  return walkMove(world, pos, (fx * f + rx * s) * speed * dt, (fz * f + rz * s) * speed * dt);
}

export function turnToward(from, to, maxStep) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + Math.max(-maxStep, Math.min(maxStep, d));
}

// Auto-stroll steering: keep going if the path ahead is clear, otherwise turn
// toward the nearest open arc. Returns { yaw, blocked } where blocked means the
// walker is fully boxed in and strolling should stop.
export function strollHeading(world, pos, yaw, dt, meander = 0) {
  const probe = angle => {
    const dx = Math.sin(angle), dz = Math.cos(angle);
    return walkClearAt(world, pos.x + dx * 0.8, pos.z + dz * 0.8)
      && walkClearAt(world, pos.x + dx * 1.6, pos.z + dz * 1.6);
  };
  if (probe(yaw + meander * 0.4)) return { yaw: yaw + meander, blocked: false };
  for (const off of [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9, Math.PI]) {
    for (const sign of [1, -1]) {
      const angle = yaw + off * sign;
      if (probe(angle)) return { yaw: turnToward(yaw, angle, dt * 2.6), blocked: false };
    }
  }
  return { yaw, blocked: true };
}
