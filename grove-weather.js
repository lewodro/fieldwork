/*! AllWeatherJS 0.3.0 · upstream 8e715ffa6f6e8761f96f9fff88a0ad16f54db00a
MIT License

Copyright (c) 2026 Max Liebscher and AllWeatherJS contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

*/
var GroveWeather = (() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, { get: all[name], enumerable: true });
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

  // entry.js
  var entry_exports = {};
  __export(entry_exports, {
    createWeather: () => createWeather
  });

  // src/weather/column.js
  var cellPeriod = 52428.8;
  var cloudBase = 307;
  var shift = Object.freeze([0.247, 0.685]);
  var slope = Object.freeze([0.48, -0.41]);
  var fieldOffset = Object.freeze([-152, -271, 44]);
  function fillColumns(data, size) {
    if (!(data instanceof Uint8Array) || !Number.isInteger(size) || size < 8 || data.length !== size * size * 4) throw RangeError("Expected an RGBA8 weather map");
    for (let z = 0; z < size; z++) {
      const row = z * size, up = (z + size - 1) % size * size, down = (z + 1) % size * size;
      const north = (z + size - 2) % size * size, south = (z + 2) % size * size;
      for (let x = 0; x < size; x++) {
        const l = (x + size - 1) % size, r = (x + 1) % size;
        const sum = 6 * data[4 * (row + x)] + 4 * (data[4 * (row + l)] + data[4 * (row + r)]) + 4 * (data[4 * (up + x)] + data[4 * (down + x)]) + 2 * (data[4 * (up + l)] + data[4 * (down + r)] + data[4 * (up + r)] + data[4 * (down + l)]) + data[4 * (north + l)] + data[4 * (south + r)];
        data[4 * (row + x) + 3] = sum + 16 >> 5;
      }
    }
    return data;
  }
  function columnAt(map2, x, y, z) {
    const n = map2.width, bytes = map2.data;
    const u = ((x + slope[0] * y) / cellPeriod + shift[0]) * n - 0.5;
    const v = ((z + slope[1] * y) / cellPeriod + shift[1]) * n - 0.5;
    const i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j;
    const left = i - n * Math.floor(i / n), upper = j - n * Math.floor(j / n);
    const a = 4 * left + 3, b = left === n - 1 ? 3 : a + 4;
    const c = 4 * n * upper, d = upper === n - 1 ? 0 : c + 4 * n;
    return ((bytes[c + a] * (1 - fx) + bytes[c + b] * fx) * (1 - fz) + (bytes[d + a] * (1 - fx) + bytes[d + b] * fx) * fz) / 255;
  }
  var fallTime = 23;
  function rainSource(map2, x, z, flow, windX, windZ) {
    return columnAt(
      map2,
      x + flow.x + fieldOffset[0] - windX * fallTime,
      cloudBase + flow.y + fieldOffset[1],
      z + flow.z + fieldOffset[2] - windZ * fallTime
    );
  }
  var rainEdge = 0.348;
  var rainCore = 0.611;
  function columnRate(density) {
    const x = Math.min(1, Math.max(0, (density - rainEdge) / (rainCore - rainEdge)));
    return x * x * (3 - 2 * x);
  }

  // src/weather/coverage.js
  var noiseHash = (x, y) => {
    const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  var noise = (x, y, period) => {
    const wrap2 = (n) => n - period * Math.floor((n + period * 0.5) / period);
    const lattice = (a, b) => noiseHash(wrap2(a), wrap2(b));
    const ix = Math.floor(x), iy = Math.floor(y);
    let u = x - ix, v = y - iy;
    u = u * u * (3 - 2 * u);
    v = v * v * (3 - 2 * v);
    return (lattice(ix, iy) * (1 - u) + lattice(ix + 1, iy) * u) * (1 - v) + (lattice(ix, iy + 1) * (1 - u) + lattice(ix + 1, iy + 1) * u) * v;
  };
  var map;
  function coverageMap() {
    if (map) return map;
    const fieldData = new Uint8Array(512 * 512 * 4);
    for (let z = 0; z < 512; z++)
      for (let x = 0; x < 512; x++) {
        const px = (x + 0.5) * 32 - 8192, pz = (z + 0.5) * 32 - 8192, i = (z * 512 + x) * 4;
        fieldData[i] = Math.round(
          255 * (noise(px * 77 / 16384, pz * 77 / 16384, 77) * 0.7 + noise(px * 158 / 16384 + 21, pz * 158 / 16384 + 21, 158) * 0.3)
        );
      }
    fillColumns(fieldData, 512);
    for (let z = 0; z < 512; z++) {
      for (let x = 0; x < 512; x++) {
        const i = (z * 512 + x) * 4;
        const dx = fieldData[(z * 512 + (x + 1 & 511)) * 4] - fieldData[(z * 512 + (x + 511 & 511)) * 4];
        const dz = fieldData[((z + 1 & 511) * 512 + x) * 4] - fieldData[((z + 511 & 511) * 512 + x) * 4];
        fieldData[i + 1] = Math.min(255, Math.max(0, 128 + dx));
        fieldData[i + 2] = Math.min(255, Math.max(0, 128 + dz));
      }
    }
    map = { width: 512, height: 512, data: fieldData };
    return map;
  }

  // src/weather/cloudscape.js
  var metric = (n) => Number.isFinite(n) && Number.isFinite(Math.fround(n));
  var extent = (n, scale) => metric(n) && n > 0 && Number.isFinite(Math.fround(scale / n));
  function ellipse(spec) {
    if (spec === void 0) return null;
    const { x, z, width, depth } = spec ?? {};
    if (!metric(x) || !metric(z) || !extent(width, 2) || !extent(depth, 2)) {
      throw new RangeError("Expected cloudscape x, z and positive width and depth");
    }
    return Object.freeze({ x, z, across: 2 / width, along: 2 / depth });
  }
  function prepareCloudscape(spec, flow) {
    if (spec == null) return null;
    if (typeof spec !== "object" || Array.isArray(spec)) throw new TypeError("Expected a cloudscape");
    const { bearing = 0, spacing = 320, development = 0.35, streets = 0.3, shelf = 0, cirrus = 0.25, ripples = 0, stratus = 0 } = spec;
    if (!extent(spacing, 320)) throw new RangeError("Expected positive cloud spacing in metres");
    const controls = [development, streets, shelf, cirrus, ripples, stratus];
    if (!Number.isFinite(bearing) || controls.some((v) => !Number.isFinite(v) || v < 0 || v > 1)) {
      throw new RangeError("Invalid cloudscape direction or layer weight");
    }
    const theta = bearing % 360 * Math.PI / 180;
    return Object.freeze({
      originX: flow.x,
      originZ: flow.z,
      axisX: Math.cos(theta),
      axisZ: Math.sin(theta),
      spacing,
      development,
      streets,
      shelf,
      cirrus,
      ripples,
      stratus,
      shower: ellipse(spec.shower),
      opening: ellipse(spec.opening)
    });
  }
  function showerRate(s, x, z) {
    const c = s.cloudscape, cell = c.shower;
    const dx = x + (s.flow.x - c.originX) - cell.x - s.windX * fallTime;
    const dz = z + (s.flow.z - c.originZ) - cell.z - s.windZ * fallTime;
    const a = (dx * c.axisX + dz * c.axisZ) * cell.across;
    const b = (dx * c.axisZ - dz * c.axisX) * cell.along;
    const t = Math.max(0, Math.min(1, (1 - a * a - b * b) / 0.84));
    return t * t * (3 - 2 * t);
  }

  // src/weather/forecast.js
  function nextWeather({ season, hour, day, weather }, window) {
    let x = Math.imul(window + 1, 73244475) ^ Math.imul(day + 23, 668265261) ^ Math.imul(season + 1, 295559667);
    x = Math.imul(x ^ x >>> 16, 2146121005);
    x = Math.imul(x ^ x >>> 15, 2221713035);
    const chance = ((x ^ x >>> 16) >>> 0) / 4294967296;
    if (weather === "storm" || weather === "rain" || weather === "snow") return "cloudy";
    if (weather === "fog") return hour >= 7 && hour <= 14 ? "clear" : "cloudy";
    const lowSun = hour < 8.5 || hour > 21;
    const mist = lowSun ? [0.19, 0.25, 0.49, 0.32][season] ?? 0.22 : 0;
    if (chance < mist) return "fog";
    if (weather !== "cloudy") return "cloudy";
    const shower = [0.36, 0.51, 0.49, 0.46][season] ?? 0.4;
    const p = (chance - mist) / (1 - mist);
    if (p < shower) return season === 3 ? "snow" : season === 0 && p < 0.11 ? "storm" : "rain";
    return p > 0.86 ? "clear" : "fair";
  }

  // src/weather/solar-air.js
  var radius = 6360;
  var top = 100;
  var outer = radius + top;
  var rayleigh = [5802e-6, 0.013558, 0.0331];
  var ozone = [65e-5, 1881e-6, 85e-6];
  var extinction = 444e-5;
  var sq = (x) => x * x;
  var fit = (x) => Math.max(0, Math.min(1, x));
  function profile(z) {
    return [Math.exp(-z / 8), Math.exp(-z / 1.2), Math.max(0, 1 - Math.abs(z - 25) / 15)];
  }
  function path(r, mu) {
    const k = outer * outer - r * r;
    const b = r * mu;
    return Math.sqrt(b * b + k) - b;
  }
  function altitude(r, s, t) {
    return Math.sqrt(r * r + t * (t + 2 * r * s)) - radius;
  }
  function tangent(r) {
    return Math.sqrt(1 - sq(radius / r));
  }
  function solarBeam(height, mu, steps = 64) {
    const r = radius + height;
    if (mu < -tangent(r)) return [0, 0, 0];
    const distance = path(r, mu), minimum = Math.max(0, -mu * r);
    let ray = 0, haze = 0, oz = 0;
    function part(span, sign) {
      if (span <= 0) return;
      const count = Math.ceil(steps * span / distance);
      for (let i = 0; i < count; i++) {
        const dt = span * (2 * i + 1) / (count * count);
        const t = minimum + sign * (span * sq(i / count) + dt * 0.5);
        const [m, a, o] = profile(altitude(r, mu, t));
        ray += m * dt;
        haze += a * dt;
        oz += o * dt;
      }
    }
    part(minimum, -1);
    part(distance - minimum, 1);
    return rayleigh.map((v, k) => Math.exp(-ray * v - haze * extinction - oz * ozone[k]));
  }
  var direct;
  function directTint(out, elevation) {
    if (!direct) {
      direct = new Float32Array(2 * 41);
      for (let i2 = 0; i2 < 41; i2++) {
        const [r, g, b] = solarBeam(0.42, sq(i2 / 40), 96);
        direct[i2 * 2] = g / r;
        direct[i2 * 2 + 1] = b / r;
      }
    }
    const u = Math.sqrt(fit(elevation)) * 40;
    const i = Math.min(39, Math.floor(u)), j = i * 2, t = u - i;
    out.r = 1;
    out.g = direct[j] * (1 - t) + direct[j + 2] * t;
    out.b = direct[j + 1] * (1 - t) + direct[j + 3] * t;
    return out;
  }
  var airSize = Object.freeze({ view: 40, sun: 45, back: 16, below: 12, range: 0.5 });

  // src/weather/solar.js
  var deg = Math.PI / 180;
  var smooth = (a, b, x) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  function sunPosition(hour, day = 225, latitude = 39, north = 0, out = {}) {
    const declination = 23.44 * deg * Math.sin(2 * Math.PI * (day - 81) / 365);
    const a = latitude * deg, h = (hour - 12) * Math.PI / 12, yaw = north * deg;
    const e = -Math.cos(declination) * Math.sin(h);
    const n = Math.sin(declination) * Math.cos(a) - Math.cos(declination) * Math.sin(a) * Math.cos(h);
    out.x = Math.cos(yaw) * e + Math.sin(yaw) * n;
    out.z = Math.sin(yaw) * e - Math.cos(yaw) * n;
    out.y = Math.sin(declination) * Math.sin(a) + Math.cos(declination) * Math.cos(a) * Math.cos(h);
    return out;
  }
  function illuminate(s, latitude, north) {
    const sun = sunPosition(s.hour, s.day, latitude, north, s.sun);
    sunPosition(s.hour + 11.47, s.day + 172, latitude, north, s.moon);
    const night = 1 - smooth(-0.19, 0.051, sun.y);
    const evening = (1 - smooth(0.055, 0.52, sun.y)) * smooth(-0.175, 0.017, sun.y);
    const day = smooth(-0.053, 0.104, sun.y), lunar = smooth(-0.01, 0.22, s.moon.y) * night;
    const overcast = smooth(0.52, 0.98, s.clouds);
    s.night = night;
    s.sunset = evening;
    s.daylight = day;
    s.moonlight = lunar;
    directTint(s.tint, sun.y);
    const haze = 1 - (1 - overcast * 0.63) * (1 - s.fog) * (1 - 0.59 * s.rain) * (1 - 0.42 * s.snow);
    const reflect = 1 - 0.46 * s.rain - 0.23 * s.storm + 0.23 * s.snow;
    const light = (1 - night) * reflect;
    const tone = light * (0.6 - 0.15 * overcast);
    const { horizon: c } = s;
    c.r = 9e-3 + light * (0.232 + 0.331 * evening) * (1 - haze) + tone * haze * 0.934;
    c.g = 0.015 + light * (0.356 + 1e-3 * evening) * (1 - haze) + tone * haze;
    c.b = 0.037 + light * (0.631 - 0.247 * evening) * (1 - haze) + tone * haze * 1.091;
    s.sunlight = day * (1 - 0.82 * overcast) * (1 - 0.88 * s.rain) * (1 - 0.77 * s.snow) * (1 - 0.92 * s.fog);
    s.ambient = 0.065 + 0.51 * (1 - night) * (0.82 + 0.18 * day) * reflect;
    if (s.cloudscape && !s.passage) {
      const bank = s.cloudscape.shelf * smooth(0.28, 0.74, s.clouds);
      const fill = (1 - 0.85 * bank) * (0.33 + 0.67 * smooth(-0.04, 0.23, sun.y));
      const scattered = 1 - (1 - fill) * (1 - night);
      c.r *= scattered;
      c.g *= scattered;
      c.b *= scattered;
      s.ambient *= scattered;
      const sheet = s.cloudscape.stratus * Math.min(1, s.clouds / 0.15);
      s.sunlight *= smooth(-0.029, 0.146, sun.y) * Math.exp(-2.36 * sheet);
      s.ambient += 0.082 * sheet * day * (1 - bank);
    }
  }

  // src/weather/lightning.js
  var sat = (x) => Math.min(1, Math.max(0, x));
  var leaderTime = 0.116;
  var decay = (t, tau) => t < 0 ? 0 : Math.exp(-t / tau);
  function strokeAt(age, strength, index, out) {
    const live = age >= -leaderTime && age < 2.4 && strength > 0;
    out.age = live ? age : 2.4;
    out.leader = out.returnStroke = out.impact = out.afterglow = out.bolt = out.charge = 0;
    if (!live) return out;
    const late = (index & 1) === 1;
    const lead = sat((age + leaderTime) / leaderTime);
    out.leader = lead * (0.91 + 0.09 * lead);
    if (age < 0) {
      out.bolt = strength * (8e-3 + 0.041 * lead) * lead;
      out.charge = strength * 0.066 * lead * lead;
      return out;
    }
    const second = age - (late ? 0.143 : 0.154), last = age - (late ? 0.379 : 0.307);
    const flare = decay(age, 0.052) * 1.41 + decay(second, 0.042) * (late ? 1.06 : 0.86) + decay(last, 0.064) * (late ? 0.73 : 0.32);
    const tail = decay(age, 0.269) + 0.42 * decay(second, 0.19) + 0.53 * decay(last, 0.31);
    out.returnStroke = sat(flare) * strength;
    out.bolt = strength * sat(flare + 0.117 * tail) * sat((0.96 - age) * 4);
    out.impact = strength * sat(1.38 * decay(age, 0.081) + 0.84 * decay(second, 0.068) + (late ? 0.67 : 0.29) * decay(last, 0.108));
    out.afterglow = strength * sat((1 - Math.exp(-age * 39)) * 0.82 * decay(age, 0.47) + 0.19 * decay(second, 0.31) + 0.17 * decay(last, 0.41)) * sat((2.4 - age) * 1.8);
    out.charge = sat(0.71 * out.returnStroke + 0.66 * out.afterglow + 0.12 * out.impact);
    return out;
  }
  function unit(x) {
    x = Math.imul(x ^ x >>> 16, 2146121005);
    x = Math.imul(x ^ x >>> 15, 2221713035);
    return ((x ^ x >>> 16) >>> 0) / 4294967296;
  }
  function lightning(seed, callback) {
    let index = 0, due = Infinity, active = false;
    const stroke = {}, next = {};
    function schedule(t, first) {
      const wait = unit(seed + 11 * index + 7);
      due = t + (first ? 1.8 + wait * 2.7 : 7 + wait * 14);
      next.time = Infinity;
    }
    function locate(s, observer) {
      if (next.time === due) return;
      const k = seed + 11 * index;
      const a = 2 * Math.PI * unit(k + 1), radius2 = 420 + 1590 * unit(k + 2);
      next.x = (observer?.x ?? 0) + radius2 * Math.sin(a);
      next.z = (observer?.z ?? 0) - radius2 * Math.cos(a);
      next.y = 385 + unit(k + 3) * 197;
      next.strength = s.storm * (0.62 + 0.38 * unit(k + 4));
      next.time = due;
      next.id = s.flash.id + 1;
    }
    function update(s, observer) {
      const p = s.flash;
      if (s.storm < 0.15) {
        s.charge = 0;
        p.strength = 0;
        active = false;
        due = Infinity;
        s.strike = null;
        return;
      }
      if (!active) {
        schedule(s.time, true);
        active = true;
      }
      let fired = false;
      while (due <= s.time) {
        locate(s, observer);
        Object.assign(p, next);
        index++;
        schedule(due, false);
        fired = true;
      }
      const preview = s.time >= due - leaderTime;
      if (preview) locate(s, observer);
      const source = preview ? next : p, age = s.time - source.time;
      if (age < 2.4 && source.strength > 0) {
        s.strike = strokeAt(age, source.strength, source.id - 1, stroke);
        stroke.source = source;
        stroke.id = source.id;
        const bearing = 2 * Math.PI * unit(seed + 11 * source.id + 5);
        stroke.cloudX = source.x + source.y * 0.36 * Math.sin(bearing);
        stroke.cloudZ = source.z + source.y * 0.36 * Math.cos(bearing);
        s.charge = preview ? 0 : stroke.charge;
      } else {
        s.charge = 0;
        s.strike = null;
      }
      if (fired && s.time - p.time < 1.8 && callback) callback({ ...p });
    }
    update.reset = () => {
      active = false;
      due = Infinity;
    };
    return update;
  }

  // src/storm-front.js
  var stormFieldGLSL = (
    /*glsl*/
    `
uniform vec4 stormAxis,stormTiming;
vec2 stormCell(vec2 positionXZ){
  vec2 rel=(positionXZ-stormAxis.zw)*stormTiming.w;
  float side=dot(rel,vec2(-stormAxis.y,stormAxis.x));
  float localPhase=stormTiming.x-dot(rel,stormAxis.xy)
    +.61*sin(side*.68+stormTiming.z)+.24*sin(side*2.08-stormTiming.z);
  return vec2(localPhase,side);
}
float stormRain(vec2 positionXZ){
  float age=stormCell(positionXZ).x;
  return smoothstep(9.,11.8,age)-smoothstep(18.1,22.4,age);
}
`
  );
  var stormBendGLSL = stormFieldGLSL + /*glsl*/
  `
vec2 stormBend(vec2 stem){
  if(stormTiming.y<=0.)return vec2(0.);
  vec2 cell=stormCell(stem);
  float t=cell.x;
  float gust=smoothstep(3.1,5.,t)-smoothstep(5.6,7.45,t);
  float blast=smoothstep(8.35,10.7,t)-smoothstep(19.5,23.,t);
  float curl=sin(t*2.38+cell.y*1.41+stormTiming.z)+.46*sin(t*4.8-cell.y*3.1);
  float shove=.125*gust+blast*(.122+.045*curl);
  vec2 side=vec2(-stormAxis.y,stormAxis.x);
  return stormTiming.y*shove*(stormAxis.xy+side*.37*sin(t*1.51-cell.y*2.2+stormTiming.z));
}`;

  // src/weather.js
  var clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  var wrap = (x, n) => x - n * Math.floor(x / n);
  var blend = (a, b, t) => a + (b - a) * t;
  var mix = (dt, tau) => -Math.expm1(-dt / tau);
  var keys = ["clouds", "speed", "rain", "fog", "snow", "storm"];
  function profile2(...values) {
    return Object.freeze(Object.fromEntries(keys.map((k, i) => [k, values[i]])));
  }
  var presets = Object.freeze({
    clear: profile2(0.06, 2.1, 0, 0, 0, 0),
    fair: profile2(0.42, 4.6, 0, 0, 0, 0),
    cloudy: profile2(0.77, 5.1, 0, 0.03, 0, 0),
    fog: profile2(0.6, 1.3, 0, 0.89, 0, 0),
    drizzle: profile2(0.74, 3.8, 0.22, 0.16, 0, 0),
    rain: profile2(0.92, 7.3, 0.79, 0.15, 0, 0),
    storm: profile2(0.98, 13.2, 1, 0.1, 0, 1),
    snow: profile2(0.86, 2.6, 0, 0.21, 0.9, 0)
  });
  function conditions(value) {
    if (typeof value === "string") {
      if (!Object.hasOwn(presets, value)) throw new RangeError("Unknown weather preset: " + value);
      return presets[value];
    }
    if (!value || typeof value !== "object") throw new TypeError("Expected a preset or weather controls");
    const out = {};
    for (const name of Object.keys(value)) {
      if (!keys.includes(name)) throw new RangeError("Unknown weather control: " + name);
      if (!Number.isFinite(value[name])) throw new TypeError("Expected a finite " + name);
      out[name] = clamp(value[name], 0, name === "speed" ? 45 : 1);
    }
    return out;
  }
  function amount(dt, previous, goal, wets, dries) {
    return blend(previous, goal, mix(dt, goal > previous ? wets : dries));
  }
  function createWeather({
    preset = "fair",
    hour = 17 + 40 / 60,
    day = 225,
    latitude = 39,
    north = 0,
    season = 0,
    direction = 249,
    seed = 0,
    timeScale = 1,
    forecastEvery = 0,
    localRain = false,
    transition = 3,
    flashes = true,
    onLightning,
    stormFront = null,
    rainbow = 0,
    cloudscape = null
  } = {}) {
    if (![hour, day, latitude, north, season, direction, seed, timeScale, forecastEvery, transition, rainbow].every(Number.isFinite) || Math.abs(latitude) > 90 || !Number.isInteger(season) || season < 0 || season > 3 || rainbow < 0 || rainbow > 1 || transition < 0 || timeScale < 0 || forecastEvery < 0 || forecastEvery > 0 && forecastEvery < 1) {
      throw new RangeError("Invalid climate or time settings");
    }
    const map2 = localRain ? coverageMap() : null;
    const goal = { ...presets.fair, ...conditions(preset) };
    let name = typeof preset === "string" ? preset : "custom", epoch = 0;
    let bearing = direction * Math.PI / 180;
    const flash = lightning(seed | 0, onLightning);
    const bits = (n) => {
      n = Math.imul(n ^ n >>> 16, 2146121005);
      n = Math.imul(n ^ n >>> 15, 2221713035);
      return (n ^ n >>> 16) / 2147483648;
    };
    const x = bits(seed | 0) * 12672, z = bits(Math.imul(seed | 0, 587)) * 12672;
    const s = {
      ...goal,
      time: 0,
      hour: wrap(hour, 24),
      day: 1 + wrap(day - 1, 365),
      season,
      rainbow,
      flow: { x, y: 0, z },
      airTravel: 0,
      windX: 0,
      windZ: 0,
      wind: 0,
      sun: {},
      moon: {},
      horizon: {},
      tint: {},
      passage: null,
      strike: null,
      front: goal.rain,
      charge: 0,
      flash: { id: 0, x: 0, y: 0, z: 0, time: -2, strength: 0 },
      wetness: goal.rain,
      leafWater: goal.rain,
      fabric: goal.rain,
      snowCover: goal.snow
    };
    if (cloudscape != null) s.cloudscape = prepareCloudscape(cloudscape, s.flow);
    function wind() {
      s.wind = clamp(s.speed / 7.5, 0, 2);
      s.windX = 0.45 * s.speed * Math.sin(bearing);
      s.windZ = -0.45 * s.speed * Math.cos(bearing);
    }
    let active = null, start = 0, lastEvent = -1, pending = false;
    const cell = {}, background = {}, eye = { x: 0, z: 0 };
    function copyBase(to, from) {
      to.clouds = from.clouds;
      to.speed = from.speed;
      to.front = from.front;
      to.fog = from.fog;
      to.snow = from.snow;
      to.storm = from.storm;
    }
    function setStormFront(front) {
      if (front !== null && (typeof front?.sample !== "function" || !Number.isFinite(front.duration) || front.duration <= 0 || !Array.isArray(front.events))) throw new TypeError("Expected a storm front or null");
      if (!front && !active) return s;
      if (active) copyBase(s, background);
      active = front;
      start = s.time;
      lastEvent = -1;
      pending = false;
      s.passage = s.strike = null;
      s.charge = 0;
      s.flash.strength = 0;
      flash.reset();
      if (front) {
        copyBase(background, s);
        cell.travel = cell.coveredTime = 0;
      }
      return update(0, eye);
    }
    function passage(dt, observer, travel) {
      copyBase(background, s);
      const distance = cell.travel, covered = cell.coveredTime;
      const p = s.passage = active.sample(s.time + dt - start, observer?.x, observer?.z, cell);
      const w = p.weight;
      const extra = p.travel - distance;
      const replace = dt > 0 ? travel * clamp((p.coveredTime - covered) / dt) : 0;
      s.airTravel += (extra - replace) * 0.306;
      s.flow.x -= 1.531 * (extra * p.axisX - replace * Math.sin(bearing));
      s.flow.z -= 1.531 * (extra * p.axisZ + replace * Math.cos(bearing));
      s.flow.y = -0.038 * s.airTravel;
      s.speed = blend(s.speed, p.speed, w);
      s.wind = clamp(s.speed / 7.5, 0, 2);
      s.windX = blend(s.windX, p.windX, w);
      s.windZ = blend(s.windZ, p.windZ, w);
      s.front = blend(s.front, p.band, w);
      s.rain = blend(s.rain, p.rain, w);
      s.storm = blend(s.storm, p.storm, w);
      s.snow *= 1 - w;
      s.clouds = blend(s.clouds, p.clouds, w);
      s.fog = blend(s.fog, p.fog, w);
      if (!flashes) {
        p.bolt = p.charge = p.leader = p.returnStroke = p.impact = p.afterglow = 0;
        p.source = null;
        s.strike = null;
        return;
      }
      s.charge = p.charge;
      if (p.event > lastEvent) {
        lastEvent = p.event;
        const event = active.events[p.event];
        Object.assign(s.flash, event, { time: start + event.time, id: s.flash.id + 1 });
        pending = true;
      }
      p.id = s.flash.id + (p.age < 0 ? 1 : 0);
      s.strike = p.source ? p : null;
    }
    function step(dt, observer) {
      if (active) copyBase(s, background);
      const t = transition === 0 ? 1 : mix(dt, transition);
      const fall = transition === 0 ? 1 : mix(dt, transition * 1.35);
      const travel = dt * goal.speed + transition * (s.speed - goal.speed) * t;
      s.speed = blend(s.speed, goal.speed, t);
      s.airTravel += travel * 0.306;
      s.flow.x -= Math.sin(bearing) * travel * 1.531;
      s.flow.y = -0.038 * s.airTravel;
      s.flow.z += Math.cos(bearing) * travel * 1.531;
      wind();
      s.front = blend(s.front, goal.rain, fall);
      s.snow = blend(s.snow, goal.snow, fall);
      s.storm = blend(s.storm, goal.storm, fall);
      s.clouds = blend(s.clouds, goal.clouds, t);
      s.fog = blend(s.fog, goal.fog, t);
      s.rain = s.front * rainFactor(observer);
      if (active) passage(dt, observer, travel);
      const sun = 1.28 - 0.82 * s.clouds;
      s.wetness = amount(dt, s.wetness, s.rain, 4.4, 39 / sun);
      s.fabric = amount(dt, s.fabric, s.rain, 3.3, 25 / sun);
      s.leafWater = amount(dt, s.leafWater, s.rain, 1.45, 12 / sun);
      s.snowCover = amount(dt, s.snowCover, s.snow, 42, 110 / (sun + s.rain * 2.7));
      s.time += dt;
      const h = s.hour + dt * timeScale / 3600;
      s.day = 1 + wrap(s.day - 1 + Math.floor(h / 24), 365);
      s.hour = wrap(h, 24);
      if (!active && flashes) flash(s, observer);
    }
    function advance(dt, observer) {
      const end = s.time + dt;
      while (active && s.time < end) {
        const stop = start + active.duration;
        const next = Math.min(stop, end, s.time + 0.1);
        step(next - s.time, observer);
        s.time = next;
        if (next >= stop - 1e-9) {
          active = null;
          s.passage = s.strike = null;
          s.charge = 0;
          s.flash.strength = 0;
          if (s.cloudscape?.shower) s.rain = s.front * rainFactor(observer);
        }
      }
      if (dt === 0 || s.time < end) step(end - s.time, observer);
    }
    function rainFactor(observer) {
      if (s.cloudscape?.shower && !active) return showerRate(s, observer?.x ?? 0, observer?.z ?? 0);
      return map2 && s.front > 0 ? columnRate(rainSource(map2, observer?.x ?? 0, observer?.z ?? 0, s.flow, s.windX, s.windZ)) : 1;
    }
    function set(value, { immediate = false } = {}) {
      const patch = conditions(value);
      if (active) setStormFront(null);
      return apply(value, patch, immediate);
    }
    function apply(value, patch, immediate) {
      Object.assign(goal, patch);
      name = typeof value === "string" ? value : "custom";
      if (immediate) {
        Object.assign(s, patch);
        if ("rain" in patch) s.front = patch.rain;
        wind();
        if (s.cloudscape?.shower) s.rain = s.front * rainFactor(eye);
        if (flashes && s.storm < 0.15) flash(s);
        illuminate(s, latitude, north);
      }
      return s;
    }
    function update(dt, observer) {
      if (!Number.isFinite(dt) || dt < 0 || dt > 86400) throw new RangeError("dt must be 0 to 86400 seconds");
      if (observer && (!Number.isFinite(observer.x) || !Number.isFinite(observer.z))) throw new TypeError("Expected observer.x and observer.z");
      eye.x = observer?.x ?? 0;
      eye.z = observer?.z ?? 0;
      const end = s.time + dt;
      while (forecastEvery > 0 && (epoch + 1) * forecastEvery <= end) {
        advance((epoch + 1) * forecastEvery - s.time, observer);
        const next = nextWeather({ season, hour: s.hour, day: s.day, weather: name }, ++epoch + (seed | 0));
        apply(next, conditions(next), false);
      }
      advance(end - s.time, observer);
      illuminate(s, latitude, north);
      if (pending) {
        pending = false;
        if (active && onLightning && s.time - s.flash.time < 1.6) onLightning({ ...s.flash });
      }
      return s;
    }
    function setHour(h) {
      if (!Number.isFinite(h)) throw new TypeError("Expected a finite hour");
      s.hour = wrap(h, 24);
      illuminate(s, latitude, north);
      return s;
    }
    function setDirection(degrees) {
      if (!Number.isFinite(degrees)) throw new TypeError("Expected a finite bearing");
      bearing = wrap(degrees, 360) * Math.PI / 180;
      if (active || s.cloudscape?.shower) update(0, eye);
      else wind();
    }
    if (stormFront !== null) setStormFront(stormFront);
    else update(0);
    if (s.cloudscape?.shower) s.wetness = s.leafWater = s.fabric = s.rain;
    return {
      state: s,
      set,
      setHour,
      setDirection,
      setStormFront,
      update,
      get stormFront() {
        return active;
      },
      get preset() {
        return name;
      }
    };
  }
  return __toCommonJS(entry_exports);
})();
