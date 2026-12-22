/*
 * Tiny islanders: lightweight deterministic wanderers with terrain following,
 * water avoidance, separation and simple social states.
 */

import { hashCell } from './world.js';
import { buildObstacleGrid } from './ecosystem.js';

export const OUTFITS = Object.freeze([
  { name: 'fern', shirt: 0x3d6b52, pants: 0x31403d },
  { name: 'rust', shirt: 0xb35f3f, pants: 0x3d3a36 },
  { name: 'oat', shirt: 0xd9c9a3, pants: 0x4a4a3f },
  { name: 'slate', shirt: 0x4d6b82, pants: 0x2f3845 },
  { name: 'plum', shirt: 0x76527d, pants: 0x3a3340 },
  { name: 'mustard', shirt: 0xc79a3c, pants: 0x493f2f },
  { name: 'coral', shirt: 0xd07b6a, pants: 0x40393a },
  { name: 'moss', shirt: 0x7a8b45, pants: 0x394034 }
]);

export const SKINS = Object.freeze([0xf0c9a4, 0xd39a70, 0xa66a45, 0x6f4630, 0xf5d7ba]);
export const HAIRS = Object.freeze([0x2f241d, 0x5a3d27, 0x9b6a36, 0x3b3532, 0xc9bda8]);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TAU = Math.PI * 2;

function hashInt(a, b, c = 0) {
  let n = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35);
  n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d);
  n = Math.imul(n ^ (n >>> 12), 0x297a2d39);
  return (n ^ (n >>> 15)) >>> 0;
}

function nextRandom(person) {
  let s = (person.rng + 0x6d2b79f5) >>> 0;
  person.rng = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function validState(s) {
  return s === 'walk' || s === 'idle' || s === 'rest' || s === 'social';
}

export class PeopleSim {
  constructor(world, options = {}) {
    this.world = world;
    this.people = [];
    this.accumulator = 0;
    this.nextId = 1;
    this.nextGroup = 1;
    this.obstacles = { cellSize: 1, near: () => [] };
    if (Array.isArray(world.people) && world.people.length) this.load(world.people);
    if (options.placements) this.setObstacles(options.placements);
    this.peopleGrid = new Map();
  }

  setObstacles(placements) {
    this.obstacles = buildObstacleGrid(placements || { trees: [], rocks: [] }, 1);
  }

  load(list) {
    this.people = [];
    let maxId = 0, maxGroup = 0;
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const x = Number(raw.x), z = Number(raw.z);
      if (!Number.isFinite(x) || !Number.isFinite(z)) continue;
      const id = Number.isInteger(raw.id) && raw.id >= 0 ? raw.id : maxId + 1;
      const group = Number.isInteger(raw.group) && raw.group >= 0 ? raw.group : 1;
      const look = Array.isArray(raw.look) && raw.look.length === 4 ? raw.look.map(v => clamp(Math.round(Number(v) || 0), 0, 7)) : null;
      const shirt = look ? look[0] % OUTFITS.length : Math.floor(hashCell(id, 3, 5, 1) * OUTFITS.length);
      const pants = look ? look[1] % OUTFITS.length : shirt;
      const skin = look ? look[2] % SKINS.length : Math.floor(hashCell(id, 4, 5, 2) * SKINS.length);
      const hair = look ? look[3] % HAIRS.length : Math.floor(hashCell(id, 5, 5, 3) * HAIRS.length);
      const state = validState(raw.state) ? raw.state : 'idle';
      const person = {
        id, x, z, yaw: Number.isFinite(raw.yaw) ? raw.yaw : 0, group,
        look: [shirt, pants, skin, hair],
        scale: clamp(Number.isFinite(raw.scale) ? raw.scale : 1, 0.78, 1.22),
        state, timer: clamp(Number.isFinite(raw.timer) ? raw.timer : 1, 0, 30),
        tx: Number.isFinite(raw.tx) ? raw.tx : null, tz: Number.isFinite(raw.tz) ? raw.tz : null,
        phase: clamp(Number.isFinite(raw.phase) ? raw.phase : 0, 0, 1000),
        speed: clamp(Number.isFinite(raw.speed) ? raw.speed : 0.3, 0.18, 0.5),
        rng: Number.isInteger(raw.rng) ? raw.rng >>> 0 : hashInt(id, 17, 42),
        age: clamp(Number.isFinite(raw.age) ? raw.age : 1, 0, 1e6)
      };
      this.people.push(person);
      maxId = Math.max(maxId, id);
      maxGroup = Math.max(maxGroup, group);
    }
    this.nextId = maxId + 1;
    this.nextGroup = maxGroup + 1;
    this.accumulator = 0;
  }

  serialize() {
    return this.people.map(p => ({
      id: p.id, x: p.x, z: p.z, yaw: p.yaw, group: p.group, look: p.look.slice(),
      scale: p.scale, state: p.state, timer: p.timer, tx: p.tx, tz: p.tz,
      phase: p.phase, speed: p.speed, rng: p.rng, age: p.age
    }));
  }

  count() { return this.people.length; }

  nearestPerson(x, z, maxDist = Infinity) {
    let best = null, bestD = maxDist * maxDist;
    for (const p of this.people) {
      const dx = p.x - x, dz = p.z - z, d = dx * dx + dz * dz;
      if (d <= bestD) { bestD = d; best = p; }
    }
    return best;
  }

  blocked(x, z, clearance = 0.16) {
    for (const o of this.obstacles.near(x, z, 1)) {
      const dx = x - o.x, dz = z - o.z;
      const r = o.radius + clearance;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }

  isDry(x, z, slopeMax = 1.05) {
    if (x < -180 || x > 180 || z < -180 || z > 180) return false;
    const h = this.world.heightAt(x, z);
    if (h < 0.13) return false;
    if (this.world.slopeAt(x, z) > slopeMax) return false;
    return !this.blocked(x, z);
  }

  findDrySpot(x, z, maxRadius = 8) {
    if (this.isDry(x, z)) return { x, z };
    const step = 0.35;
    for (let r = step; r <= maxRadius; r += step) {
      const count = Math.max(8, Math.ceil(TAU * r / step));
      const offset = hashCell(Math.round(x * 4), Math.round(z * 4), 9, Math.round(r * 10)) * TAU;
      for (let i = 0; i < count; i++) {
        const a = offset + (i / count) * TAU;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (this.isDry(px, pz)) return { x: px, z: pz };
      }
    }
    return null;
  }

  spawnOne(x, z, options = {}) {
    if (this.people.length >= PEOPLE_LIMITS.max) return null;
    const spot = this.findDrySpot(x, z, options.searchRadius ?? 2.2);
    if (!spot) return null;
    const seed = this.world.seed;
    const id = this.nextId++;
    let group = options.group;
    if (!Number.isInteger(group)) {
      const neighbor = this.nearestPerson(spot.x, spot.z, 4.2);
      group = neighbor ? neighbor.group : this.nextGroup++;
      if (group >= this.nextGroup) this.nextGroup = group + 1;
    }
    if (group >= this.nextGroup) this.nextGroup = group + 1;
    const shirt = Math.floor(hashCell(id, seed, 51, 1) * OUTFITS.length);
    const pants = Math.floor(hashCell(id, seed, 51, 2) * OUTFITS.length);
    const skin = Math.floor(hashCell(id, seed, 51, 3) * SKINS.length);
    const hair = Math.floor(hashCell(id, seed, 51, 4) * HAIRS.length);
    const person = {
      id, x: spot.x, z: spot.z, yaw: hashCell(id, seed, 51, 5) * TAU, group,
      look: [shirt, pants, skin, hair],
      scale: 0.9 + hashCell(id, seed, 51, 6) * 0.2,
      state: 'idle', timer: 0.35 + hashCell(id, seed, 51, 7) * 1.2,
      tx: null, tz: null, phase: hashCell(id, seed, 51, 8) * TAU,
      speed: 0.24 + hashCell(id, seed, 51, 9) * 0.19,
      rng: hashInt(id, seed, 51), age: 0
    };
    this.people.push(person);
    return person;
  }

  paint(x, z, radius, density, dt, stroke = {}) {
    if (!stroke.spawned) stroke.spawned = new Set();
    if (!stroke.tried) stroke.tried = new Set();
    const spacing = 1.35 - 0.65 * clamp(density, 0.1, 1);
    const creditRate = 8 + 34 * clamp(density, 0.1, 1);
    stroke.spawnCredit = (stroke.spawnCredit || 0) + clamp(dt, 0, 0.1) * creditRate;
    let budget = Math.floor(stroke.spawnCredit);
    if (budget <= 0) return 0;
    stroke.spawnCredit -= budget;

    const candidates = [];
    const minGX = Math.floor((x - radius) / spacing), maxGX = Math.ceil((x + radius) / spacing);
    const minGZ = Math.floor((z - radius) / spacing), maxGZ = Math.ceil((z + radius) / spacing);
    for (let gz = minGZ; gz <= maxGZ; gz++) {
      for (let gx = minGX; gx <= maxGX; gx++) {
        const key = gx + ',' + gz;
        if (stroke.spawned.has(key) || stroke.tried.has(key)) continue;
        const px = (gx + 0.5) * spacing + (hashCell(gx, gz, this.world.seed, 88) - 0.5) * spacing * 0.45;
        const pz = (gz + 0.5) * spacing + (hashCell(gx, gz, this.world.seed, 89) - 0.5) * spacing * 0.45;
        const dx = px - x, dz = pz - z;
        if (dx * dx + dz * dz > radius * radius * 0.92) continue;
        const chance = 0.55 + 0.4 * density;
        if (hashCell(gx, gz, this.world.seed, 90) > chance) { stroke.tried.add(key); continue; }
        candidates.push({ key, x: px, z: pz, d: dx * dx + dz * dz });
      }
    }
    candidates.sort((a, b) => a.d - b.d || a.key.localeCompare(b.key));
    let spawned = 0;
    for (const c of candidates) {
      if (spawned >= budget) break;
      stroke.tried.add(c.key);
      if (!this.isDry(c.x, c.z)) continue;
      if (this.nearestPerson(c.x, c.z, spacing * 0.62)) continue;
      const person = this.spawnOne(c.x, c.z, { searchRadius: 0.35 });
      if (person) {
        stroke.spawned.add(c.key);
        spawned++;
        budget--;
      }
    }
    return spawned;
  }

  removeArea(x, z, radius) {
    const r2 = radius * radius;
    const before = this.people.length;
    this.people = this.people.filter(p => (p.x - x) ** 2 + (p.z - z) ** 2 > r2);
    return before - this.people.length;
  }

  clearAll() {
    const n = this.people.length;
    this.people = [];
    this.accumulator = 0;
    return n;
  }

  populate(world = this.world, count = 8) {
    let spawned = 0;
    const seed = world.seed;
    let group = this.nextGroup++;
    for (let attempt = 0; attempt < count * 14 && spawned < count; attempt++) {
      const angle = hashCell(attempt, seed, 71, 1) * TAU;
      const radius = 2.2 + hashCell(attempt, seed, 71, 2) * 4.6;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius * 0.85;
      if (!this.isDry(x, z, 0.95)) continue;
      if (this.nearestPerson(x, z, 0.95)) continue;
      const p = this.spawnOne(x, z, { group, searchRadius: 0.4 });
      if (p) {
        spawned++;
        if (spawned % 4 === 0) group = this.nextGroup++;
      }
    }
    return spawned;
  }

  buildPersonGrid() {
    const grid = new Map();
    const size = 0.8;
    for (let i = 0; i < this.people.length; i++) {
      const p = this.people[i];
      const key = Math.floor(p.x / size) + ',' + Math.floor(p.z / size);
      let list = grid.get(key);
      if (!list) { list = []; grid.set(key, list); }
      list.push(i);
    }
    this.peopleGrid = grid;
    return grid;
  }

  neighborsOf(p, range = 1) {
    const out = [];
    const size = 0.8;
    const cx = Math.floor(p.x / size), cz = Math.floor(p.z / size);
    for (let dz = -range; dz <= range; dz++) {
      for (let dx = -range; dx <= range; dx++) {
        const list = this.peopleGrid.get((cx + dx) + ',' + (cz + dz));
        if (!list) continue;
        for (const i of list) {
          const q = this.people[i];
          if (q && !q._dead && q !== p) out.push(q);
        }
      }
    }
    return out;
  }

  chooseTarget(p) {
    const world = this.world;
    for (let attempt = 0; attempt < 8; attempt++) {
      const angle = nextRandom(p) * TAU;
      const dist = 1.3 + nextRandom(p) * 3.8;
      let tx = p.x + Math.cos(angle) * dist;
      let tz = p.z + Math.sin(angle) * dist;
      // Occasionally drift back toward the group centroid.
      if (nextRandom(p) < 0.28 && this.groupCentroids) {
        const c = this.groupCentroids.get(p.group);
        if (c) {
          const pull = 0.35 + nextRandom(p) * 0.45;
          tx = tx * (1 - pull) + c.x * pull + Math.cos(angle) * 1.4;
          tz = tz * (1 - pull) + c.z * pull + Math.sin(angle) * 1.4;
        }
      }
      const midX = (p.x + tx) * 0.5, midZ = (p.z + tz) * 0.5;
      if (!this.isDry(tx, tz, 0.95)) continue;
      if (!this.isDry(midX, midZ, 1.05)) continue;
      p.tx = tx; p.tz = tz;
      p.state = 'walk';
      p.timer = 0;
      return true;
    }
    p.tx = null; p.tz = null;
    p.state = 'idle';
    p.timer = 0.6 + nextRandom(p) * 1.5;
    return false;
  }

  step(dt, options = {}) {
    if (!this.people.length) return;
    this.accumulator += clamp(Number(dt) || 0, 0, 0.1);
    const fixed = 1 / 30;
    let iterations = 0;
    while (this.accumulator >= fixed && iterations < 4) {
      this.accumulator -= fixed;
      this._step(fixed, options);
      iterations++;
    }
    if (iterations === 4) this.accumulator = 0;
  }

  _step(dt) {
    const world = this.world;
    const grid = this.buildPersonGrid();
    const size = 0.8;
    // Group centroids for gentle cohesion.
    const groupSums = new Map();
    for (const p of this.people) {
      const g = groupSums.get(p.group) || { x: 0, z: 0, n: 0 };
      g.x += p.x; g.z += p.z; g.n++;
      groupSums.set(p.group, g);
    }
    this.groupCentroids = new Map();
    for (const [g, s] of groupSums) this.groupCentroids.set(g, { x: s.x / s.n, z: s.z / s.n });

    for (const p of this.people) {
      p.age = Math.min(1e6, p.age + dt);
      const h = world.heightAt(p.x, p.z);
      const slopeHere = world.slopeAt(p.x, p.z);
      if (h < 0.11 || slopeHere > 1.25) {
        this.relocate(p, true);
        continue;
      }
      if (p.state === 'walk') {
        if (!Number.isFinite(p.tx) || !Number.isFinite(p.tz)) {
          p.state = 'idle'; p.timer = 0.5; p.tx = p.tz = null;
          continue;
        }
        let dx = p.tx - p.x, dz = p.tz - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.22) {
          const roll = nextRandom(p);
          if (roll < 0.28) { p.state = 'rest'; p.timer = 4 + nextRandom(p) * 7; }
          else if (roll < 0.46) {
            const neighbor = this.neighborsOf(p).find(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.35);
            if (neighbor) { p.state = 'social'; p.timer = 1.6 + nextRandom(p) * 2.6; }
            else { p.state = 'idle'; p.timer = 0.8 + nextRandom(p) * 1.8; }
          } else { p.state = 'idle'; p.timer = 0.45 + nextRandom(p) * 1.5; }
          p.tx = p.tz = null;
          continue;
        }
        dx /= dist; dz /= dist;

        // Separation from nearby islanders.
        let sx = 0, sz = 0;
        const near = this.neighborsOf(p);
        for (const q of near) {
          const qx = p.x - q.x, qz = p.z - q.z;
          const qd = Math.hypot(qx, qz);
          if (qd > 0.0001 && qd < 0.46) {
            const push = (0.46 - qd) / 0.46;
            sx += (qx / qd) * push; sz += (qz / qd) * push;
          }
        }
        // Obstacle avoidance (trunks and boulders).
        let ox = 0, oz = 0;
        for (const o of this.obstacles.near(p.x + dx * 0.45, p.z + dz * 0.45, 1)) {
          const qx = p.x - o.x, qz = p.z - o.z;
          const qd = Math.hypot(qx, qz);
          const limit = o.radius + 0.42;
          if (qd < limit && qd > 0.001) {
            const push = (limit - qd) / limit;
            ox += (qx / qd) * push * 1.8; oz += (qz / qd) * push * 1.8;
          }
        }
        dx += sx * 1.1 + ox; dz += sz * 1.1 + oz;
        const dlen = Math.hypot(dx, dz) || 1;
        dx /= dlen; dz /= dlen;

        const terrainFactor = 1 / (1 + Math.max(0, slopeHere - 0.25) * 0.75);
        const stepLen = p.speed * p.scale * terrainFactor * dt;
        const nx = p.x + dx * stepLen, nz = p.z + dz * stepLen;
        if (!this.isDry(nx, nz, 1.08)) {
          // Try a small turn before giving up.
          const turn = nextRandom(p) < 0.5 ? 0.9 : -0.9;
          const cs = Math.cos(turn), sn = Math.sin(turn);
          const tx2 = dx * cs - dz * sn, tz2 = dx * sn + dz * cs;
          const nx2 = p.x + tx2 * stepLen, nz2 = p.z + tz2 * stepLen;
          if (this.isDry(nx2, nz2, 1.08)) {
            p.x = nx2; p.z = nz2; p.yaw = Math.atan2(tx2, tz2);
          } else {
            p.state = 'idle'; p.timer = 0.5 + nextRandom(p) * 1.2; p.tx = p.tz = null;
            continue;
          }
        } else {
          p.x = nx; p.z = nz; p.yaw = Math.atan2(dx, dz);
        }
        p.phase += dt * (5.2 + p.speed * 4) * p.scale;
      } else {
        p.timer -= dt;
        // Find someone to face while socialising.
        if (p.state === 'social') {
          const partner = this.neighborsOf(p).find(q => q.state === 'social' && Math.hypot(q.x - p.x, q.z - p.z) < 1.6);
          if (partner) p.yaw = Math.atan2(partner.x - p.x, partner.z - p.z);
          p.phase += dt * 0.7;
        } else if (p.state === 'rest') {
          p.phase += dt * 0.15;
        } else {
          p.phase += dt * 0.35;
        }
        if (p.timer <= 0) {
          if (p.state === 'idle' && nextRandom(p) < 0.22) {
            const neighbor = this.neighborsOf(p).find(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.3);
            if (neighbor) { p.state = 'social'; p.timer = 1.6 + nextRandom(p) * 2.4; continue; }
          }
          if (nextRandom(p) < 0.16) {
            p.state = 'rest'; p.timer = 4 + nextRandom(p) * 6;
            p.tx = p.tz = null;
          } else this.chooseTarget(p);
        }
      }
      // Hard water safety in case of numerical edge cases.
      if (h < 0.17) this.relocate(p, true);
    }
    if (this.people.some(p => p._dead)) {
      this.people = this.people.filter(p => !p._dead);
      this.buildPersonGrid();
    }
    // One gentle separation pass to prevent stacking while idle/resting.
    for (const p of this.people) {
      if (p._dead) continue;
      let px = 0, pz = 0;
      for (const q of this.neighborsOf(p)) {
        const dx = p.x - q.x, dz = p.z - q.z, d = Math.hypot(dx, dz);
        if (d > 0.0001 && d < 0.3) {
          const push = (0.3 - d) * 0.5;
          px += (dx / d) * push; pz += (dz / d) * push;
        }
      }
      if (px || pz) {
        const nx = p.x + px, nz = p.z + pz;
        if (this.isDry(nx, nz, 1.2)) { p.x = nx; p.z = nz; }
      }
    }
    void grid; void size;
  }

  relocate(person, defer = false) {
    const spot = this.findDrySpot(person.x, person.z, 10);
    if (!spot) {
      if (defer) { person._dead = true; return false; }
      const i = this.people.indexOf(person);
      if (i >= 0) this.people.splice(i, 1);
      return false;
    }
    person.x = spot.x; person.z = spot.z;
    person.tx = person.tz = null;
    person.state = 'idle';
    person.timer = 0.4 + nextRandom(person) * 1.2;
    return true;
  }

  terrainChanged(world = this.world) {
    for (const p of [...this.people]) {
      const h = world.heightAt(p.x, p.z);
      const slope = world.slopeAt(p.x, p.z);
      if (h < 0.15 || slope > 1.3 || this.blocked(p.x, p.z, 0.04)) {
        this.relocate(p);
      } else {
        p.tx = null; p.tz = null;
        p.state = 'idle';
        p.timer = 0.25 + nextRandom(p) * 0.9;
      }
    }
    this.accumulator = 0;
  }

  findNearest(x, z, maxDist = 1.5) {
    return this.nearestPerson(x, z, maxDist);
  }

  saveToWorld() {
    this.world.people = this.serialize();
  }
}

export function countPeopleByGroup(people) {
  const groups = new Map();
  for (const p of people) groups.set(p.group, (groups.get(p.group) || 0) + 1);
  return groups;
}

export const PEOPLE_LIMITS = Object.freeze({ max: 220, cell: 0.8 });
