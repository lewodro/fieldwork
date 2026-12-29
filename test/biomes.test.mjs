import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOME_IDS, BIOMES, DEFAULT_BIOME, GROUND_SPECIES, getBiome, normalizeBiome, biomeIndex,
  blendBiomeColor, frostWeight, materialSpecFor, jitterColor
} from '../grove/biomes.js';
import { GroveWorld, CELL, validateProjectFile } from '../grove/world.js';
import { placeEcosystem } from '../grove/ecosystem.js';
import { buildMetadata } from '../grove/export.js';

const projectOf = (world, extra = {}) => world.toProject({ weather: 'fair', bearing: 249, ...extra });

test('nine biomes expose the required grass colors and material profiles', () => {
  assert.deepEqual(BIOME_IDS, ['jungle', 'cherry', 'plains', 'savanna', 'tundra', 'swamp', 'void', 'sunstone', 'glacier']);
  assert.equal(BIOMES.length, 9);
  assert.equal(BIOMES.filter(b => b.kind === 'realistic').length, 6);
  assert.equal(BIOMES.filter(b => b.kind === 'magical').length, 3);
  const expected = {
    jungle: '#59C93C', cherry: '#B6DB61', plains: '#91BD59', savanna: '#BFB755',
    tundra: '#80B497', swamp: '#6A7039', void: '#0D0D12', sunstone: '#D48C46', glacier: '#A8C0FF'
  };
  for (const [id, hex] of Object.entries(expected)) {
    const b = getBiome(id);
    assert.equal(b.grassHex, hex, id + ' grass hex');
    assert.equal(b.colors.grass, parseInt(hex.slice(1), 16), id + ' numeric grass color');
    assert.equal(b.id, id);
  }
  assert.equal(DEFAULT_BIOME, 'plains');
  assert.equal(normalizeBiome('cherry-grove'), 'cherry');
  assert.equal(normalizeBiome('nope'), 'plains');
  assert.equal(biomeIndex('sunstone'), 7);

  // Realistic biomes use standard albedo/roughness with no metalness.
  for (const id of ['jungle', 'cherry', 'plains', 'savanna', 'tundra', 'swamp']) {
    const b = getBiome(id);
    assert.equal(b.kind, 'realistic');
    assert.ok(b.roughness >= 0.5 && b.roughness <= 1, id + ' roughness');
    assert.equal(b.metalness, 0, id + ' metalness');
    assert.equal(b.opacity, 1);
  }
  // Void-Ink: pitch black base + Fresnel cyan/violet/magenta iridescence.
  const voidB = getBiome('void');
  assert.equal(voidB.colors.grass, 0x0D0D12);
  assert.deepEqual(voidB.iridescence, ['#00F5D4', '#9B5DE5', '#F15BB5']);
  assert.equal(voidB.ripple, true);
  const voidSpec = materialSpecFor('void', 'fair');
  assert.equal(voidSpec.ripple, true);
  assert.deepEqual(voidSpec.iridescence, ['#00F5D4', '#9B5DE5', '#F15BB5']);
  // Sunstone: high metalness (0.75+) and low roughness (0.25).
  const sun = materialSpecFor('sunstone', 'fair');
  assert.ok(sun.metalness >= 0.75, 'sunstone metalness ' + sun.metalness);
  assert.ok(sun.roughness <= 0.25, 'sunstone roughness ' + sun.roughness);
  // Glacier-Glass: translucent, subsurface, emissive 0.2 in night/storm states.
  const glacierFair = materialSpecFor('glacier', 'fair');
  const glacierStorm = materialSpecFor('glacier', 'storm');
  const glacierNight = materialSpecFor('glacier', 'night');
  assert.ok(glacierFair.transparent && glacierFair.opacity < 1);
  assert.ok(glacierFair.subsurface > 0);
  assert.ok(glacierFair.caustics && glacierFair.caustics.intensity > 0);
  assert.equal(glacierFair.slowSway, true);
  assert.equal(glacierFair.emissiveIntensity, 0.04);
  assert.equal(glacierStorm.emissiveIntensity, 0.2);
  assert.equal(glacierNight.emissiveIntensity, 0.2);
});

test('biome scatter rules define distinct vegetation, densities and rules', () => {
  const covers = Object.fromEntries(BIOMES.map(b => [b.id, Object.keys(b.cover).sort()]));
  assert.deepEqual(covers.jungle, ['fern', 'shrub', 'vine']);
  assert.deepEqual(covers.cherry, ['petal', 'tuft']);
  assert.deepEqual(covers.plains, ['grass', 'reed']);
  assert.deepEqual(covers.savanna, ['dryStalk']);
  assert.deepEqual(covers.tundra, ['evergreen', 'sedge']);
  assert.deepEqual(covers.swamp, ['cattail', 'lilypad', 'moss', 'reed']);
  assert.deepEqual(covers.void, ['crystal']);
  assert.deepEqual(covers.sunstone, ['succulent', 'sunreed']);
  assert.deepEqual(covers.glacier, ['icereed']);
  // No two biomes share the same ground cover set.
  assert.equal(new Set(Object.values(covers).map(v => v.join(','))).size, 9);
  // Every cover species maps back to its owning biome.
  for (const b of BIOMES) {
    for (const species of Object.keys(b.cover)) {
      const spec = GROUND_SPECIES[species];
      assert.ok(spec, species + ' is defined');
      assert.ok(spec.biome === b.id || (spec.biomes && spec.biomes.includes(b.id)), `${species} belongs to ${b.id}`);
    }
  }
  assert.ok(getBiome('jungle').density >= 0.85);
  assert.equal(getBiome('savanna').density, 0.35);
  assert.ok(getBiome('savanna').dirtPatches > 0);
  assert.equal(getBiome('tundra').snowMask, true);
  assert.equal(getBiome('swamp').cover.lilypad > 0, true);
  assert.ok(getBiome('void').ripple);
  assert.ok(getBiome('glacier').slowSway);
  assert.ok(getBiome('glacier').caustics);
  // Frost weight increases on upward-facing normals.
  assert.ok(frostWeight(1, 1) > frostWeight(1, 0.2));
  assert.equal(frostWeight(0, 1), 0);
  // ±5% jitter is deterministic and identity at zero.
  assert.equal(jitterColor('#91BD59', 0, 0), 0x91BD59);
  assert.notEqual(jitterColor('#91BD59', 0.05, 0.05), 0x91BD59);
  assert.ok(jitterColor('#91BD59', -0.05, 0) !== jitterColor('#91BD59', 0.05, 0));
});

test('world biome manager stores, paints, blends, expands and round-trips maps', () => {
  // Default world is Plains and does not write a biome map.
  const base = new GroveWorld(42);
  assert.equal(base.settings.biome, 'plains');
  assert.equal(base.getBiomeCell(0, 0), biomeIndex('plains'));
  const plain = projectOf(base);
  assert.equal(plain.biomes, undefined);
  assert.equal(validateProjectFile(plain), null);

  // Generator preset: apply one biome to the whole island.
  const w = new GroveWorld(42);
  const changed = w.applyBiomeToIsland('jungle');
  assert.ok(changed > 0);
  assert.equal(w.settings.biome, 'jungle');
  assert.deepEqual(w.biomeSummary().map(b => [b.id, b.share]), [['jungle', 1]]);
  const jungleProject = projectOf(w);
  assert.ok(Array.isArray(jungleProject.biomes));
  assert.equal(jungleProject.biomes.length, 81 * 81);
  assert.ok(jungleProject.biomes.every(v => v === biomeIndex('jungle')));
  assert.equal(jungleProject.chunks.length, 0, 'untouched core does not create expanded chunks');
  assert.equal(validateProjectFile(jungleProject), null);
  const reopened = GroveWorld.fromProject(JSON.parse(JSON.stringify(jungleProject)));
  assert.equal(JSON.stringify(projectOf(reopened)), JSON.stringify(jungleProject));
  assert.equal(reopened.getBiomeCell(-20, 12), biomeIndex('jungle'));

  // Legacy grove-1 files without biome fields load as Plains.
  const legacyRaw = { ...plain };
  delete legacyRaw.biomes;
  legacyRaw.settings = { ...plain.settings };
  delete legacyRaw.settings.biome;
  const legacy = GroveWorld.fromProject(legacyRaw);
  assert.equal(legacy.settings.biome, 'plains');
  assert.equal(legacy.getBiomeCell(0, 0), biomeIndex('plains'));

  // Biome paint brush + whole-stroke undo/redo.
  const painter = new GroveWorld(42);
  const snap = painter.snapshot();
  painter.settings.biome = 'cherry';
  const res = painter.applyBrush('biome', { x: 0, z: 0, y: 1 }, { ...painter.settings, radius: 3, strength: 0.8 }, 1 / 60, null);
  assert.ok(res.changed && res.count > 10, 'biome brush paints cells: ' + res.count);
  painter.commitStroke(snap, true);
  const painted = projectOf(painter);
  assert.ok(painted.biomes.includes(biomeIndex('cherry')) && painted.biomes.includes(biomeIndex('plains')));
  assert.ok(painter.undo());
  assert.equal(projectOf(painter).biomes, undefined, 'undo restores the Plains map');
  assert.ok(painter.redo());
  assert.deepEqual(projectOf(painter), painted);

  // Smooth splat blending across a biome border.
  const border = new GroveWorld(42);
  for (let iz = -16; iz <= 16; iz++) for (let ix = -16; ix <= 0; ix++) border.setBiomeCell(ix, iz, biomeIndex('cherry'));
  const mix = border.getBiomeMixCell(0, 0);
  assert.ok(Math.abs(Array.from(mix).reduce((a, b) => a + b, 0) - 1) < 1e-6);
  assert.ok(mix[biomeIndex('cherry')] > 0.05 && mix[biomeIndex('plains')] > 0.05, 'border mixes both biomes');
  const inside = border.getBiomeMixCell(-12, 0);
  assert.ok(inside[biomeIndex('cherry')] > 0.999, 'interior stays pure');
  const blended = blendBiomeColor(mix, 'grass');
  assert.notEqual(blended, 0x91BD59);
  assert.notEqual(blended, 0xB6DB61);
  assert.equal(blendBiomeColor([1, 0, 0, 0, 0, 0, 0, 0, 0], 'grass'), 0x59C93C);

  // New land painted with Expand Land inherits the active generator biome.
  const expander = new GroveWorld(42);
  expander.settings.biome = 'glacier';
  const st = { source: expander.snapshot(), level: 0 };
  for (let i = 0; i < 30; i++) expander.applyBrush('expand', { x: 14, z: 0, y: 0 }, expander.settings, 1 / 60, st);
  assert.ok(expander.heightAt(14, 0) > 0.1);
  assert.equal(expander.getBiomeCell(Math.round(14 / CELL), 0), biomeIndex('glacier'));
  const expanded = projectOf(expander);
  assert.ok(expanded.chunks.some(c => Array.isArray(c.b) && c.b.includes(biomeIndex('glacier'))));
  const expandedBack = GroveWorld.fromProject(JSON.parse(JSON.stringify(expanded)));
  assert.equal(expandedBack.getBiomeCell(Math.round(14 / CELL), 0), biomeIndex('glacier'));

  // Validation rejects malformed biome data.
  assert.match(validateProjectFile({ ...plain, biomes: [99] }), /Biome map/);
  assert.match(validateProjectFile({ ...plain, settings: { ...plain.settings, biome: 'lava' } }), /biome/);
  const badChunk = { ...plain, chunks: [{ x: 40, z: 40, h: new Array(256).fill(0), t: new Array(256).fill(0), c: new Array(256).fill(0), b: [99] }] };
  assert.match(validateProjectFile(badChunk), /Expansion chunk biome/);
});

test('ecosystem scatters distinct flora per biome with jittered, blended tints', () => {
  const expectedPrimary = {
    jungle: ['fern', 'shrub', 'vine'], cherry: ['tuft', 'petal'], plains: ['grass', 'reed'],
    savanna: ['dryStalk'], tundra: ['sedge', 'evergreen'], swamp: ['moss', 'cattail', 'lilypad'],
    void: ['crystal'], sunstone: ['sunreed', 'succulent'], glacier: ['icereed']
  };
  const counts = {};
  const w = new GroveWorld(42);
  for (const id of BIOME_IDS) {
    w.applyBiomeToIsland(id);
    const eco = placeEcosystem(w);
    const b = getBiome(id);
    assert.equal(eco.counts.ground, eco.ground.length);
    assert.ok(eco.ground.length > 0, id + ' grows ground cover');
    counts[id] = eco.counts.ground;
    for (const item of eco.ground) {
      assert.ok(b.coverSpecies.includes(item.species), `${id}: unexpected species ${item.species}`);
      assert.equal(item.biome, id);
      assert.ok(GROUND_SPECIES[item.species], item.species);
      assert.ok(Number.isFinite(item.tintHex) && item.tintHex !== 0, `${id} ${item.species} tint`);
      assert.ok(Math.abs(item.hueJitter) <= 0.05 + 1e-9, 'hue jitter in ±5%');
      assert.ok(Math.abs(item.valueJitter) <= 0.05 + 1e-9, 'value jitter in ±5%');
      assert.equal(item.tintHex, jitterColor(item.baseTintHex, item.hueJitter, item.valueJitter));
      assert.ok(item.key.startsWith(Math.round(item.x * 4) + ':') || item.key.length > 0);
      assert.ok(item.y > 0.01 || item.species === 'lilypad');
    }
    for (const [species, count] of Object.entries(eco.flora)) {
      assert.ok(b.coverSpecies.includes(species), `${id}: flora ${species}`);
      assert.ok(count > 0);
    }
    for (const species of expectedPrimary[id]) {
      assert.ok((eco.flora[species] || 0) > 0, `${id} should grow ${species}`);
    }
    // Petals keep a real cherry palette colour (not black/undefined).
    if (id === 'cherry') {
      const petals = eco.ground.filter(p => p.species === 'petal');
      assert.ok(petals.length > 0);
      for (const p of petals) assert.ok([0xFFD1E0, 0xFFFFFF, 0xF7A8C4, 0xFFE38A].includes(p.baseTintHex), 'petal base colour: ' + p.baseTintHex);
    }
    // Trees and rocks carry biome metadata and valid tint hexes.
    for (const list of [eco.trees, eco.bushes, eco.rocks]) {
      for (const item of list) assert.ok(Number.isFinite(item.tintHex) && item.biome, 'tinted foliage');
    }
    // Determinism across fresh worlds.
    const fresh = new GroveWorld(42);
    fresh.applyBiomeToIsland(id);
    assert.deepEqual(placeEcosystem(fresh).counts, eco.counts);
  }
  assert.ok(counts.jungle > counts.savanna, 'jungle is denser than savanna');
  assert.ok(counts.savanna < counts.plains * 0.65, 'savanna leaves patches of exposed ground');
  assert.ok(counts.swamp > counts.sunstone);
  // Lily pads float at the water edge, not on dry slopes.
  w.applyBiomeToIsland('swamp');
  const pads = placeEcosystem(w).ground.filter(p => p.species === 'lilypad');
  assert.ok(pads.length > 0 && pads.every(p => p.water === true && p.y <= 0.15));
  assert.ok(placeEcosystem(w).ground.some(p => p.species === 'moss'), 'dry swamp cells use moss instead of lily pads');

  // Foliage tint blends across a biome border instead of snapping.
  const border = new GroveWorld(42);
  for (let iz = -22; iz <= 22; iz++) for (let ix = -22; ix <= 0; ix++) border.setBiomeCell(ix, iz, biomeIndex('cherry'));
  const eco = placeEcosystem(border);
  const borderGrass = eco.ground.filter(p => p.species === 'grass' && Math.abs(p.x) < 0.9 && p.z > -6 && p.z < 6);
  assert.ok(borderGrass.length > 0, 'grass grows along the border');
  const blendedItem = borderGrass.find(p => p.baseTintHex !== 0x91BD59 && p.baseTintHex !== 0xB6DB61);
  assert.ok(blendedItem, 'border grass tint is interpolated between Plains and Cherry Grove');
  const mix = border.biomeMixAt(blendedItem.x, blendedItem.z);
  assert.equal(blendedItem.baseTintHex, blendBiomeColor(mix, 'grass'));
});

test('export metadata records biome material and ground geometry', () => {
  const w = new GroveWorld(42);
  w.applyBiomeToIsland('cherry');
  const eco = placeEcosystem(w);
  const meta = buildMetadata(w, eco, eco.counts, { weather: 'rain', bearing: 120, includePeople: false, biome: 'cherry' });
  assert.equal(meta.biome.active, 'cherry');
  assert.equal(meta.biome.name, 'Cherry Grove');
  assert.equal(meta.biome.kind, 'realistic');
  assert.equal(meta.biome.grass, '#B6DB61');
  assert.equal(meta.biome.material.roughness, 0.84);
  assert.deepEqual(meta.biome.present.map(b => b.id), ['cherry']);
  assert.ok(meta.staticGeometry.includes('tuft'));
  assert.ok(meta.staticGeometry.includes('petal'));
  assert.ok(meta.staticGeometry.includes('wildflowers'));
  assert.equal(validateProjectFile(projectOf(w)), null);
});

test('every biome defines an ambient particle profile', () => {
  const expectedKinds = {
    jungle: 'firefly', cherry: 'petal', plains: 'pollen', savanna: 'dust', tundra: 'flurry',
    swamp: 'firefly', void: 'mote', sunstone: 'ember', glacier: 'spark'
  };
  const magical = new Set(['void', 'sunstone', 'glacier']);
  for (const b of BIOMES) {
    const a = b.ambient;
    assert.ok(a, b.id + ' has ambient particles');
    assert.equal(a.kind, expectedKinds[b.id]);
    assert.ok(a.colors.length >= 2 && a.colors.every(c => /^#[0-9A-F]{6}$/i.test(c)), b.id + ' ambient colors');
    assert.ok(a.count >= 30 && a.count <= 160, b.id + ' particle count');
    assert.ok(a.size > 0.05 && a.size <= 0.2 && a.opacity > 0.3 && a.opacity <= 1 && a.speed > 0, b.id + ' size/opacity/speed');
    assert.equal(a.additive, magical.has(b.id) || a.kind === 'firefly', b.id + ' additive glow on magical biomes and fireflies');
  }
  assert.ok(getBiome('cherry').ambient.rise < 0, 'cherry petals fall');
  assert.ok(getBiome('sunstone').ambient.rise > 0, 'sunstone embers rise');
  assert.ok(getBiome('cherry').ambient.count > getBiome('plains').ambient.count, 'cherry has the densest particle field');
  assert.ok(Object.isFrozen(getBiome('void').ambient) && Object.isFrozen(getBiome('void').ambient.colors));
});
