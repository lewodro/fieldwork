/*
 * Pure Grove exporters. Geometry is passed in as plain typed arrays so these
 * helpers work identically in the browser and in Node tests.
 */

import { CORE_N } from './world.js';
import { BIOMES, getBiome, normalizeBiome, materialSpecFor } from './biomes.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const f32 = a => (a instanceof Float32Array ? a : Float32Array.from(a));
const u32 = a => (a instanceof Uint32Array ? a : Uint32Array.from(a));

export function exportR16(world) {
  const bytes = new Uint8Array(513 * 513 * 2);
  const view = new DataView(bytes.buffer);
  for (let row = 0; row <= 512; row++) {
    const z = -10 + 20 * row / 512;
    for (let col = 0; col <= 512; col++) {
      const x = -10 + 20 * col / 512;
      const y = world.heightAt(x, z);
      const value = clamp(Math.round(32768 + y * 1024), 0, 65535);
      view.setUint16(2 * (row * 513 + col), value, true);
    }
  }
  return bytes;
}

export function exportPinesCSV(placements) {
  const lines = ['x_m,y_m,z_m,yaw_rad,scale'];
  for (const root of placements.pines || []) {
    lines.push([root.x, root.y, root.z, root.rot, root.scale].join(','));
  }
  return lines.join('\n') + '\n';
}

export function exportOBJ(objects) {
  const lines = ['# Fieldwork Grove · metres · Y up'];
  let start = 1;
  for (const object of objects) {
    const positions = object.positions;
    const indices = object.indices;
    if (!positions || !positions.length) continue;
    lines.push('o ' + object.name);
    for (let i = 0; i < positions.length; i += 3) {
      lines.push('v ' + positions[i].toFixed(5) + ' ' + positions[i + 1].toFixed(5) + ' ' + positions[i + 2].toFixed(5));
    }
    for (let i = 0; i < indices.length; i += 3) {
      lines.push('f ' + (start + indices[i]) + ' ' + (start + indices[i + 1]) + ' ' + (start + indices[i + 2]));
    }
    start += positions.length / 3;
  }
  return lines.join('\n') + '\n';
}

export function mergePrimitives(primitives) {
  const out = { positions: [], normals: [], colors: [], indices: [] };
  let offset = 0;
  for (const primitive of primitives) {
    if (!primitive || !primitive.positions || !primitive.positions.length) continue;
    const vertexCount = primitive.positions.length / 3;
    for (let i = 0; i < primitive.positions.length; i++) out.positions.push(primitive.positions[i]);
    if (primitive.normals && primitive.normals.length === primitive.positions.length) {
      for (let i = 0; i < primitive.normals.length; i++) out.normals.push(primitive.normals[i]);
    } else {
      for (let i = 0; i < vertexCount; i++) out.normals.push(0, 1, 0);
    }
    if (primitive.colors && primitive.colors.length >= vertexCount * 3) {
      for (let i = 0; i < vertexCount * 3; i++) out.colors.push(primitive.colors[i]);
    } else {
      for (let i = 0; i < vertexCount; i++) out.colors.push(1, 1, 1);
    }
    for (let i = 0; i < primitive.indices.length; i++) out.indices.push(primitive.indices[i] + offset);
    offset += vertexCount;
  }
  return {
    positions: f32(out.positions),
    normals: f32(out.normals),
    colors: f32(out.colors),
    indices: u32(out.indices)
  };
}

class BinBuilder {
  constructor() {
    this.parts = [];
    this.length = 0;
  }
  add(typedArray) {
    const bytes = new Uint8Array(typedArray.buffer, typedArray.byteOffset, typedArray.byteLength);
    const pad = (4 - (this.length % 4)) % 4;
    if (pad) { this.parts.push(new Uint8Array(pad)); this.length += pad; }
    const offset = this.length;
    this.parts.push(bytes);
    this.length += bytes.length;
    return { offset, length: bytes.length };
  }
  bytes() {
    const pad = (4 - (this.length % 4)) % 4;
    const total = this.length + pad;
    const out = new Uint8Array(total);
    let at = 0;
    for (const part of this.parts) { out.set(part, at); at += part.length; }
    return out;
  }
}

export function encodeGLB(scene) {
  const { nodes = [], metadata = {}, materials = null } = scene;
  const bin = new BinBuilder();
  const accessors = [], bufferViews = [], gltfMeshes = [], gltfNodes = [];
  const matList = materials || [{
    name: 'GroveVertexColor',
    pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.88 }
  }];
  let accessorCount = 0;

  const addAccessor = (typedArray, componentType, type, count, extras = {}) => {
    const view = bin.add(typedArray);
    bufferViews.push({ buffer: 0, byteOffset: view.offset, byteLength: view.length });
    accessors.push({ bufferView: bufferViews.length - 1, componentType, count, type, ...extras });
    return accessorCount++;
  };

  for (const node of nodes) {
    const primitives = [];
    for (const primitive of node.primitives || []) {
      if (!primitive.positions || !primitive.positions.length) continue;
      const positions = f32(primitive.positions);
      const vertexCount = positions.length / 3;
      const normals = primitive.normals && primitive.normals.length === positions.length
        ? f32(primitive.normals) : new Float32Array(vertexCount * 3).fill(0);
      if (!primitive.normals) for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
      const colors = primitive.colors && primitive.colors.length >= vertexCount * 3
        ? f32(primitive.colors).slice(0, vertexCount * 3)
        : new Float32Array(vertexCount * 3).fill(1);
      const indices = u32(primitive.indices);
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      for (let i = 0; i < positions.length; i += 3) {
        if (positions[i] < minX) minX = positions[i];
        if (positions[i + 1] < minY) minY = positions[i + 1];
        if (positions[i + 2] < minZ) minZ = positions[i + 2];
        if (positions[i] > maxX) maxX = positions[i];
        if (positions[i + 1] > maxY) maxY = positions[i + 1];
        if (positions[i + 2] > maxZ) maxZ = positions[i + 2];
      }
      const aPos = addAccessor(positions, 5126, 'VEC3', vertexCount, { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] });
      const aNorm = addAccessor(normals, 5126, 'VEC3', vertexCount);
      const aCol = addAccessor(colors, 5126, 'VEC3', vertexCount);
      const aIdx = addAccessor(indices, 5125, 'SCALAR', indices.length);
      primitives.push({
        attributes: { POSITION: aPos, NORMAL: aNorm, COLOR_0: aCol },
        indices: aIdx,
        material: primitive.material ?? 0,
        mode: 4
      });
    }
    if (!primitives.length) continue;
    gltfMeshes.push({ name: node.name, primitives });
    gltfNodes.push({ name: node.name, mesh: gltfMeshes.length - 1 });
  }
  const binary = bin.bytes();
  const json = {
    asset: { version: '2.0', generator: 'Fieldwork Grove', extras: metadata },
    scene: 0,
    scenes: [{ name: 'Grove', nodes: gltfNodes.map((_, i) => i), extras: metadata }],
    nodes: gltfNodes,
    meshes: gltfMeshes,
    materials: matList,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binary.length }]
  };
  const encoder = new TextEncoder();
  let jsonBytes = encoder.encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  if (jsonPad) {
    const padded = new Uint8Array(jsonBytes.length + jsonPad);
    padded.set(jsonBytes);
    padded.fill(0x20, jsonBytes.length);
    jsonBytes = padded;
  }
  const total = 12 + 8 + jsonBytes.length + 8 + binary.length;
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length, true);
  view.setUint32(16, 0x4e4f534a, true);
  out.set(jsonBytes, 20);
  let at = 20 + jsonBytes.length;
  view.setUint32(at, binary.length, true);
  view.setUint32(at + 4, 0x004e4942, true);
  out.set(binary, at + 8);
  return out;
}

export function parseGLB(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  if (view.getUint32(0, true) !== 0x46546c67) throw new Error('Not a GLB file');
  if (view.getUint32(4, true) !== 2) throw new Error('Unsupported GLB version');
  if (view.getUint32(8, true) !== data.byteLength) throw new Error('GLB length mismatch');
  const jsonLength = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a) throw new Error('Missing JSON chunk');
  const json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonLength)));
  const binStart = 20 + jsonLength;
  const binLength = view.getUint32(binStart, true);
  if (view.getUint32(binStart + 4, true) !== 0x004e4942) throw new Error('Missing BIN chunk');
  const bin = data.subarray(binStart + 8, binStart + 8 + binLength);
  return { json, bin };
}

export function buildMetadata(world, placements, counts, options = {}) {
  const weather = options.weather ?? 'fair';
  const activeBiome = normalizeBiome(options.biome ?? world.settings?.biome ?? 'plains');
  const biomeDef = getBiome(activeBiome);
  const biomeCounts = typeof world.biomeSummary === 'function' ? world.biomeSummary(BIOMES.length) : [];
  const flora = placements && placements.flora ? Object.keys(placements.flora) : [];
  const staticGeometry = ['terrain', 'water', 'pines', 'deciduous', 'birch', 'bushes', 'rocks',
    ...flora.map(species => species === 'grass' ? 'grass' : species), 'wildflowers',
    ...(options.includePeople ? ['people'] : [])];
  return {
    generator: 'Fieldwork Grove',
    format: 'grove-1',
    revision: 2,
    seed: world.seed,
    weather,
    bearing: options.bearing ?? 249,
    units: 'metres',
    axes: { up: '+Y', forward: '+Z', handedness: 'right' },
    terrain: { cellSize: 0.25, waterLevel: 0, coreTileMetres: 20, r16Scale: 1024, r16Offset: 32768 },
    biome: {
      active: activeBiome,
      name: biomeDef.name,
      kind: biomeDef.kind,
      grass: biomeDef.grassHex,
      material: materialSpecFor(biomeDef, weather),
      present: biomeCounts.map(b => ({ id: b.id, name: b.name, share: Math.round(b.share * 1000) / 1000 }))
    },
    staticGeometry,
    animation: 'Wind sway, weather, water ripples and islander walking are Grove preview / runtime effects and are not baked into static geometry.',
    runtimeSimulation: {
      islanders: options.includePeople ? 'Static rest pose exported; save the Grove JSON to keep the live People simulation.' : 'Excluded from this export.',
      weather: 'Use Grove weather presets in the preview or AllWeatherJS at runtime.'
    },
    counts: counts || {}
  };
}

export { CORE_N };
