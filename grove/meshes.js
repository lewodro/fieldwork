/* Low-poly geometry builders for Grove (browser only). */
import * as T from '../world/vendor/three.module.min.js';

function mergeColored(parts) {
  let positions = [], normals = [], colors = [];
  const color = new T.Color();
  for (const part of parts) {
    const source = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
    if (part.matrix) source.applyMatrix4(part.matrix);
    if (!source.attributes.normal) source.computeVertexNormals();
    const p = source.attributes.position, n = source.attributes.normal;
    color.set(part.color ?? 0xffffff);
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      colors.push(color.r, color.g, color.b);
    }
    source.dispose();
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  geometry.computeBoundingBox();
  return geometry;
}

const meshAt = (geometry, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
  const m = new T.Matrix4();
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
  m.compose(new T.Vector3(x, y, z), q, new T.Vector3(sx, sy, sz));
  return { geometry, matrix: m };
};

function pineGeometry(variant) {
  const trunk = new T.CylinderGeometry(0.042, 0.082, 0.66, 6);
  const parts = [{ geometry: trunk, color: 0x775136, matrix: new T.Matrix4().makeTranslation(0, 0.33, 0) }];
  const layers = variant === 0
    ? [[0.48, 0.76, 0.80], [0.40, 0.68, 1.17], [0.29, 0.60, 1.52]]
    : variant === 1
      ? [[0.58, 0.72, 0.69], [0.49, 0.66, 1.04], [0.35, 0.58, 1.36]]
      : [[0.37, 0.82, 0.80], [0.31, 0.74, 1.24], [0.23, 0.64, 1.64]];
  const shades = [0x2c5a48, 0x386d53, 0x4a805d];
  layers.forEach(([radius, height, y], i) => {
    parts.push({ geometry: new T.ConeGeometry(radius, height, 7), color: shades[i], matrix: new T.Matrix4().makeTranslation(0, y, 0) });
  });
  return mergeColored(parts);
}

function deciduousGeometry() {
  const parts = [
    { geometry: new T.CylinderGeometry(0.05, 0.09, 0.64, 6), color: 0x755138, matrix: new T.Matrix4().makeTranslation(0, 0.32, 0) },
    meshAt(new T.IcosahedronGeometry(0.44, 1), 0, 0.94, 0, 1, 0.86, 1, 0, 0.3, 0),
    meshAt(new T.IcosahedronGeometry(0.30, 0), 0.26, 0.78, 0.12, 1, 0.9, 1, 0, 0, 0),
    meshAt(new T.IcosahedronGeometry(0.27, 0), -0.24, 0.82, -0.1, 1, 0.9, 1, 0, 0, 0)
  ];
  const colors = [null, 0x628d4d, 0x568046, 0x6f9953];
  parts.forEach((p, i) => { if (colors[i] !== null) p.color = colors[i]; });
  // spread colours across crown vertices for a little variation
  const g = mergeColored(parts.map((p, i) => ({ ...p, color: p.color ?? 0x5f894b })));
  return g;
}

function birchGeometry() {
  const parts = [
    { geometry: new T.CylinderGeometry(0.034, 0.055, 0.82, 6), color: 0xe6dfcf, matrix: new T.Matrix4().makeTranslation(0, 0.41, 0) },
    { geometry: new T.CylinderGeometry(0.056, 0.058, 0.035, 6), color: 0x4c4b43, matrix: new T.Matrix4().makeTranslation(0, 0.31, 0) },
    { geometry: new T.CylinderGeometry(0.048, 0.05, 0.028, 6), color: 0x55534a, matrix: new T.Matrix4().makeTranslation(0, 0.55, 0) },
    meshAt(new T.IcosahedronGeometry(0.33, 1), 0, 1.08, 0, 1, 0.95, 1, 0, 0.4, 0),
    meshAt(new T.IcosahedronGeometry(0.24, 0), 0.18, 1.27, 0.06, 1, 0.9, 1),
    meshAt(new T.IcosahedronGeometry(0.22, 0), -0.2, 1.15, -0.08, 1, 0.9, 1)
  ];
  [0, 1, 2, 3, 4, 5].forEach(i => { if (i >= 3) parts[i].color = i === 3 ? 0x8aab5c : i === 4 ? 0x9ab968 : 0x7e9f52; });
  return mergeColored(parts);
}

function bushGeometry(variant) {
  const parts = [];
  const palette = [0x4f7c44, 0x5f8b4c, 0x46713e];
  const offsets = variant === 0
    ? [[0, 0.24, 0, 0.31], [0.19, 0.19, 0.08, 0.23], [-0.16, 0.17, -0.07, 0.21]]
    : variant === 1
      ? [[0, 0.2, 0, 0.36], [0.16, 0.16, -0.1, 0.22], [-0.18, 0.14, 0.08, 0.2], [0.02, 0.33, 0.04, 0.2]]
      : [[0.01, 0.18, 0, 0.28], [-0.17, 0.16, 0.06, 0.22], [0.15, 0.15, -0.06, 0.2]];
  offsets.forEach(([x, y, z, r], i) => {
    parts.push({ geometry: new T.IcosahedronGeometry(r, 0), color: palette[i % palette.length], matrix: new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeScale(1, 0.82, 1)) });
  });
  return mergeColored(parts);
}

function rockGeometry(variant) {
  const g = new T.DodecahedronGeometry(0.22, 0);
  const scales = variant === 0 ? [1.15, 0.72, 0.92] : variant === 1 ? [0.9, 0.95, 1.15] : [1.3, 0.58, 0.78];
  const parts = [{ geometry: g, color: variant === 1 ? 0x77776f : 0x8b897e, matrix: new T.Matrix4().makeScale(...scales).multiply(new T.Matrix4().makeTranslation(0, 0.16, 0)) }];
  return mergeColored(parts);
}

function grassGeometry() {
  const positions = [], colors = [], normals = [];
  const root = new T.Color(0x3c6935), tip = new T.Color(0xa6c668);
  const blades = 5;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI + b * 0.37;
    const ca = Math.cos(a), sa = Math.sin(a);
    const lean = 0.06 + (b % 2) * 0.04;
    const h = b % 2 === 0 ? 0.36 : 0.29;
    const w = 0.032;
    const bx = (b - 2) * 0.02;
    const p = [
      [bx - ca * w, 0, -sa * w], [bx + ca * w, 0, sa * w],
      [bx - ca * w * 0.72 + sa * lean, h * 0.55, -sa * w * 0.72 - ca * lean],
      [bx + ca * w * 0.72 + sa * lean, h * 0.55, sa * w * 0.72 - ca * lean],
      [bx + sa * lean * 1.9, h, -ca * lean * 1.9]
    ];
    const tris = [[0, 1, 3], [0, 3, 2], [2, 3, 4]];
    const yc = [0.2, 0.6, 0.6, 0.65, 1];
    for (const tri of tris) {
      for (const i of tri) {
        positions.push(...p[i]);
        const c = root.clone().lerp(tip, yc[i]);
        colors.push(c.r, c.g, c.b);
        normals.push(0, 1, 0);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function flowerStemGeometry() {
  const parts = [
    { geometry: new T.CylinderGeometry(0.009, 0.012, 0.3, 4), color: 0x4e7d43, matrix: new T.Matrix4().makeTranslation(0, 0.15, 0) },
    meshAt(new T.ConeGeometry(0.035, 0.12, 3), 0.035, 0.12, 0, 1, 1, 1, 0, 0, -0.75),
    meshAt(new T.ConeGeometry(0.032, 0.11, 3), -0.032, 0.1, 0.01, 1, 1, 1, 0, 0, 0.75)
  ];
  return mergeColored(parts);
}

function flowerHeadGeometry() {
  const parts = [];
  const petals = 5;
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    parts.push({
      geometry: new T.IcosahedronGeometry(0.046, 0), color: 0xffffff,
      matrix: new T.Matrix4().makeTranslation(Math.cos(a) * 0.055, 0.3, Math.sin(a) * 0.055)
        .multiply(new T.Matrix4().makeScale(1.15, 0.55, 1.15))
    });
  }
  parts.push({ geometry: new T.IcosahedronGeometry(0.034, 0), color: 0xfff0a8, matrix: new T.Matrix4().makeTranslation(0, 0.318, 0) });
  return mergeColored(parts);
}

export function buildVegetationGeometries() {
  const cache = {};
  const lazy = (key, fn) => cache[key] || (cache[key] = fn());
  return {
    pine: [lazy('pine0', () => pineGeometry(0)), lazy('pine1', () => pineGeometry(1)), lazy('pine2', () => pineGeometry(2))],
    deciduous: lazy('deciduous', deciduousGeometry),
    birch: lazy('birch', birchGeometry),
    bush: [lazy('bush0', () => bushGeometry(0)), lazy('bush1', () => bushGeometry(1)), lazy('bush2', () => bushGeometry(2))],
    rock: [lazy('rock0', () => rockGeometry(0)), lazy('rock1', () => rockGeometry(1)), lazy('rock2', () => rockGeometry(2))],
    grass: lazy('grass', grassGeometry),
    flowerStem: lazy('flowerStem', flowerStemGeometry),
    flowerHead: lazy('flowerHead', flowerHeadGeometry)
  };
}

export function buildPeopleGeometries() {
  const part = (geometry, y = 0, z = 0, x = 0) => {
    const g = geometry.clone();
    if (x || y || z) g.translate(x, y, z);
    return g;
  };
  return {
    torso: part(new T.CylinderGeometry(0.082, 0.108, 0.25, 6), 0.375),
    head: part(new T.IcosahedronGeometry(0.074, 0), 0, 0, 0),
    hair: part(new T.SphereGeometry(0.079, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.56)),
    leg: part(new T.BoxGeometry(0.07, 0.235, 0.068), -0.1175),
    arm: part(new T.BoxGeometry(0.052, 0.205, 0.056), -0.1025)
  };
}

export function makeColoredMaterial(options = {}) {
  return new T.MeshStandardMaterial({
    vertexColors: true,
    flatShading: true,
    roughness: 0.88,
    metalness: 0,
    side: options.doubleSided ? T.DoubleSide : T.FrontSide,
    ...options.material
  });
}

export { T };
