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

function pineGeometry(variant, palette) {
  const trunk = new T.CylinderGeometry(0.042, 0.082, 0.66, 6);
  const parts = [{ geometry: trunk, color: 0x775136, matrix: new T.Matrix4().makeTranslation(0, 0.33, 0) }];
  const layers = variant === 0
    ? [[0.48, 0.76, 0.80], [0.40, 0.68, 1.17], [0.29, 0.60, 1.52]]
    : variant === 1
      ? [[0.58, 0.72, 0.69], [0.49, 0.66, 1.04], [0.35, 0.58, 1.36]]
      : [[0.37, 0.82, 0.80], [0.31, 0.74, 1.24], [0.23, 0.64, 1.64]];
  const shades = palette && palette.pine ? [palette.pine[0], palette.pine[1], palette.pine[2]] : [0x2c5a48, 0x386d53, 0x4a805d];
  layers.forEach(([radius, height, y], i) => {
    parts.push({ geometry: new T.ConeGeometry(radius, height, 7), color: shades[i], matrix: new T.Matrix4().makeTranslation(0, y, 0) });
  });
  return mergeColored(parts);
}

function deciduousGeometry(palette) {
  const parts = [
    { geometry: new T.CylinderGeometry(0.05, 0.09, 0.64, 6), color: 0x755138, matrix: new T.Matrix4().makeTranslation(0, 0.32, 0) },
    meshAt(new T.IcosahedronGeometry(0.44, 1), 0, 0.94, 0, 1, 0.86, 1, 0, 0.3, 0),
    meshAt(new T.IcosahedronGeometry(0.30, 0), 0.26, 0.78, 0.12, 1, 0.9, 1, 0, 0, 0),
    meshAt(new T.IcosahedronGeometry(0.27, 0), -0.24, 0.82, -0.1, 1, 0.9, 1, 0, 0, 0)
  ];
  const leaf = palette && palette.deciduous ? palette.deciduous : [0x628d4d, 0x568046, 0x6f9953];
  const colors = [null, leaf[0], leaf[1], leaf[2]];
  parts.forEach((p, i) => { if (colors[i] !== null) p.color = colors[i]; });
  // spread colours across crown vertices for a little variation
  const g = mergeColored(parts.map((p, i) => ({ ...p, color: p.color ?? (palette && palette.deciduous ? palette.deciduous[0] : 0x5f894b) })));
  return g;
}

function birchGeometry(palette) {
  const parts = [
    { geometry: new T.CylinderGeometry(0.034, 0.055, 0.82, 6), color: palette && palette.birch ? 0x6b5648 : 0xe6dfcf, matrix: new T.Matrix4().makeTranslation(0, 0.41, 0) },
    { geometry: new T.CylinderGeometry(0.056, 0.058, 0.035, 6), color: 0x4c4b43, matrix: new T.Matrix4().makeTranslation(0, 0.31, 0) },
    { geometry: new T.CylinderGeometry(0.048, 0.05, 0.028, 6), color: 0x55534a, matrix: new T.Matrix4().makeTranslation(0, 0.55, 0) },
    meshAt(new T.IcosahedronGeometry(0.33, 1), 0, 1.08, 0, 1, 0.95, 1, 0, 0.4, 0),
    meshAt(new T.IcosahedronGeometry(0.24, 0), 0.18, 1.27, 0.06, 1, 0.9, 1),
    meshAt(new T.IcosahedronGeometry(0.22, 0), -0.2, 1.15, -0.08, 1, 0.9, 1)
  ];
  const leaf = palette && palette.birch ? palette.birch : [0x8aab5c, 0x9ab968, 0x7e9f52];
  [0, 1, 2, 3, 4, 5].forEach(i => { if (i >= 3) parts[i].color = i === 3 ? leaf[0] : i === 4 ? leaf[1] : leaf[2]; });
  return mergeColored(parts);
}

function bushGeometry(variant, palette) {
  const parts = [];
  const palette0 = palette && palette.bush ? palette.bush : [0x4f7c44, 0x5f8b4c, 0x46713e];
  const offsets = variant === 0
    ? [[0, 0.24, 0, 0.31], [0.19, 0.19, 0.08, 0.23], [-0.16, 0.17, -0.07, 0.21]]
    : variant === 1
      ? [[0, 0.2, 0, 0.36], [0.16, 0.16, -0.1, 0.22], [-0.18, 0.14, 0.08, 0.2], [0.02, 0.33, 0.04, 0.2]]
      : [[0.01, 0.18, 0, 0.28], [-0.17, 0.16, 0.06, 0.22], [0.15, 0.15, -0.06, 0.2]];
  offsets.forEach(([x, y, z, r], i) => {
    parts.push({ geometry: new T.IcosahedronGeometry(r, 0), color: palette0[i % palette0.length], matrix: new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeScale(1, 0.82, 1)) });
  });
  return mergeColored(parts);
}

function rockGeometry(variant) {
  const g = new T.DodecahedronGeometry(0.22, 0);
  const scales = variant === 0 ? [1.15, 0.72, 0.92] : variant === 1 ? [0.9, 0.95, 1.15] : [1.3, 0.58, 0.78];
  const parts = [{ geometry: g, color: variant === 1 ? 0x77776f : 0x8b897e, matrix: new T.Matrix4().makeScale(...scales).multiply(new T.Matrix4().makeTranslation(0, 0.16, 0)) }];
  return mergeColored(parts);
}

/* -------------------------------------------------------------------------- */
/* Ground flora: neutral gradients are tinted per instance by biome + jitter   */
/* -------------------------------------------------------------------------- */

function finishGeometry(positions, colors) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

function bladeClumpGeometry({ blades = 5, height = 0.36, width = 0.032, spread = 0.02, lean = 0.06, bend = 0.55, root = 0.34, tip = 1.0, round = false } = {}) {
  const positions = [], colors = [];
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI + b * 0.37;
    const ca = Math.cos(a), sa = Math.sin(a);
    const l = lean * (0.7 + (b % 3) * 0.25);
    const h = height * (b % 2 === 0 ? 1 : 0.82) * (0.9 + (b % 3) * 0.06);
    const w = width * (round ? 1.2 : 1) * (1 - (b % 3) * 0.07);
    const bx = (b - (blades - 1) / 2) * spread;
    const p = [
      [bx - ca * w, 0, -sa * w], [bx + ca * w, 0, sa * w],
      [bx - ca * w * 0.7 + sa * l * bend, h * bend, -sa * w * 0.7 - ca * l * bend],
      [bx + ca * w * 0.7 + sa * l * bend, h * bend, sa * w * 0.7 - ca * l * bend],
      [bx + sa * l * 1.9, h, -ca * l * 1.9]
    ];
    const tris = [[0, 1, 3], [0, 3, 2], [2, 3, 4]];
    const yc = [0.16, 0.5, 0.55, 0.62, 1.0];
    for (const tri of tris) {
      for (const i of tri) {
        positions.push(...p[i]);
        const c = root + (tip - root) * yc[i];
        colors.push(c, c, c);
      }
    }
  }
  return finishGeometry(positions, colors);
}

function fernGeometry() {
  const positions = [], colors = [];
  const fronds = 6;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (f % 2) * 0.24;
    const dx = Math.cos(a), dz = Math.sin(a);
    const px = -dz, pz = dx;
    const len = 0.52 + (f % 3) * 0.06;
    const width = 0.095;
    let prev = null;
    for (let k = 0; k <= 3; k++) {
      const t = k / 3;
      const dist = 0.04 + t * len;
      const y = 0.04 + Math.sin(t * Math.PI * 0.84) * 0.54;
      const w = width * (0.22 + Math.sin(t * Math.PI) * 0.95);
      const cx = dx * dist, cz = dz * dist;
      const L = [cx - px * w, y, cz - pz * w], Rr = [cx + px * w, y, cz + pz * w];
      const shade = 0.36 + 0.64 * t;
      if (prev) {
        const verts = [prev.L, prev.R, Rr, prev.L, Rr, L];
        const shades = [prev.shade, prev.shade, shade, prev.shade, shade, shade];
        for (let i = 0; i < 6; i++) {
          const v = verts[i];
          positions.push(v[0], v[1], v[2]);
          const c = shades[i]; colors.push(c, c, c);
        }
      }
      prev = { L, R: Rr, shade };
    }
  }
  return finishGeometry(positions, colors);
}

function shrubGeometry() {
  const parts = [];
  const leaves = [
    [0, 0.24, 0, 0.22, 0xb8b8b8], [0.17, 0.18, 0.08, 0.16, 0x9a9a9a],
    [-0.15, 0.17, -0.06, 0.17, 0xc8c8c8], [0.03, 0.37, 0.04, 0.15, 0xdcdcdc],
    [0.06, 0.16, -0.16, 0.14, 0xa8a8a8], [-0.08, 0.3, 0.12, 0.13, 0xcecece]
  ];
  leaves.forEach(([x, y, z, r, c], i) => {
    const geo = new T.OctahedronGeometry(r, 0);
    parts.push({
      geometry: geo, color: c,
      matrix: new T.Matrix4().makeTranslation(x, y, z)
        .multiply(new T.Matrix4().makeRotationY(i * 0.7))
        .multiply(new T.Matrix4().makeScale(1.15, 0.72, 1.15))
    });
  });
  return mergeColored(parts);
}

function vineGeometry() {
  const positions = [], colors = [];
  const vines = 3;
  for (let v = 0; v < vines; v++) {
    const ang = (v / vines) * Math.PI * 2 + 0.3;
    let prev = null;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const r = 0.16 + t * 0.52;
      const a = ang + t * 1.25 * (v % 2 ? -1 : 1) + Math.sin(t * 6 + v) * 0.24;
      const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
      const y = 0.026 + Math.sin(t * Math.PI) * 0.055 * (v % 2 ? 0.6 : 1);
      const w = 0.048 * (0.65 + 0.5 * Math.sin(t * Math.PI));
      const nx = Math.cos(a), nz = Math.sin(a);
      const L = [cx + nx * w, y, cz + nz * w], Rr = [cx - nx * w, y, cz - nz * w];
      const shade = 0.42 + 0.58 * t;
      if (prev) {
        const verts = [prev.L, prev.R, Rr, prev.L, Rr, L];
        const shades = [prev.shade, prev.shade, shade, prev.shade, shade, shade];
        for (let i = 0; i < 6; i++) {
          positions.push(verts[i][0], verts[i][1], verts[i][2]);
          const c = shades[i]; colors.push(c, c, c);
        }
      }
      prev = { L, R: Rr, shade };
    }
  }
  return finishGeometry(positions, colors);
}

function petalGeometry() {
  const positions = [], colors = [];
  const petals = [
    [0, 0, 0.075, 0.25, 0.88], [0.085, 0.03, 0.055, -0.4, 0.96],
    [-0.075, -0.02, 0.05, 0.95, 0.8], [0.025, 0.06, 0.045, 1.7, 0.92],
    [-0.03, -0.065, 0.04, 2.5, 0.84]
  ];
  for (const [x, z, len, rot, shade] of petals) {
    const c = Math.cos(rot), s = Math.sin(rot);
    const pts = [[0, len], [-len * 0.55, 0], [0, -len * 0.55], [len * 0.55, 0]];
    for (const idx of [0, 1, 3, 1, 2, 3]) {
      const lx = pts[idx][0], lz = pts[idx][1];
      positions.push(x + lx * c - lz * s, 0.014, z + lx * s + lz * c);
      const g = idx === 0 ? Math.min(1, shade + 0.08) : shade;
      colors.push(g, g, g);
    }
  }
  return finishGeometry(positions, colors);
}

function evergreenGeometry() {
  const parts = [
    { geometry: new T.CylinderGeometry(0.032, 0.05, 0.26, 5), color: 0x6a6a6a, matrix: new T.Matrix4().makeTranslation(0, 0.13, 0) },
    { geometry: new T.ConeGeometry(0.25, 0.34, 6), color: 0x9c9c9c, matrix: new T.Matrix4().makeTranslation(0, 0.32, 0) },
    { geometry: new T.ConeGeometry(0.19, 0.3, 6), color: 0xbcbcbc, matrix: new T.Matrix4().makeTranslation(0, 0.46, 0) },
    { geometry: new T.ConeGeometry(0.12, 0.26, 6), color: 0xdcdcdc, matrix: new T.Matrix4().makeTranslation(0, 0.6, 0) }
  ];
  return mergeColored(parts);
}

function cattailGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7, r = i === 0 ? 0 : 0.055;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = 0.42 + (i % 2) * 0.1;
    parts.push({
      geometry: new T.ConeGeometry(0.024, h, 4), color: i % 2 ? 0xb8b8b8 : 0xd0d0d0,
      matrix: new T.Matrix4().makeTranslation(x, h / 2, z).multiply(new T.Matrix4().makeRotationZ((i - 1.5) * 0.08))
    });
    if (i < 3) {
      parts.push({
        geometry: new T.CylinderGeometry(0.022, 0.022, 0.11, 5, 1, true), color: 0x8e6b4d,
        matrix: new T.Matrix4().makeTranslation(x, h + 0.035, z)
      });
    }
  }
  return mergeColored(parts);
}

function mossGeometry() {
  const parts = [];
  const mounds = [[0, 0.13, 0, 0.2, 0x9a9a9a], [0.16, 0.1, 0.05, 0.14, 0xb4b4b4], [-0.14, 0.09, -0.04, 0.13, 0x8a8a8a]];
  for (const [x, y, z, r, c] of mounds) {
    parts.push({
      geometry: new T.OctahedronGeometry(r, 1), color: c,
      matrix: new T.Matrix4().makeTranslation(x, y, z).multiply(new T.Matrix4().makeScale(1.25, 0.55, 1.25))
    });
  }
  return mergeColored(parts);
}

function lilypadGeometry() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const geo = new T.CircleGeometry(i === 0 ? 0.17 : 0.115, 7, 0.36, Math.PI * 1.74);
    geo.rotateX(-Math.PI / 2);
    const m = new T.Matrix4().makeTranslation(i === 0 ? 0 : 0.15, 0.012 + i * 0.002, i === 0 ? 0 : -0.11);
    parts.push({ geometry: geo, color: i === 0 ? 0x9a9a9a : 0xb8b8b8, matrix: m });
  }
  parts.push({ geometry: new T.ConeGeometry(0.035, 0.09, 4), color: 0xe8e8e8, matrix: new T.Matrix4().makeTranslation(-0.07, 0.065, 0.05) });
  return mergeColored(parts);
}

function crystalGeometry() {
  const parts = [];
  const specs = [[-0.09, 0.02, 0.5, 0x9a9a9a, 0.16], [0.08, 0.05, 0.62, 0xb0b0b0, -0.2], [0.01, -0.08, 0.7, 0xc4c4c4, 0.08], [0.12, -0.06, 0.42, 0x8a8a8a, -0.12], [-0.06, 0.1, 0.38, 0xa8a8a8, -0.18]];
  for (const [x, z, h, c, tilt] of specs) {
    parts.push({
      geometry: new T.ConeGeometry(0.042, h, 4), color: c,
      matrix: new T.Matrix4().makeTranslation(x, h / 2 - 0.01, z)
        .multiply(new T.Matrix4().makeRotationZ(tilt)).multiply(new T.Matrix4().makeRotationY(x * 7 + z * 5))
    });
  }
  return mergeColored(parts);
}

function sunreedGeometry() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.45, r = i === 0 ? 0 : 0.05;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = i === 0 ? 0.62 : 0.46 + (i % 2) * 0.08;
    parts.push({
      geometry: new T.ConeGeometry(0.019, h, 4), color: i % 2 ? 0xc8c8c8 : 0xe2e2e2,
      matrix: new T.Matrix4().makeTranslation(x, h / 2, z).multiply(new T.Matrix4().makeRotationZ((i - 1.5) * 0.1))
    });
    if (i < 3) {
      parts.push({
        geometry: new T.OctahedronGeometry(0.034, 0), color: 0xf0f0f0,
        matrix: new T.Matrix4().makeTranslation(x, h + 0.025, z).multiply(new T.Matrix4().makeScale(0.75, 1.45, 0.75))
      });
    }
  }
  return mergeColored(parts);
}

function succulentGeometry() {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const cone = new T.ConeGeometry(0.052, 0.2, 4);
    const m = new T.Matrix4().makeRotationY(a)
      .multiply(new T.Matrix4().makeRotationZ(0.95))
      .multiply(new T.Matrix4().makeTranslation(0, 0.1, 0));
    parts.push({ geometry: cone, color: i % 2 ? 0xb4b4b4 : 0xd2d2d2, matrix: m });
  }
  parts.push({
    geometry: new T.OctahedronGeometry(0.07, 0), color: 0xf0f0f0,
    matrix: new T.Matrix4().makeTranslation(0, 0.11, 0).multiply(new T.Matrix4().makeScale(1, 1.3, 1))
  });
  return mergeColored(parts);
}

function iceReedGeometry() {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, r = i === 0 ? 0 : 0.045;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = i === 0 ? 0.68 : 0.44 + (i % 3) * 0.09;
    parts.push({
      geometry: new T.ConeGeometry(0.02, h, 4), color: i === 0 ? 0xf6f6f6 : i % 2 ? 0xcccccc : 0xdedede,
      matrix: new T.Matrix4().makeTranslation(x, h / 2, z)
        .multiply(new T.Matrix4().makeRotationZ((i - 2.5) * 0.075))
    });
  }
  return mergeColored(parts);
}

function groundGeometryFor(species) {
  switch (species) {
    case 'grass': return bladeClumpGeometry({ blades: 5, height: 0.36, width: 0.032, spread: 0.02, lean: 0.06, bend: 0.55, root: 0.32, tip: 1.0 });
    case 'tuft': return bladeClumpGeometry({ blades: 6, height: 0.24, width: 0.036, spread: 0.026, lean: 0.075, bend: 0.52, root: 0.4, tip: 1.0, round: true });
    case 'fern': return fernGeometry();
    case 'shrub': return shrubGeometry();
    case 'vine': return vineGeometry();
    case 'petal': return petalGeometry();
    case 'reed': return bladeClumpGeometry({ blades: 5, height: 0.62, width: 0.02, spread: 0.024, lean: 0.03, bend: 0.8, root: 0.3, tip: 1.0 });
    case 'dryStalk': return bladeClumpGeometry({ blades: 5, height: 0.6, width: 0.012, spread: 0.03, lean: 0.032, bend: 0.84, root: 0.46, tip: 1.0 });
    case 'sedge': return bladeClumpGeometry({ blades: 7, height: 0.2, width: 0.044, spread: 0.03, lean: 0.036, bend: 0.58, root: 0.38, tip: 1.0, round: true });
    case 'evergreen': return evergreenGeometry();
    case 'cattail': return cattailGeometry();
    case 'moss': return mossGeometry();
    case 'lilypad': return lilypadGeometry();
    case 'crystal': return crystalGeometry();
    case 'sunreed': return sunreedGeometry();
    case 'succulent': return succulentGeometry();
    case 'icereed': return iceReedGeometry();
    default: return bladeClumpGeometry();
  }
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
    // Biome-coloured tree/bush geometry cache. Plains keeps the original build defaults.
    tree(kind, variant, biomeId = 'plains') {
      const key = `tree:${kind}:${variant || 0}:${biomeId}`;
      return lazy(key, () => {
        const pal = biomeId && biomeId !== 'plains' && globalThis.FieldworkBiomes
          ? globalThis.FieldworkBiomes.getBiome(biomeId).treePalette : null;
        if (kind === 'pine') return pineGeometry(variant || 0, pal);
        if (kind === 'birch') return birchGeometry(pal);
        return deciduousGeometry(pal);
      });
    },
    bush(variant, biomeId = 'plains') {
      const key = `bush:${variant}:${biomeId}`;
      return lazy(key, () => {
        const pal = biomeId && biomeId !== 'plains' && globalThis.FieldworkBiomes
          ? globalThis.FieldworkBiomes.getBiome(biomeId).treePalette : null;
        return bushGeometry(variant, pal);
      });
    },
    rock: [lazy('rock0', () => rockGeometry(0)), lazy('rock1', () => rockGeometry(1)), lazy('rock2', () => rockGeometry(2))],
    // Species-specific ground flora geometry (no shared global grass mesh).
    ground(species) {
      return lazy('ground:' + species, () => groundGeometryFor(species));
    },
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
