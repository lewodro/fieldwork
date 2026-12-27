/*
 * Grove terrain world: a sparse chunked heightfield at 0.25 m cells.
 * The original 20 m island (81 x 81 samples, -10..10 m) is the core tile and
 * remains byte-compatible with grove-1 projects. Extra chunks are allocated on
 * demand so land can be painted out into the ocean.
 */

import {
  BIOMES, BIOME_IDS, DEFAULT_BIOME, biomeIndex, biomeAt, normalizeBiome
} from './biomes.js';

export const CELL = 0.25;
export const CHUNK_CELLS = 16;
export const CHUNK_SIZE = CELL * CHUNK_CELLS;
export const CORE_MIN = -40;
export const CORE_MAX = 40;
export const CORE_N = 81;
export const MIN_HEIGHT = -30;
export const MAX_HEIGHT = 7;
export const WATER_LEVEL = 0;
export const HISTORY_LIMIT = 40;

export const DEFAULT_SETTINGS = Object.freeze({
  radius: 2.2,
  strength: 0.15,
  hardness: 0.25,
  falloff: 'smooth',
  slopeLimit: 1.2,
  density: 0.5,
  initialPopulation: false,
  biome: DEFAULT_BIOME
});

export const TOOL_IDS = Object.freeze([
  'orbit', 'raise', 'lower', 'smooth', 'flatten', 'expand', 'erode', 'plant', 'clear', 'people'
]);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function normalizeSeed(value) {
  const n = Math.round(Number(value));
  return Number.isFinite(n) ? clamp(n, 1, 99999) : 42;
}

export function normalizeSettings(input = {}) {
  const n = (key, lo, hi) => {
    const value = Number(input[key]);
    return Number.isFinite(value) ? clamp(value, lo, hi) : DEFAULT_SETTINGS[key];
  };
  return {
    radius: n('radius', 0.5, 8),
    strength: n('strength', 0.01, 1),
    hardness: n('hardness', 0, 1),
    falloff: input.falloff === 'linear' ? 'linear' : 'smooth',
    slopeLimit: n('slopeLimit', 0.35, 4),
    density: n('density', 0.1, 1),
    initialPopulation: Boolean(input.initialPopulation),
    biome: normalizeBiome(input.biome === undefined ? DEFAULT_BIOME : input.biome)
  };
}

const BIOME_KERNEL = [1, 4, 6, 4, 1];
const DEFAULT_BIOME_INDEX = biomeIndex(DEFAULT_BIOME);

/* -------------------------------------------------------------------------- */
/* Deterministic hash and value noise                                          */

export function hashCell(ix, iz, seed = 0, salt = 0) {
  let n = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^
    Math.imul(seed | 0, 1442695041) ^ Math.imul(salt | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}

export function valueNoise(x, z, seed = 0, salt = 0) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hashCell(ix, iz, seed, salt), b = hashCell(ix + 1, iz, seed, salt);
  const c = hashCell(ix, iz + 1, seed, salt), d = hashCell(ix + 1, iz + 1, seed, salt);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}

export function fbm2(x, z, seed = 0, octaves = 3, salt = 0) {
  let sum = 0, amp = 0.5, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, z * freq, seed, salt + i * 17) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

export function falloffWeight(r, hardness = 0.25, mode = 'smooth') {
  if (r >= 1) return 0;
  if (r <= 0) return 1;
  if (mode === 'linear') return 1 - r;
  const h = clamp(hardness, 0, 0.98);
  if (r <= h) return 1;
  const u = clamp((1 - r) / Math.max(1e-4, 1 - h), 0, 1);
  return u * u * (3 - 2 * u);
}

/* -------------------------------------------------------------------------- */
/* Original island formula (kept for the 20 m core tile)                       */

export function islandHeightAt(x, z, seed = 42) {
  const zz = z + 13;
  const hill = 1.35 * (
    0.10 * Math.sin(x * 1.15 + zz * 0.5 + seed) +
    0.14 * Math.sin(0.47 * x - 0.59 * zz) +
    zz * (0.049 * Math.sin(0.28 * x + 0.106 * zz + seed) +
      0.032 * Math.cos(0.19 * x - 0.24 * zz + seed))
  ) + 0.3 * 0.035 * Math.sin(x * 2.7 + zz * 3.1 + seed);
  const rim = Math.hypot(x, z) + 0.5 * Math.sin(x + seed) + 0.42 * Math.cos(z * 1.5);
  // A wide beach shelf and a smooth underwater drop keep new coastlines
  // walkable and natural. Old saved projects are overlaid exactly on load.
  const beach = smoothstep(5.0, 8.8, rim);
  const ocean = smoothstep(8.2, 13.0, rim);
  const basin = -2.15 * Math.exp(-((x - 1) ** 2 / 10 + (z - 1) ** 2 / 6)) * (1 - ocean);
  const h = (1.55 + hill) * (1 - beach) - 5.8 * ocean + basin;
  return clamp(h, MIN_HEIGHT, MAX_HEIGHT);
}

export function proceduralHeight(ix, iz, seed = 42) {
  return islandHeightAt(ix * CELL, iz * CELL, seed);
}

export function proceduralTree(ix, iz, seed = 42) {
  if (ix < CORE_MIN || ix > CORE_MAX || iz < CORE_MIN || iz > CORE_MAX) return 0;
  const x = ix * CELL, z = iz * CELL;
  return Math.sin(x * 0.7 + seed) + Math.cos(z * 0.8) > 0.7 && z < 4 ? 1 : 0;
}

export function proceduralCleared() {
  return 0;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */

export const chunkKey = (cx, cz) => cx + ',' + cz;
export const chunkOf = v => Math.floor(v / CHUNK_CELLS);
const cellKey = (ix, iz) => ix + ',' + iz;
const ownerLocal = v => {
  const c = Math.floor(v / CHUNK_CELLS);
  return [c, v - c * CHUNK_CELLS];
};
const localKey = (lx, lz) => lz * CHUNK_CELLS + lx;

export function coreIndex(ix, iz) {
  return (iz - CORE_MIN) * CORE_N + (ix - CORE_MIN);
}

/* -------------------------------------------------------------------------- */
/* Heightfield sampling from a snapshot or the live world                      */

function heightFromChunks(chunks, seed, ix, iz) {
  const [cx, lx] = ownerLocal(ix);
  const [cz, lz] = ownerLocal(iz);
  const chunk = chunks.get(chunkKey(cx, cz));
  if (chunk) return chunk.h[localKey(lx, lz)];
  return proceduralHeight(ix, iz, seed);
}

function treeFromChunks(chunks, seed, ix, iz) {
  const [cx, lx] = ownerLocal(ix);
  const [cz, lz] = ownerLocal(iz);
  const chunk = chunks.get(chunkKey(cx, cz));
  if (chunk) return chunk.t[localKey(lx, lz)];
  return proceduralTree(ix, iz, seed);
}

function clearedFromChunks(chunks, seed, ix, iz) {
  const [cx, lx] = ownerLocal(ix);
  const [cz, lz] = ownerLocal(iz);
  const chunk = chunks.get(chunkKey(cx, cz));
  if (chunk) return chunk.c[localKey(lx, lz)];
  return 0;
}

export function sampleHeightChunks(chunks, seed, x, z) {
  const u = x / CELL, v = z / CELL;
  const ix = Math.floor(u), iz = Math.floor(v);
  const fx = u - ix, fz = v - iz;
  const a = heightFromChunks(chunks, seed, ix, iz);
  const b = heightFromChunks(chunks, seed, ix + 1, iz);
  const c = heightFromChunks(chunks, seed, ix, iz + 1);
  const d = heightFromChunks(chunks, seed, ix + 1, iz + 1);
  const top = a + (b - a) * fx;
  const bottom = c + (d - c) * fx;
  return top + (bottom - top) * fz;
}

export function sampleCellChunks(chunks, seed, ix, iz) {
  return heightFromChunks(chunks, seed, ix, iz);
}

function sampleSource(source, x, z) {
  return sampleHeightChunks(source.chunks, source.seed, x, z);
}

function sampleSourceCell(source, ix, iz) {
  return heightFromChunks(source.chunks, source.seed, ix, iz);
}

/* -------------------------------------------------------------------------- */
/* World                                                                       */

export class GroveWorld {
  constructor(seed = 42) {
    this.seed = normalizeSeed(seed);
    this.settings = { ...DEFAULT_SETTINGS };
    this.chunks = new Map();
    this.people = [];
    this.dirty = new Set();
    this.fullDirty = true;
    this.undoStack = [];
    this.redoStack = [];
    this.version = 0;
    this._biomeCache = new Map();
    this._biomeCacheVersion = -1;
    for (let cz = -3; cz <= 2; cz++) for (let cx = -3; cx <= 2; cx++) this.ensureChunk(cx, cz);
  }

  ensureChunk(cx, cz) {
    const key = chunkKey(cx, cz);
    let chunk = this.chunks.get(key);
    if (chunk) return chunk;
    const n = CHUNK_CELLS * CHUNK_CELLS;
    const h = new Float32Array(n);
    const t = new Uint8Array(n);
    const c = new Uint8Array(n);
    const b = new Uint8Array(n);
    const activeBiome = biomeIndex(this.settings.biome);
    for (let lz = 0; lz < CHUNK_CELLS; lz++) {
      for (let lx = 0; lx < CHUNK_CELLS; lx++) {
        const ix = cx * CHUNK_CELLS + lx, iz = cz * CHUNK_CELLS + lz;
        const k = localKey(lx, lz);
        h[k] = proceduralHeight(ix, iz, this.seed);
        t[k] = proceduralTree(ix, iz, this.seed);
        c[k] = proceduralCleared(ix, iz, this.seed);
        b[k] = activeBiome;
      }
    }
    chunk = { cx, cz, h, t, c, b };
    this.chunks.set(key, chunk);
    return chunk;
  }

  getHeightCell(ix, iz) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    return chunk ? chunk.h[localKey(lx, lz)] : proceduralHeight(ix, iz, this.seed);
  }

  getTreeCell(ix, iz) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    return chunk ? chunk.t[localKey(lx, lz)] : proceduralTree(ix, iz, this.seed);
  }

  getClearedCell(ix, iz) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    return chunk ? chunk.c[localKey(lx, lz)] : 0;
  }

  setHeightCell(ix, iz, value) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.ensureChunk(cx, cz);
    chunk.h[localKey(lx, lz)] = value;
  }

  setTreeCell(ix, iz, value) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.ensureChunk(cx, cz);
    chunk.t[localKey(lx, lz)] = value ? 1 : 0;
  }

  setClearedCell(ix, iz, value) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.ensureChunk(cx, cz);
    chunk.c[localKey(lx, lz)] = value ? 1 : 0;
  }

  getBiomeCell(ix, iz) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.chunks.get(chunkKey(cx, cz));
    if (!chunk) return DEFAULT_BIOME_INDEX;
    return chunk.b ? chunk.b[localKey(lx, lz)] : DEFAULT_BIOME_INDEX;
  }

  setBiomeCell(ix, iz, value) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const chunk = this.ensureChunk(cx, cz);
    const idx = typeof value === 'number' ? Math.max(0, Math.min(BIOMES.length - 1, value | 0)) : biomeIndex(value);
    const k = localKey(lx, lz);
    if (chunk.b[k] !== idx) {
      chunk.b[k] = idx;
      this._biomeCache.clear();
      this._biomeCacheVersion = -1;
      return true;
    }
    return false;
  }

  clearBiomeCache() {
    this._biomeCache.clear();
    this._biomeCacheVersion = -1;
  }

  // Smooth splat-like biome weights at a cell: 5x5 binomial filter over biome ids.
  getBiomeMixCell(ix, iz) {
    if (this._biomeCacheVersion !== this.version) {
      this._biomeCache.clear();
      this._biomeCacheVersion = this.version;
    }
    const key = ix + ',' + iz;
    let mix = this._biomeCache.get(key);
    if (mix) return mix;
    const counts = new Float64Array(BIOMES.length);
    let total = 0;
    for (let dz = -2; dz <= 2; dz++) {
      const wz = BIOME_KERNEL[dz + 2];
      for (let dx = -2; dx <= 2; dx++) {
        const w = wz * BIOME_KERNEL[dx + 2];
        const bi = this.getBiomeCell(ix + dx, iz + dz);
        counts[bi] += w;
        total += w;
      }
    }
    mix = new Float32Array(BIOMES.length);
    for (let i = 0; i < mix.length; i++) mix[i] = counts[i] / total;
    this._biomeCache.set(key, mix);
    return mix;
  }

  biomeMixAt(x, z) {
    return this.getBiomeMixCell(Math.round(x / CELL), Math.round(z / CELL));
  }

  dominantBiomeAtCell(ix, iz) {
    const mix = this.getBiomeMixCell(ix, iz);
    let best = 0;
    for (let i = 1; i < mix.length; i++) if (mix[i] > mix[best]) best = i;
    return best;
  }

  // Fill every existing and future cell with one biome (generator preset / Apply button).
  applyBiomeToIsland(value) {
    const id = normalizeBiome(value);
    const idx = biomeIndex(id);
    let changed = 0;
    for (const [key, chunk] of this.chunks) {
      if (!chunk.b) chunk.b = new Uint8Array(CHUNK_CELLS * CHUNK_CELLS);
      let touched = false;
      for (let k = 0; k < chunk.b.length; k++) {
        if (chunk.b[k] !== idx) { chunk.b[k] = idx; changed++; touched = true; }
      }
      if (touched) this.dirty.add(key);
    }
    this.settings.biome = id;
    this.clearBiomeCache();
    this.fullDirty = true;
    if (changed) this.version++;
    return changed;
  }

  biomeSummary(limit = BIOMES.length) {
    const counts = new Array(BIOMES.length).fill(0);
    for (const chunk of this.chunks.values()) {
      if (!chunk.b) continue;
      for (let k = 0; k < chunk.b.length; k++) counts[chunk.b[k]]++;
    }
    const total = counts.reduce((a, b) => a + b, 0) || 1;
    return counts.map((count, index) => ({
      id: BIOMES[index].id, name: biomeAt(index).name, count, share: count / total
    })).filter(entry => entry.count > 0).slice(0, limit);
  }

  heightAt(x, z) {
    return sampleHeightChunks(this.chunks, this.seed, x, z);
  }

  normalAtCell(ix, iz) {
    const dx = (this.getHeightCell(ix + 1, iz) - this.getHeightCell(ix - 1, iz)) / (2 * CELL);
    const dz = (this.getHeightCell(ix, iz + 1) - this.getHeightCell(ix, iz - 1)) / (2 * CELL);
    const len = Math.hypot(dx, 1, dz);
    return { x: -dx / len, y: 1 / len, z: -dz / len };
  }

  slopeAtCell(ix, iz) {
    const dx = (this.getHeightCell(ix + 1, iz) - this.getHeightCell(ix - 1, iz)) / (2 * CELL);
    const dz = (this.getHeightCell(ix, iz + 1) - this.getHeightCell(ix, iz - 1)) / (2 * CELL);
    return Math.hypot(dx, dz);
  }

  slopeAt(x, z) {
    return this.slopeAtCell(Math.round(x / CELL), Math.round(z / CELL));
  }

  moistureAt(x, z) {
    const h = this.heightAt(x, z);
    return clamp(fbm2(x * 0.42, z * 0.42, this.seed, 2, 41) * 0.65 +
      (1 - smoothstep(0.15, 2.3, h)) * 0.45, 0, 1);
  }

  shoreDistance(x, z) {
    const h = this.heightAt(x, z);
    if (h <= 0) return 0;
    const slope = Math.max(0.05, this.slopeAt(x, z));
    return Math.min(4, h / slope);
  }

  markDirtyCell(ix, iz) {
    const [cx, lx] = ownerLocal(ix);
    const [cz, lz] = ownerLocal(iz);
    const xList = [cx], zList = [cz];
    if (lx <= 1) xList.push(cx - 1);
    if (lx >= CHUNK_CELLS - 2) xList.push(cx + 1);
    if (lz <= 1) zList.push(cz - 1);
    if (lz >= CHUNK_CELLS - 2) zList.push(cz + 1);
    for (const x of xList) for (const z of zList) this.dirty.add(chunkKey(x, z));
  }

  consumeDirty() {
    const keys = [...this.dirty];
    this.dirty.clear();
    const full = this.fullDirty;
    this.fullDirty = false;
    return { keys, full };
  }

  /* ---------------------------------------------------------------------- */
  /* Snapshots and history                                                   */

  snapshot() {
    const chunks = new Map();
    for (const [key, chunk] of this.chunks) {
      chunks.set(key, {
        cx: chunk.cx, cz: chunk.cz, h: chunk.h.slice(), t: chunk.t.slice(), c: chunk.c.slice(),
        b: chunk.b ? chunk.b.slice() : new Uint8Array(CHUNK_CELLS * CHUNK_CELLS)
      });
    }
    return {
      seed: this.seed,
      settings: { ...this.settings },
      chunks,
      people: structuredClone(this.people)
    };
  }

  restore(snapshot) {
    this.seed = normalizeSeed(snapshot.seed);
    this.settings = normalizeSettings(snapshot.settings);
    this.chunks = new Map();
    for (const [key, chunk] of snapshot.chunks) {
      const [cx, cz] = key.split(',').map(Number);
      this.chunks.set(key, {
        cx: Number.isInteger(chunk.cx) ? chunk.cx : cx,
        cz: Number.isInteger(chunk.cz) ? chunk.cz : cz,
        h: chunk.h.slice(), t: chunk.t.slice(), c: chunk.c.slice(),
        b: chunk.b ? chunk.b.slice() : new Uint8Array(CHUNK_CELLS * CHUNK_CELLS).fill(DEFAULT_BIOME_INDEX)
      });
    }
    this.people = structuredClone(snapshot.people || []);
    this.dirty.clear();
    this.fullDirty = true;
    this.version++;
    this.clearBiomeCache();
  }

  pushUndo(before) {
    this.undoStack.push(before);
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  checkpoint() {
    this.pushUndo(this.snapshot());
  }

  commitStroke(before, changed) {
    if (changed) this.pushUndo(before);
  }

  canUndo() { return this.undoStack.length > 0; }
  canRedo() { return this.redoStack.length > 0; }

  undo() {
    if (!this.undoStack.length) return false;
    this.redoStack.push(this.snapshot());
    this.restore(this.undoStack.pop());
    return true;
  }

  redo() {
    if (!this.redoStack.length) return false;
    this.undoStack.push(this.snapshot());
    this.restore(this.redoStack.pop());
    return true;
  }

  /* ---------------------------------------------------------------------- */
  /* Brushes                                                                 */

  brushCells(x, z, radius) {
    const span = Math.ceil(radius / CELL) + 1;
    const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
    return { span, cx, cz };
  }

  applyBrush(tool, target, options = {}, dt = 0, stroke = null) {
    const settings = normalizeSettings({ ...this.settings, ...options });
    const radius = settings.radius;
    const hardness = settings.hardness;
    const dtClamped = clamp(Number(dt) || 0, 0, 0.1);
    const x = Number(target.x), z = Number(target.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { changed: false, count: 0 };
    if (tool === 'orbit' || tool === 'people') return { changed: false, count: 0 };

    if (tool === 'biome') {
      const targetBiome = biomeIndex(settings.biome);
      const threshold = 0.18 + (1 - Math.min(1, settings.strength * 3)) * 0.45;
      const span = Math.ceil(radius / CELL) + 1;
      const cx = Math.round(x / CELL), cz = Math.round(z / CELL);
      let changed = 0;
      for (let iz = cz - span; iz <= cz + span; iz++) {
        for (let ix = cx - span; ix <= cx + span; ix++) {
          const dx = ix * CELL - x, dz = iz * CELL - z;
          const r = Math.hypot(dx, dz) / radius;
          if (r >= 1) continue;
          const w = falloffWeight(r, hardness, settings.falloff);
          if (w <= threshold) continue;
          if (w < 0.6 && hashCell(ix, iz, this.seed, 733) > w) continue;
          if (this.setBiomeCell(ix, iz, targetBiome)) {
            this.markDirtyCell(ix, iz);
            changed++;
          }
        }
      }
      if (changed) this.version++;
      return { changed: changed > 0, count: changed };
    }

    const isMask = tool === 'plant' || tool === 'clear';
    const source = stroke && stroke.source ? stroke.source : null;
    const smoothSource = tool === 'smooth' ? (source || this.snapshot()) : null;
    const { span, cx, cz } = this.brushCells(x, z, radius);
    const candidates = new Map();
    const pre = new Map();
    let maskChanged = 0;

    for (let iz = cz - span; iz <= cz + span; iz++) {
      for (let ix = cx - span; ix <= cx + span; ix++) {
        const dx = ix * CELL - x, dz = iz * CELL - z;
        const r = Math.hypot(dx, dz) / radius;
        if (r >= 1) continue;
        const w = falloffWeight(r, hardness, settings.falloff);
        if (w <= 0.0001) continue;
        const key = cellKey(ix, iz);

        if (isMask) {
          if (w < 0.08) continue;
          const chunk = this.ensureChunk(chunkOf(ix), chunkOf(iz));
          const lx = ix - chunk.cx * CHUNK_CELLS, lz = iz - chunk.cz * CHUNK_CELLS;
          const k = localKey(lx, lz);
          const beforeT = chunk.t[k], beforeC = chunk.c[k];
          if (tool === 'plant') { chunk.t[k] = 1; chunk.c[k] = 0; }
          else { chunk.t[k] = 0; chunk.c[k] = 1; }
          if (beforeT !== chunk.t[k] || beforeC !== chunk.c[k]) {
            maskChanged++;
            this.markDirtyCell(ix, iz);
          }
          continue;
        }

        const h = this.getHeightCell(ix, iz);
        pre.set(key, h);
        let candidate = h;
        if (tool === 'raise' || tool === 'lower') {
          const sign = tool === 'raise' ? 1 : -1;
          candidate = h + sign * 2.0 * settings.strength * w * dtClamped;
        } else if (tool === 'smooth') {
          const src = smoothSource;
          const avg = 0.25 * (
            sampleSourceCell(src, ix - 1, iz) + sampleSourceCell(src, ix + 1, iz) +
            sampleSourceCell(src, ix, iz - 1) + sampleSourceCell(src, ix, iz + 1)
          );
          const factor = 1 - Math.exp(-4.5 * settings.strength * w * dtClamped);
          candidate = h + (avg - h) * factor;
        } else if (tool === 'flatten') {
          const level = clamp(Number.isFinite(stroke?.level) ? stroke.level : target.y ?? this.heightAt(x, z),
            MIN_HEIGHT, MAX_HEIGHT);
          const factor = 1 - Math.exp(-6.0 * settings.strength * w * dtClamped);
          candidate = h + (level - h) * factor;
        } else if (tool === 'erode') {
          const nh = [
            this.getHeightCell(ix - 1, iz), this.getHeightCell(ix + 1, iz),
            this.getHeightCell(ix, iz - 1), this.getHeightCell(ix, iz + 1)
          ];
          const avg = (nh[0] + nh[1] + nh[2] + nh[3]) / 4;
          const minN = Math.min(...nh);
          const goal = h > avg ? avg * 0.55 + minN * 0.45 : avg;
          const factor = 1 - Math.exp(-3.5 * settings.strength * w * dtClamped);
          candidate = h + (goal - h) * factor * (h > avg ? 1 : 0.45);
        } else if (tool === 'expand') {
          const base = 0.46 + 0.24 * valueNoise(x * 0.55, z * 0.55, this.seed, 91) +
            0.12 * valueNoise(x * 1.35, z * 1.35, this.seed, 7);
          const shape = 1 - smoothstep(0.58, 1.0, r);
          const fill = 0.35 + 0.65 * Math.min(1, settings.strength * 3);
          const desired = base * shape * fill;
          const goal = Math.max(h, desired);
          const factor = 1 - Math.exp(-16 * w * dtClamped);
          candidate = h + (goal - h) * factor;
        } else {
          continue;
        }
        candidates.set(key, { ix, iz, h: candidate, pre: h });
      }
    }

    if (isMask) {
      if (maskChanged) this.version++;
      return { changed: maskChanged > 0, count: maskChanged };
    }
    if (!candidates.size) return { changed: false, count: 0 };

    // Slope constraint. Existing steepness is never made worse; new height
    // differences are capped at slopeLimit metres per metre (CELL * slopeLimit).
    const maxStep = settings.slopeLimit * CELL;
    const valueAt = (key, ix, iz) => {
      const c = candidates.get(key);
      if (c) return c.h;
      const p = pre.get(key);
      return p !== undefined ? p : this.getHeightCell(ix, iz);
    };
    // Expand Land fills from the seafloor toward a gentle beach profile. The
    // submerged side of a new shore is allowed to be steep; the dry beach
    // itself is smooth because the profile is smooth.
    for (let pass = 0; pass < (tool === 'expand' ? 0 : 3); pass++) {
      for (const [key, item] of candidates) {
        const { ix, iz, pre: preH } = item;
        const neighbors = [
          ['x', ix - 1, iz], ['x', ix + 1, iz], ['x', ix, iz - 1], ['x', ix, iz + 1]
        ];
        let minN = Infinity, maxN = -Infinity;
        for (const [, nix, niz] of neighbors) {
          const v = valueAt(cellKey(nix, niz), nix, niz);
          if (v < minN) minN = v;
          if (v > maxN) maxN = v;
        }
        const upper = Math.max(preH, minN + maxStep);
        const lower = Math.min(preH, maxN - maxStep);
        item.h = clamp(clamp(item.h, lower, upper), MIN_HEIGHT, MAX_HEIGHT);
      }
    }

    let changed = 0;
    const activeBiomeIndex = biomeIndex(settings.biome);
    const paintNewLand = tool === 'expand' && activeBiomeIndex !== DEFAULT_BIOME_INDEX;
    for (const [key, item] of candidates) {
      if (Math.abs(item.h - item.pre) <= 1e-5) continue;
      this.setHeightCell(item.ix, item.iz, item.h);
      // Expand Land grows new land in the active generator biome.
      if (paintNewLand && item.pre < 0.06 && item.h > 0.03) this.setBiomeCell(item.ix, item.iz, activeBiomeIndex);
      this.markDirtyCell(item.ix, item.iz);
      changed++;
    }
    if (changed) this.version++;
    return { changed: changed > 0, count: changed };
  }

  /* ---------------------------------------------------------------------- */
  /* Heightfield raycast (stable stroke targeting and hover preview)         */

  pick(ray, { source = null, tool = 'raise', maxDist = 220 } = {}) {
    const origin = ray.origin, dir = ray.direction;
    const sample = source
      ? ((px, pz) => sampleSource(source, px, pz))
      : ((px, pz) => this.heightAt(px, pz));
    const heightAtPoint = sample;

    let terrainHit = null;
    let tPrev = 0;
    const startY = origin.y;
    if (startY > MAX_HEIGHT + 0.5 && dir.y < -1e-5) {
      tPrev = Math.max(0, (startY - (MAX_HEIGHT + 0.25)) / -dir.y);
    }
    let prevT = tPrev;
    let prevF = (origin.y + dir.y * tPrev) - heightAtPoint(origin.x + dir.x * tPrev, origin.z + dir.z * tPrev);
    if (prevF <= 0) {
      terrainHit = {
        x: origin.x + dir.x * tPrev, y: origin.y + dir.y * tPrev, z: origin.z + dir.z * tPrev
      };
    } else {
      const step = 0.14;
      for (let t = tPrev + step; t <= maxDist; t += step) {
        const px = origin.x + dir.x * t, py = origin.y + dir.y * t, pz = origin.z + dir.z * t;
        const f = py - heightAtPoint(px, pz);
        if (f <= 0) {
          let lo = prevT, hi = t;
          for (let i = 0; i < 10; i++) {
            const mid = (lo + hi) * 0.5;
            const my = origin.y + dir.y * mid;
            const mf = my - heightAtPoint(origin.x + dir.x * mid, origin.z + dir.z * mid);
            if (mf <= 0) hi = mid; else lo = mid;
          }
          const tHit = (lo + hi) * 0.5;
          terrainHit = {
            x: origin.x + dir.x * tHit, y: origin.y + dir.y * tHit, z: origin.z + dir.z * tHit
          };
          break;
        }
        prevT = t; prevF = f;
        if (py < MIN_HEIGHT - 2) break;
      }
    }

    let waterHit = null;
    if (dir.y < -1e-6) {
      const tW = (WATER_LEVEL - origin.y) / dir.y;
      if (tW >= 0 && tW <= maxDist) {
        waterHit = { x: origin.x + dir.x * tW, y: WATER_LEVEL, z: origin.z + dir.z * tW, water: true };
      }
    }

    if (tool === 'expand') {
      if (terrainHit && terrainHit.y >= WATER_LEVEL + 0.03) return { ...terrainHit, water: false };
      if (waterHit) {
        waterHit.terrain = terrainHit ? heightAtPoint(waterHit.x, waterHit.z) : null;
        return waterHit;
      }
      if (terrainHit) return { ...terrainHit, water: false };
      return null;
    }
    if (terrainHit) return { ...terrainHit, water: terrainHit.y <= WATER_LEVEL };
    if (waterHit) return waterHit;
    return null;
  }

  /* ---------------------------------------------------------------------- */
  /* Project serialization                                                   */

  toProject(extra = {}) {
    const heights = new Array(CORE_N * CORE_N);
    const trees = new Array(CORE_N * CORE_N);
    const cleared = new Array(CORE_N * CORE_N);
    const biomes = new Array(CORE_N * CORE_N);
    let biomeDirty = false;
    for (let iz = CORE_MIN; iz <= CORE_MAX; iz++) {
      for (let ix = CORE_MIN; ix <= CORE_MAX; ix++) {
        const k = coreIndex(ix, iz);
        heights[k] = this.getHeightCell(ix, iz);
        trees[k] = this.getTreeCell(ix, iz);
        cleared[k] = this.getClearedCell(ix, iz);
        const cellBiome = this.getBiomeCell(ix, iz);
        biomes[k] = cellBiome;
        if (cellBiome !== DEFAULT_BIOME_INDEX) biomeDirty = true;
      }
    }
    const chunks = [];
    const sorted = [...this.chunks.values()].sort((a, b) => a.cz - b.cz || a.cx - b.cx);
    for (const chunk of sorted) {
      let differs = false;
      const h = new Array(CHUNK_CELLS * CHUNK_CELLS);
      const t = new Array(CHUNK_CELLS * CHUNK_CELLS);
      const c = new Array(CHUNK_CELLS * CHUNK_CELLS);
      const b = new Array(CHUNK_CELLS * CHUNK_CELLS);
      for (let lz = 0; lz < CHUNK_CELLS; lz++) {
        for (let lx = 0; lx < CHUNK_CELLS; lx++) {
          const k = localKey(lx, lz);
          h[k] = chunk.h[k]; t[k] = chunk.t[k]; c[k] = chunk.c[k];
          b[k] = chunk.b ? chunk.b[k] : DEFAULT_BIOME_INDEX;
          const ix = chunk.cx * CHUNK_CELLS + lx, iz = chunk.cz * CHUNK_CELLS + lz;
          const inCore = ix >= CORE_MIN && ix <= CORE_MAX && iz >= CORE_MIN && iz <= CORE_MAX;
          if (!inCore) {
            if (Math.abs(chunk.h[k] - proceduralHeight(ix, iz, this.seed)) > 1e-5 ||
              chunk.t[k] !== proceduralTree(ix, iz, this.seed) ||
              chunk.c[k] !== 0) differs = true;
          }
        }
      }
      if (differs) chunks.push({ x: chunk.cx, z: chunk.cz, h, t, c, b });
    }
    const project = {
      format: 'grove-1',
      revision: 2,
      seed: this.seed,
      weather: extra.weather ?? 'fair',
      bearing: extra.bearing ?? 249,
      heights,
      trees,
      cleared,
      chunks,
      people: structuredClone(this.people),
      settings: { ...this.settings }
    };
    if (biomeDirty) project.biomes = biomes;
    return project;
  }

  static fromProject(project) {
    const world = new GroveWorld(project.seed);
    world.chunks.clear();
    // Fill legacy chunks with the default biome first; biome arrays are overlaid below.
    world.settings = normalizeSettings({ ...project.settings, biome: DEFAULT_BIOME });
    world.dirty.clear();
    world.fullDirty = true;
    world.clearBiomeCache();
    // Load expanded chunks first, then overlay the 81 x 81 core which is the
    // compatibility contract for old grove-1 projects.
    if (Array.isArray(project.chunks)) {
      for (const entry of project.chunks) {
        if (!entry || !Number.isInteger(entry.x) || !Number.isInteger(entry.z) ||
          !Array.isArray(entry.h) || entry.h.length !== CHUNK_CELLS * CHUNK_CELLS ||
          !Array.isArray(entry.t) || entry.t.length !== CHUNK_CELLS * CHUNK_CELLS) continue;
        const chunk = world.ensureChunk(entry.x, entry.z);
        for (let k = 0; k < CHUNK_CELLS * CHUNK_CELLS; k++) {
          chunk.h[k] = clamp(Number(entry.h[k]), MIN_HEIGHT, MAX_HEIGHT);
          chunk.t[k] = entry.t[k] ? 1 : 0;
          chunk.c[k] = entry.c && entry.c[k] ? 1 : 0;
          if (Array.isArray(entry.b) && entry.b.length === CHUNK_CELLS * CHUNK_CELLS) {
            const bi = Math.round(Number(entry.b[k]));
            chunk.b[k] = Number.isInteger(bi) ? clamp(bi, 0, BIOMES.length - 1) : DEFAULT_BIOME_INDEX;
          }
        }
      }
    }
    for (let cz = -3; cz <= 2; cz++) for (let cx = -3; cx <= 2; cx++) world.ensureChunk(cx, cz);
    const heights = project.heights;
    const trees = project.trees;
    const cleared = project.cleared;
    const biomes = project.biomes;
    for (let iz = CORE_MIN; iz <= CORE_MAX; iz++) {
      for (let ix = CORE_MIN; ix <= CORE_MAX; ix++) {
        const k = coreIndex(ix, iz);
        world.setHeightCell(ix, iz, clamp(Number(heights[k]), MIN_HEIGHT, MAX_HEIGHT));
        if (Array.isArray(trees)) world.setTreeCell(ix, iz, trees[k] ? 1 : 0);
        if (Array.isArray(cleared)) world.setClearedCell(ix, iz, cleared[k] ? 1 : 0);
        if (Array.isArray(biomes) && biomes.length === CORE_N * CORE_N) {
          const bi = Math.round(Number(biomes[k]));
          world.setBiomeCell(ix, iz, Number.isInteger(bi) ? clamp(bi, 0, BIOMES.length - 1) : DEFAULT_BIOME_INDEX);
        }
      }
    }
    world.settings = normalizeSettings(project.settings);
    world.people = Array.isArray(project.people) ? structuredClone(project.people) : [];
    world.undoStack = [];
    world.redoStack = [];
    world.version++;
    world.fullDirty = true;
    world.clearBiomeCache();
    return world;
  }
}

export function validateProjectFile(project) {
  if (!project || typeof project !== 'object') return 'Not a Grove project.';
  if (project.format !== 'grove-1') return 'Expected a grove-1 project.';
  if (!Number.isInteger(project.seed) || project.seed < 1 || project.seed > 99999) return 'Seed must be 1–99999.';
  if (!Number.isInteger(project.bearing) || project.bearing < 0 || project.bearing > 359) return 'Bearing must be 0–359.';
  if (!['fair', 'rain', 'fog', 'storm', 'snow'].includes(project.weather)) return 'Unknown weather preset.';
  const isGrid = (a, test) => Array.isArray(a) && a.length === CORE_N * CORE_N && a.every(test);
  if (!isGrid(project.heights, y => Number.isFinite(y) && y >= -35 && y <= 12)) return 'Heights are invalid.';
  if (!isGrid(project.trees, v => v === 0 || v === 1)) return 'Tree mask is invalid.';
  if (project.cleared !== undefined && !isGrid(project.cleared, v => v === 0 || v === 1)) return 'Clear mask is invalid.';
  if (project.chunks !== undefined) {
    if (!Array.isArray(project.chunks) || project.chunks.length > 4096) return 'Expansion chunks are invalid.';
    for (const entry of project.chunks) {
      if (!entry || !Number.isInteger(entry.x) || !Number.isInteger(entry.z) ||
        !Array.isArray(entry.h) || entry.h.length !== CHUNK_CELLS * CHUNK_CELLS ||
        !entry.h.every(y => Number.isFinite(y) && y >= MIN_HEIGHT && y <= MAX_HEIGHT) ||
        !Array.isArray(entry.t) || entry.t.length !== CHUNK_CELLS * CHUNK_CELLS ||
        !entry.t.every(v => v === 0 || v === 1)) return 'Expansion chunk data is invalid.';
      if (entry.b !== undefined && (!Array.isArray(entry.b) || entry.b.length !== CHUNK_CELLS * CHUNK_CELLS ||
        !entry.b.every(v => Number.isInteger(v) && v >= 0 && v < BIOMES.length))) return 'Expansion chunk biome data is invalid.';
    }
  }
  if (project.biomes !== undefined) {
    if (!isGrid(project.biomes, v => Number.isInteger(v) && v >= 0 && v < BIOMES.length)) return 'Biome map is invalid.';
  }
  if (project.settings !== undefined) {
    if (!project.settings || typeof project.settings !== 'object') return 'Settings are invalid.';
    if (project.settings.biome !== undefined && !BIOME_IDS.includes(project.settings.biome)) return 'Unknown biome preset.';
  }
  if (project.people !== undefined && !Array.isArray(project.people)) return 'People data is invalid.';
  return null;
}
