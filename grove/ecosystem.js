/*
 * Deterministic ecosystem placement for Grove.
 * Placement depends only on terrain, masks, biome splat weights, seed and cell
 * hashes, so saved projects reproduce the same forests, ground flora, flowers
 * and biome-specific vegetation.
 */

import { CELL, CHUNK_CELLS, hashCell, smoothstep } from './world.js';
import {
  BIOMES, GROUND_SPECIES, blendBiomeColor, jitterColor, biomeIndex, DEFAULT_BIOME
} from './biomes.js';

export const FLOWER_COLORS = Object.freeze([
  0xf4efe0, 0xf2cf6b, 0xe8a7b4, 0xb9a3df, 0x9ec9e8, 0xf0b37a
]);

export const ECOSYSTEM_SPECIES = Object.freeze({
  pine: { variants: 3, sway: 0.42 },
  deciduous: { sway: 0.55 },
  birch: { sway: 0.5 },
  bush: { sway: 0.25 },
  rock: { sway: 0 },
  grass: { sway: 1 },
  flower: { sway: 0.85 },
  fern: { sway: 0.8 }, shrub: { sway: 0.6 }, vine: { sway: 0.35 },
  tuft: { sway: 1.1 }, petal: { sway: 0 }, reed: { sway: 0.9 },
  dryStalk: { sway: 1.0 }, sedge: { sway: 0.7 }, evergreen: { sway: 0.4 },
  cattail: { sway: 0.8 }, moss: { sway: 0.1 }, lilypad: { sway: 0.15 },
  crystal: { sway: 0.5 }, sunreed: { sway: 0.45 }, succulent: { sway: 0.2 },
  icereed: { sway: 0.35 }
});

export const GROUND_SCALE = Object.freeze({
  fern: [0.8, 1.3], shrub: [0.72, 1.08], vine: [0.9, 1.5], tuft: [0.7, 1.05],
  petal: [0.75, 1.3], grass: [0.58, 1.2], reed: [0.85, 1.25], dryStalk: [0.82, 1.25],
  sedge: [0.7, 1.05], evergreen: [0.62, 1.0], cattail: [0.82, 1.2], moss: [0.8, 1.35],
  lilypad: [0.75, 1.3], crystal: [0.8, 1.35], sunreed: [0.8, 1.2],
  succulent: [0.72, 1.12], icereed: [0.8, 1.25]
});

export const GROUND_HEIGHT = Object.freeze({
  fern: [0.42, 0.68], shrub: [0.28, 0.46], vine: [0.08, 0.16], tuft: [0.16, 0.28],
  petal: [0.02, 0.03], grass: [0.3, 0.56], reed: [0.46, 0.72], dryStalk: [0.46, 0.78],
  sedge: [0.14, 0.26], evergreen: [0.2, 0.36], cattail: [0.48, 0.74], moss: [0.13, 0.24],
  lilypad: [0.02, 0.03], crystal: [0.42, 0.76], sunreed: [0.4, 0.64],
  succulent: [0.18, 0.34], icereed: [0.42, 0.7]
});

const SPECIES_COLOR_KEY = {
  fern: 'foliage', shrub: 'foliage', vine: 'foliage', tuft: 'grassLight',
  petal: 'foliage', grass: 'grass', reed: 'grass', dryStalk: 'grass',
  sedge: 'grassLight', evergreen: 'grassDark', cattail: 'grassDark', moss: 'moss',
  lilypad: 'grassLight', crystal: 'grass', sunreed: 'grass', succulent: 'grassLight',
  icereed: 'grassLight'
};

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const rand = (ix, iz, seed, salt) => hashCell(ix, iz, seed, salt);
const PLAINS_INDEX = biomeIndex(DEFAULT_BIOME);

function pickPineVariant(r) {
  return r < 0.4 ? 0 : r < 0.72 ? 1 : 2;
}

function weightedKey(weights, r) {
  let total = 0;
  for (const k in weights) total += weights[k];
  if (total <= 0) return null;
  let acc = 0;
  for (const k in weights) {
    acc += weights[k] / total;
    if (r <= acc) return k;
  }
  return Object.keys(weights)[Object.keys(weights).length - 1];
}

function dominantIndex(mix) {
  let best = 0;
  for (let i = 1; i < mix.length; i++) if (mix[i] > mix[best]) best = i;
  return best;
}

function mixValue(mix, fn) {
  let total = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const w = mix[i];
    if (w > 0) total += w * fn(BIOMES[i]);
  }
  return total;
}

// Species weights for a biome adjusted for local elevation/moisture.
export function speciesWeightsFor(biome, y, moisture) {
  const weights = { ...biome.cover };
  if (biome.id === 'swamp') {
    const shore = 1 - smoothstep(0.2, 0.9, y);
    weights.lilypad *= y > 0.6 ? 0 : 0.35 + shore;
    weights.cattail *= 0.45 + shore * 1.15;
    weights.moss *= 0.8 + (1 - shore) * 0.4;
    if (moisture < 0.28) weights.cattail *= 0.35;
  } else if (biome.id === 'plains') {
    weights.reed *= y < 1.1 && moisture > 0.32 ? 1.2 : 0.15;
  } else if (biome.id === 'cherry') {
    weights.petal *= 1;
  }
  return weights;
}

function groundSpeciesPick(mix, hashA, hashB, y, moisture) {
  // Pick a biome bin from blended splat weights, then a species inside that biome.
  let biomeIdx = 0;
  let acc = 0;
  let target = hashA;
  for (let i = 0; i < mix.length; i++) {
    acc += mix[i];
    if (target <= acc + 1e-9) { biomeIdx = i; break; }
    biomeIdx = i;
  }
  const biome = BIOMES[biomeIdx] || BIOMES[PLAINS_INDEX];
  const species = weightedKey(speciesWeightsFor(biome, y, moisture), hashB);
  return { biome, biomeIdx, species };
}

function groundTint(biome, mix, species, hashHue, hashVal) {
  const hueJitter = (hashHue - 0.5) * 0.10;   // ±5% hue
  const valueJitter = (hashVal - 0.5) * 0.10; // ±5% value
  let key = SPECIES_COLOR_KEY[species] || 'grass';
  if (species === 'moss' && biome.colors[key] === undefined) key = 'foliage';
  let base = blendBiomeColor(mix, key);
  if (species === 'petal') {
    const palette = biome.flowers.colors;
    if (palette && palette.length) base = palette[Math.min(palette.length - 1, Math.floor(hashHue * palette.length))];
  }
  return { tintHex: jitterColor(base, hueJitter, valueJitter), baseTintHex: base, hueJitter, valueJitter };
}

function groundGeometry(ix, iz, seed, r1, r2, r3, r4, y, moisture) {
  const heightBase = y > 2.7 ? 0.84 : 1;
  const jitterH = rand(ix, iz, seed, 30);
  const jitterV = rand(ix, iz, seed, 31);
  const hueJitter = (jitterH - 0.5) * 0.10;
  const valueJitter = (jitterV - 0.5) * 0.10;
  return { jitterH: hueJitter, jitterV: valueJitter, heightScale: heightBase * (0.92 + 0.16 * r3), rot: r2 * Math.PI * 2 };
}

export function placeEcosystem(world) {
  const seed = world.seed;
  const pines = [], deciduous = [], birch = [], bushes = [], rocks = [];
  const ground = [], grass = [], flowers = [];
  const chunks = [...world.chunks.values()].sort((a, b) => a.cz - b.cz || a.cx - b.cx);

  const addTree = (list, ix, iz, x, z, y, slope, moisture, rScale, rRot, rTint, variant, biome, mix, jitterH, jitterV) => {
    let scale;
    if (list === pines) scale = 0.72 + rScale * 0.52 + (variant === 2 ? 0.1 : 0);
    else if (list === deciduous) scale = 0.68 + rScale * 0.42;
    else scale = 0.72 + rScale * 0.38;
    let baseTint = blendBiomeColor(mix, 'treeTint');
    const tintHex = jitterColor(baseTint, (jitterH - 0.5) * 0.10, (jitterV - 0.5) * 0.10);
    // Tree roots stay on exact 0.25 m grid vertices so R16 / Godot collision
    // and the pine CSV agree exactly.
    list.push({
      x: ix * CELL, y: world.getHeightCell(ix, iz), z: iz * CELL,
      rot: rRot * Math.PI * 2, scale, variant,
      tint: Math.round(rTint * 4),
      tintHex, baseTintHex: baseTint,
      jitterH: (jitterH - 0.5) * 0.10, jitterV: (jitterV - 0.5) * 0.10,
      biome: biome.id, biomeIndex: biome.index, leafBiome: biome.id,
      moisture, slope,
      key: `${ix}:${iz}:${list === pines ? 'pine' : list === birch ? 'birch' : 'deciduous'}`
    });
  };

  const pickTreeSpecies = (mix, rootY, rootMoisture, rootSlope, r2, r6, r7) => {
    if (mix[PLAINS_INDEX] > 0.995) {
      // Preserve the original Plains selection logic.
      if (rootY > 2.05 || r2 < 0.52) return rootSlope < 0.8 ? 'pine' : 'pine';
      if (rootMoisture > 0.48 && r2 < 0.82 && rootSlope < 0.64) return 'birch';
      if (rootSlope < 0.8) return 'deciduous';
      return 'pine';
    }
    const weights = { pine: 0, deciduous: 0, birch: 0 };
    for (let i = 0; i < BIOMES.length; i++) {
      const w = mix[i];
      if (w <= 0) continue;
      const sp = BIOMES[i].trees.species;
      weights.pine += w * sp.pine;
      weights.deciduous += w * sp.deciduous;
      weights.birch += w * sp.birch;
    }
    // Slope and moisture still constrain species choice.
    if (rootSlope > 0.72) { weights.deciduous *= 0.2; weights.birch *= 0.2; weights.pine *= 1.4; }
    if (rootMoisture > 0.5) weights.birch *= 1.4;
    if (rootY > 2.05) { weights.pine *= 1.6; weights.deciduous *= 0.6; }
    const chosen = weightedKey(weights, r7) || 'deciduous';
    if (chosen !== 'pine' && rootSlope >= 0.86) return 'pine';
    return chosen;
  };

  for (const chunk of chunks) {
    const baseIx = chunk.cx * CHUNK_CELLS, baseIz = chunk.cz * CHUNK_CELLS;

    // One- and two-metre layers: trees, shrubs, boulders.
    for (let lz = 0; lz < CHUNK_CELLS; lz += 2) {
      for (let lx = 0; lx < CHUNK_CELLS; lx += 2) {
        // --- 1 m feature grid (every fourth cell in each direction) ---
        if (lx % 4 === 0 && lz % 4 === 0) {
          const ix = baseIx + lx, iz = baseIz + lz;
          const jx = (rand(ix, iz, seed, 10) - 0.5) * 0.34;
          const jz = (rand(ix, iz, seed, 11) - 0.5) * 0.34;
          const x = ix * CELL + jx, z = iz * CELL + jz;
          const y = world.heightAt(x, z);
          if (y > 0.02) {
            const slope = world.slopeAt(x, z);
            const moisture = world.moistureAt(x, z);
            const cleared = world.getClearedCell(ix, iz);
            const forest = world.getTreeCell(ix, iz);
            const r1 = rand(ix, iz, seed, 12), r2 = rand(ix, iz, seed, 13), r3 = rand(ix, iz, seed, 14);
            const r4 = rand(ix, iz, seed, 15), r5 = rand(ix, iz, seed, 16), r6 = rand(ix, iz, seed, 17);
            const r7 = rand(ix, iz, seed, 18);
            const mix = world.getBiomeMixCell(ix, iz);
            const domIdx = dominantIndex(mix);
            const biome = BIOMES[domIdx];
            const treeFactor = mixValue(mix, b => b.trees.factor);
            const bushFactor = mixValue(mix, b => b.bushes ?? 1);
            let occupied = false;
            // Trees root on exact grid vertices, so test the terrain there.
            const rootX = ix * CELL, rootZ = iz * CELL;
            const rootY = world.getHeightCell(ix, iz);
            const rootSlope = world.slopeAtCell(ix, iz);
            const rootMoisture = world.moistureAt(rootX, rootZ);

            if (!cleared && forest && rootY > 0.32 && rootSlope < 1.0 && r1 < Math.min(0.98, 0.82 * treeFactor)) {
              occupied = true;
              const kind = pickTreeSpecies(mix, rootY, rootMoisture, rootSlope, r2, r6, r7);
              if (kind === 'pine') addTree(pines, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5, pickPineVariant(r6), biome, mix, r7, r6);
              else if (kind === 'birch') addTree(birch, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5, 0, biome, mix, r7, r6);
              else addTree(deciduous, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5, 0, biome, mix, r7, r6);
            }

            if (!occupied && !cleared && y > 0.2 && slope < 0.8) {
              const bushChance = (0.065 + (forest ? 0.035 : 0) + 0.055 * moisture) * bushFactor;
              if (r1 < Math.min(0.95, bushChance)) {
                occupied = true;
                const scale = 0.48 + r3 * 0.5;
                const baseTint = blendBiomeColor(mix, 'treeTint');
                bushes.push({
                  x, y: y - 0.015, z, rot: r4 * Math.PI * 2, scale, variant: Math.floor(r5 * 3),
                  tint: Math.round(r6 * 4),
                  tintHex: jitterColor(baseTint, (r7 - 0.5) * 0.10, (r6 - 0.5) * 0.10),
                  jitterH: (r7 - 0.5) * 0.10, jitterV: (r6 - 0.5) * 0.10,
                  biome: biome.id, biomeIndex: domIdx, leafBiome: biome.id,
                  key: `${ix}:${iz}:bush`
                });
              }
            }

            if (!occupied && y > 0.025 && slope < 1.65) {
              const rockChance = 0.04 + 0.075 * Math.exp(-Math.max(0, y) / 0.65) + 0.055 * Math.min(1, slope);
              if (r1 < rockChance) {
                const scale = 0.42 + r3 * 0.78 + (y < 0.35 ? 0.12 : 0);
                const baseTint = blendBiomeColor(mix, 'rockTint');
                rocks.push({
                  x, y: y - 0.025 * scale, z, rot: r4 * Math.PI * 2, rotX: (r5 - 0.5) * 0.7,
                  rotZ: (r6 - 0.5) * 0.7, scale, variant: Math.floor(r2 * 3),
                  tint: Math.round(r3 * 3),
                  tintHex: jitterColor(baseTint, (r7 - 0.5) * 0.10, (r5 - 0.5) * 0.10),
                  biome: biome.id, biomeIndex: domIdx,
                  key: `${ix}:${iz}:rock`
                });
              }
            }
          }
        }

        // --- 0.5 m ground-cover grid ---
        const ix = baseIx + lx, iz = baseIz + lz;
        const jx = (rand(ix, iz, seed, 20) - 0.5) * 0.2;
        const jz = (rand(ix, iz, seed, 21) - 0.5) * 0.2;
        const x = ix * CELL + jx, z = iz * CELL + jz;
        const y = world.heightAt(x, z);
        const cleared = world.getClearedCell(ix, iz);
        const mix = world.getBiomeMixCell(ix, iz);
        const domIdx = dominantIndex(mix);
        const r1 = rand(ix, iz, seed, 22), r2 = rand(ix, iz, seed, 23);
        const r3 = rand(ix, iz, seed, 24), r4 = rand(ix, iz, seed, 25);
        const r5 = rand(ix, iz, seed, 26), r6 = rand(ix, iz, seed, 27);
        const r7 = rand(ix, iz, seed, 28), r8 = rand(ix, iz, seed, 29);

        // Shallow shoreline / lily-pad transition for swamp-weighted cells.
        if (y <= 0.14) {
          if (y > -0.16 && !cleared && mix[biomeIndex('swamp')] > 0.2) {
            const slope = world.slopeAt(x, z);
            const swampMix = mix[biomeIndex('swamp')];
            if (slope < 0.85 && r1 < 0.3 * swampMix) {
              const biome = BIOMES[biomeIndex('swamp')];
              const scale = GROUND_SCALE.lilypad[0] + r3 * (GROUND_SCALE.lilypad[1] - GROUND_SCALE.lilypad[0]);
              const tint = groundTint(biome, mix, 'lilypad', r7, r8);
              const item = {
                x, y: Math.max(y, 0.02), z, rot: r2 * Math.PI * 2, scale, height: GROUND_HEIGHT.lilypad[0],
                species: 'lilypad', biome: biome.id, biomeIndex: biome.index,
                tintHex: tint.tintHex, baseTintHex: tint.baseTintHex,
                hueJitter: tint.hueJitter, valueJitter: tint.valueJitter,
                variant: Math.floor(r4 * 3), water: true,
                key: `${ix}:${iz}:ground:lilypad`
              };
              ground.push(item);
            }
          }
          continue;
        }
        if (cleared) continue;
        const slope = world.slopeAt(x, z);
        const moisture = world.moistureAt(x, z);
        const forest = world.getTreeCell(ix, iz);
        const beach = 1 - smoothstep(0.2, 0.62, y);
        const densityScale = mixValue(mix, b => b.density) / BIOMES[PLAINS_INDEX].density;

        // Ground cover: biome-specific species mix chosen from local splat weights.
        if (y > 0.16 && slope < 1.12) {
          let chance = (0.52 + 0.26 * moisture) * (1 - 0.8 * beach) * (y > 2.7 ? 0.72 : 1);
          if (forest) chance += 0.06;
          chance = clamp(chance * densityScale, 0, 0.96);
          if (r1 < chance) {
            const pick = groundSpeciesPick(mix, r5, r6, y, moisture);
            if (pick.species && GROUND_SPECIES[pick.species]) {
              // Lily pads only belong at the water edge (shallow branch above); on dry ground they become moss.
              const species = pick.species === 'lilypad' && y > 0.16 ? 'moss' : pick.species;
              const biome = pick.biome;
              const span = GROUND_SCALE[species] || [0.7, 1.2];
              const hSpan = GROUND_HEIGHT[species] || [0.25, 0.5];
              const gv = groundGeometry(ix, iz, seed, r1, r2, r3, r4, y, moisture);
              const scale = (span[0] + r3 * (span[1] - span[0])) * (forest ? 1.04 : 1);
              const height = (hSpan[0] + r4 * (hSpan[1] - hSpan[0])) * gv.heightScale;
              const tint = groundTint(biome, mix, species, r7, r8);
              const item = {
                x, y: species === 'petal' ? y + 0.012 : y, z, rot: gv.rot, scale, height,
                species, biome: biome.id, biomeIndex: biome.index,
                tint: Math.round(r6 * 4),
                tintHex: tint.tintHex, baseTintHex: tint.baseTintHex,
                hueJitter: tint.hueJitter, valueJitter: tint.valueJitter,
                variant: Math.floor(r7 * 3),
                key: `${ix}:${iz}:ground:${species}`
              };
              if (species === 'lilypad') { item.y = Math.max(y, 0.02); item.water = true; }
              ground.push(item);
              if (species === 'grass') grass.push(item);
            }
          }
        }

        // Flowers / flowering weeds (biome-weighted palettes and density).
        if (y > 0.28 && slope < 0.92 && moisture > 0.32) {
          const flowerWeight = mixValue(mix, b => b.flowers.weight);
          if (flowerWeight > 0.001) {
            const flowerChance = (0.035 + 0.11 * moisture) * (1 - 0.55 * Math.min(1, slope)) * (1 - 0.5 * beach) * flowerWeight;
            if (r1 < flowerChance) {
              // Pick a biome bin that actually has flowers (or blend across neighbours).
              let fBiomeIdx = 0, acc = 0;
              const target = r5;
              for (let i = 0; i < BIOMES.length; i++) {
                acc += mix[i];
                if (target <= acc + 1e-9) { fBiomeIdx = i; break; }
                fBiomeIdx = i;
              }
              let fb = BIOMES[fBiomeIdx];
              if (!fb.flowers.colors.length) {
                fb = BIOMES.filter(b => mix[b.index] > 0.05 && b.flowers.colors.length)
                  .sort((a, b) => mix[b.index] - mix[a.index])[0] || BIOMES[PLAINS_INDEX];
              }
              const palette = fb.flowers.colors.length ? fb.flowers.colors : FLOWER_COLORS;
              const baseColor = palette[Math.floor(r7 * palette.length) % palette.length];
              const hueJitter = (r8 - 0.5) * 0.10;
              const valueJitter = (r3 - 0.5) * 0.10;
              const color = jitterColor(baseColor, hueJitter, valueJitter);
              flowers.push({
                x, y, z, rot: r3 * Math.PI * 2, scale: 0.62 + r4 * 0.55,
                color, tintHex: color, baseTintHex: baseColor,
                hueJitter, valueJitter,
                variant: Math.floor(r8 * 3),
                biome: fb.id, biomeIndex: fb.index,
                key: `${ix}:${iz}:flower`
              });
            }
          }
        }
      }
    }
  }

  const trees = [...pines, ...deciduous, ...birch];
  const flora = {};
  for (const item of ground) flora[item.species] = (flora[item.species] || 0) + 1;
  return {
    pines, deciduous, birch, bushes, rocks, grass, flowers, ground, trees, flora,
    counts: {
      pines: pines.length, deciduous: deciduous.length, birch: birch.length,
      trees: trees.length, bushes: bushes.length, rocks: rocks.length,
      grass: grass.length, flowers: flowers.length, ground: ground.length, flora
    }
  };
}

export function buildObstacleGrid(placements, cellSize = 1) {
  const grid = new Map();
  const key = (cx, cz) => cx + ',' + cz;
  const add = (x, z, radius) => {
    const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize);
    const k = key(cx, cz);
    let list = grid.get(k);
    if (!list) { list = []; grid.set(k, list); }
    list.push({ x, z, radius });
  };
  for (const tree of placements.trees || []) {
    add(tree.x, tree.z, 0.2 * tree.scale + 0.09);
  }
  for (const rock of placements.rocks || []) {
    add(rock.x, rock.z, 0.2 * rock.scale + 0.06);
  }
  return {
    cellSize,
    near(x, z, range = 1) {
      const cx = Math.floor(x / cellSize), cz = Math.floor(z / cellSize);
      const out = [];
      for (let dz = -range; dz <= range; dz++) {
        for (let dx = -range; dx <= range; dx++) {
          const list = grid.get(key(cx + dx, cz + dz));
          if (list) for (const item of list) out.push(item);
        }
      }
      return out;
    }
  };
}

export function speciesSummary(placements) {
  const c = placements.counts;
  return `${c.pines} pines · ${c.deciduous + c.birch} broadleaf · ${c.bushes} shrubs · ${c.rocks} rocks · ${c.ground} ground flora · ${c.flowers} flowers`;
}
