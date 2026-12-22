/*
 * Deterministic ecosystem placement for Grove.
 * Placement depends only on terrain, masks, seed and cell hashes, so saved
 * projects reproduce the same forest, shrubs, rocks, grass and flowers.
 */

import { CELL, CHUNK_CELLS, hashCell, smoothstep } from './world.js';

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
  flower: { sway: 0.85 }
});

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const rand = (ix, iz, seed, salt) => hashCell(ix, iz, seed, salt);

function pickPineVariant(r) {
  return r < 0.4 ? 0 : r < 0.72 ? 1 : 2;
}

export function placeEcosystem(world) {
  const seed = world.seed;
  const pines = [], deciduous = [], birch = [], bushes = [], rocks = [], grass = [], flowers = [];
  const chunks = [...world.chunks.values()].sort((a, b) => a.cz - b.cz || a.cx - b.cx);

  const addTree = (list, ix, iz, x, z, y, slope, moisture, rScale, rRot, rTint, variant = 0) => {
    let scale;
    if (list === pines) scale = 0.72 + rScale * 0.52 + (variant === 2 ? 0.1 : 0);
    else if (list === deciduous) scale = 0.68 + rScale * 0.42;
    else scale = 0.72 + rScale * 0.38;
    // Tree roots stay on exact 0.25 m grid vertices so R16 / Godot collision
    // and the pine CSV agree exactly.
    list.push({
      x: ix * CELL, y: world.getHeightCell(ix, iz), z: iz * CELL,
      rot: rRot * Math.PI * 2, scale, variant,
      tint: Math.round(rTint * 4),
      moisture, slope,
      key: `${ix}:${iz}:${list === pines ? 'pine' : list === birch ? 'birch' : 'deciduous'}`
    });
  };

  for (const chunk of chunks) {
    const baseIx = chunk.cx * CHUNK_CELLS, baseIz = chunk.cz * CHUNK_CELLS;

    // One- and two-metre layers: trees, shrubs, boulders, grass and flowers.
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
            let occupied = false;
            // Trees root on exact grid vertices, so test the terrain there.
            const rootX = ix * CELL, rootZ = iz * CELL;
            const rootY = world.getHeightCell(ix, iz);
            const rootSlope = world.slopeAtCell(ix, iz);
            const rootMoisture = world.moistureAt(rootX, rootZ);

            if (!cleared && forest && rootY > 0.32 && rootSlope < 1.0 && r1 < 0.82) {
              occupied = true;
              if (rootY > 2.05 || r2 < 0.52) {
                addTree(pines, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5, pickPineVariant(r6));
              } else if (rootMoisture > 0.48 && r2 < 0.82 && rootSlope < 0.64) {
                addTree(birch, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5);
              } else if (rootSlope < 0.8) {
                addTree(deciduous, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5);
              } else {
                addTree(pines, ix, iz, rootX, rootZ, rootY, rootSlope, rootMoisture, r3, r4, r5, pickPineVariant(r6));
              }
            }

            if (!occupied && !cleared && y > 0.2 && slope < 0.8) {
              const bushChance = 0.065 + (forest ? 0.035 : 0) + 0.055 * moisture;
              if (r1 < bushChance) {
                occupied = true;
                const scale = 0.48 + r3 * 0.5;
                bushes.push({
                  x, y: y - 0.015, z, rot: r4 * Math.PI * 2, scale, variant: Math.floor(r5 * 3),
                  tint: Math.round(r6 * 4), key: `${ix}:${iz}:bush`
                });
              }
            }

            if (!occupied && y > 0.025 && slope < 1.65) {
              const rockChance = 0.04 + 0.075 * Math.exp(-Math.max(0, y) / 0.65) + 0.055 * Math.min(1, slope);
              if (r1 < rockChance) {
                const scale = 0.42 + r3 * 0.78 + (y < 0.35 ? 0.12 : 0);
                rocks.push({
                  x, y: y - 0.025 * scale, z, rot: r4 * Math.PI * 2, rotX: (r5 - 0.5) * 0.7,
                  rotZ: (r6 - 0.5) * 0.7, scale, variant: Math.floor(r2 * 3),
                  tint: Math.round(r3 * 3), key: `${ix}:${iz}:rock`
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
        if (y <= 0.14) continue;
        const cleared = world.getClearedCell(ix, iz);
        if (cleared) continue;
        const slope = world.slopeAt(x, z);
        const moisture = world.moistureAt(x, z);
        const forest = world.getTreeCell(ix, iz);
        const beach = 1 - smoothstep(0.2, 0.62, y);
        const r1 = rand(ix, iz, seed, 22), r2 = rand(ix, iz, seed, 23);
        const r3 = rand(ix, iz, seed, 24), r4 = rand(ix, iz, seed, 25);

        if (y > 0.16 && slope < 1.12) {
          let chance = (0.52 + 0.26 * moisture) * (1 - 0.8 * beach) * (y > 2.7 ? 0.72 : 1);
          if (forest) chance += 0.06;
          if (r1 < chance) {
            grass.push({
              x, y, z, rot: r2 * Math.PI * 2, scale: 0.58 + r3 * 0.62 + (forest ? 0.08 : 0),
              tint: Math.round(r4 * 4), height: 0.38 + moisture * 0.22 + rand(ix, iz, seed, 26) * 0.18,
              key: `${ix}:${iz}:grass`
            });
          }
        }
        if (y > 0.28 && slope < 0.92 && moisture > 0.32) {
          const flowerChance = (0.035 + 0.11 * moisture) * (1 - 0.55 * Math.min(1, slope)) * (1 - 0.5 * beach);
          if (r1 < flowerChance) {
            flowers.push({
              x, y, z, rot: r3 * Math.PI * 2, scale: 0.62 + r4 * 0.55,
              color: FLOWER_COLORS[Math.floor(rand(ix, iz, seed, 27) * FLOWER_COLORS.length)],
              variant: Math.floor(rand(ix, iz, seed, 28) * 3),
              key: `${ix}:${iz}:flower`
            });
          }
        }
      }
    }
  }

  const trees = [...pines, ...deciduous, ...birch];
  return {
    pines, deciduous, birch, bushes, rocks, grass, flowers, trees,
    counts: {
      pines: pines.length, deciduous: deciduous.length, birch: birch.length,
      trees: trees.length, bushes: bushes.length, rocks: rocks.length,
      grass: grass.length, flowers: flowers.length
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
  return `${c.pines} pines · ${c.deciduous + c.birch} broadleaf · ${c.bushes} shrubs · ${c.rocks} rocks · ${c.grass} grass · ${c.flowers} flowers`;
}
