// Fieldwork renderer — standalone WebGL 2 field renderer. Coordinates use +Z into the scene.
// The flora and lighting tables mirror fieldwork-core.js so exported scenes stay self-contained.
window.meadow = function meadow(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw new Error('This field needs WebGL 2.');

  const FLORA = {
    grass: {
      root: [0.042, 0.105, 0.063], tipA: [0.25, 0.46, 0.19], tipB: [0.85, 0.93, 0.32],
      tipMode: 1, flowerA: [0.39, 0.20, 0.66], flowerB: [0.88, 0.64, 1.0], flowerOn: 0,
      flowerScale: 0, head: 0, headStart: 0.7, headEnd: 1.0, flowerStart: 0.48, flowerEnd: 0.75,
      grain: 0, width: 1, height: 1, arch: 1, spread: 1,
      glow: [1.0, 0.88, 0.54], defaultLight: 'morning'
    },
    wheat: {
      root: [0.23, 0.105, 0.031], tipA: [0.72, 0.39, 0.13], tipB: [1.0, 0.89, 0.46],
      tipMode: 1, flowerA: [0.86, 0.62, 0.24], flowerB: [1.0, 0.92, 0.60], flowerOn: 0,
      flowerScale: 1, head: 2.7, headStart: 0.68, headEnd: 0.98, flowerStart: 0.48, flowerEnd: 0.75,
      grain: 0.16, width: 1, height: 1, arch: 1, spread: 1,
      glow: [1.0, 0.88, 0.54], defaultLight: 'golden'
    },
    lavender: {
      root: [0.055, 0.055, 0.13], tipA: [0.32, 0.44, 0.36], tipB: [0.32, 0.44, 0.36],
      tipMode: 0, flowerA: [0.30, 0.14, 0.54], flowerB: [0.76, 0.52, 0.94], flowerOn: 1,
      flowerScale: 1, head: 2.7, headStart: 0.68, headEnd: 0.98, flowerStart: 0.48, flowerEnd: 0.75,
      grain: 0.16, width: 1, height: 1, arch: 1, spread: 1,
      glow: [0.86, 0.74, 0.48], defaultLight: 'dusk'
    },
    reeds: {
      root: [0.075, 0.10, 0.045], tipA: [0.20, 0.30, 0.12], tipB: [0.46, 0.58, 0.26],
      tipMode: 1, flowerA: [0.26, 0.15, 0.07], flowerB: [0.54, 0.36, 0.17], flowerOn: 1,
      flowerScale: 1, head: 5.0, headStart: 0.56, headEnd: 0.9, flowerStart: 0.56, flowerEnd: 0.9,
      grain: 0.12, width: 0.4, height: 2.1, arch: 0.25, spread: 0.15,
      glow: [1.0, 0.90, 0.60], defaultLight: 'dawn'
    },
    fern: {
      root: [0.02, 0.07, 0.04], tipA: [0.10, 0.34, 0.14], tipB: [0.34, 0.62, 0.22],
      tipMode: 1, flowerA: [0.20, 0.50, 0.22], flowerB: [0.55, 0.78, 0.30], flowerOn: 0,
      flowerScale: 0, head: 0, headStart: 0.7, headEnd: 1.0, flowerStart: 0.48, flowerEnd: 0.75,
      grain: 0, width: 10, height: 0.58, arch: 2.4, spread: 2.6,
      glow: [0.60, 1.0, 0.50], defaultLight: 'noon'
    },
    wildflowers: {
      root: [0.04, 0.10, 0.05], tipA: [0.16, 0.42, 0.16], tipB: [0.42, 0.68, 0.26],
      tipMode: 1, flowerA: [0.86, 0.34, 0.72], flowerB: [0.98, 0.92, 0.72], flowerOn: 1,
      flowerScale: 1, head: 3.2, headStart: 0.55, headEnd: 0.9, flowerStart: 0.35, flowerEnd: 0.68,
      grain: 0.10, width: 1.1, height: 0.85, arch: 1.1, spread: 1.2,
      glow: [1.0, 0.90, 0.58], defaultLight: 'morning'
    }
  };

  const LIGHTING = {
    morning: {
      air: [1.0, 0.90, 0.68], zenith: [0.20, 0.50, 0.66], hill: [0.055, 0.21, 0.20],
      sun: [0.21, 0.768], sunColor: [1.0, 0.71, 0.36], sunI: 1.0, ambient: 1.0, fog: 1.0, stars: 0
    },
    noon: {
      air: [0.88, 0.94, 0.97], zenith: [0.12, 0.36, 0.68], hill: [0.10, 0.26, 0.21],
      sun: [0.58, 0.88], sunColor: [1.0, 0.95, 0.80], sunI: 0.9, ambient: 1.0, fog: 0.8, stars: 0
    },
    golden: {
      air: [1.0, 0.80, 0.52], zenith: [0.28, 0.44, 0.64], hill: [0.10, 0.17, 0.13],
      sun: [0.28, 0.70], sunColor: [1.0, 0.56, 0.22], sunI: 1.15, ambient: 1.0, fog: 1.1, stars: 0
    },
    dawn: {
      air: [0.98, 0.82, 0.78], zenith: [0.32, 0.40, 0.66], hill: [0.14, 0.17, 0.28],
      sun: [0.18, 0.70], sunColor: [1.0, 0.62, 0.44], sunI: 0.9, ambient: 0.9, fog: 1.2, stars: 0.15
    },
    dusk: {
      air: [0.98, 0.75, 0.74], zenith: [0.30, 0.32, 0.60], hill: [0.18, 0.14, 0.30],
      sun: [0.16, 0.74], sunColor: [1.0, 0.55, 0.40], sunI: 0.9, ambient: 0.8, fog: 1.1, stars: 0.25
    },
    night: {
      air: [0.16, 0.22, 0.34], zenith: [0.015, 0.025, 0.08], hill: [0.02, 0.04, 0.07],
      sun: [0.68, 0.86], sunColor: [0.72, 0.80, 1.0], sunI: 0.55, ambient: 0.3, fog: 1.3, stars: 1.0
    },
    storm: {
      air: [0.58, 0.63, 0.65], zenith: [0.20, 0.24, 0.28], hill: [0.07, 0.11, 0.10],
      sun: [0.50, 0.82], sunColor: [0.85, 0.90, 0.95], sunI: 0.35, ambient: 0.55, fog: 1.7, stars: 0
    }
  };

  const common = `#version 300 es
  precision highp float;
  precision highp int;
  uniform float aspect, seed, t, wind, size, ambient, fog, stars, sunI, hills, rough;
  uniform vec2 mouse, sunPos;
  uniform vec3 airColor, zenithColor, hillColor, sunColor;
  float hash(vec2 p) {
    vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
    a+=dot(a,a.yzx+33.33);
    return fract((a.x+a.y)*a.z);
  }
  float noise(vec2 p) {
    vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
               mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
  }
  vec3 glow(vec2 p){
    float d=length(p-sunPos);
    return sunColor*sunI*(.17*exp(-4.1*d)+.09*exp(-15.*d));
  }
  `;

  const sky = program(`
    out vec2 uv;
    void main(){
      uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(uv*2.-1.,.999,1.);
    }`, `
    in vec2 uv;
    out vec4 frag;
    void main(){
      vec2 p=vec2((uv.x-.5)*aspect,uv.y);
      float d=length(p-sunPos);
      vec3 c=mix(airColor,zenithColor,smoothstep(.60,1.10,p.y));
      vec2 q=p*vec2(5.,29.)+seed;
      float w=noise(q)*.6+noise(2.5*q)*.28+noise(6.*q)*.12;
      c+=.15*smoothstep(.48,.84,w);
      c+=sunColor*sunI*(.58*exp(-7.*d)+.5*exp(-29.*d));
      c=mix(c,vec3(1.,1.,.96),1.-smoothstep(.027,.029,d));
      float star=step(.9982,hash(floor(uv*vec2(900.,450.))));
      star*=smoothstep(.35,.75,p.y);
      c+=stars*star*vec3(.9,.95,1.)*.8;
      for(int j=0;j<4;j++){
        float i=float(j);
        float x=p.x*(2.+i*.3)+seed+i*7.8;
        float h=.696-i*.030+.067*(noise(vec2(x,i))-.5)
              +.027*noise(vec2(x*3.2,i))+.009*noise(vec2(x*15.,i))
              +(.003+.001*i)*noise(vec2(x*96.,i));
        vec3 hill=mix(airColor,hillColor,.29+.159*i);
        hill+=.13*smoothstep(0.,.075,h-p.y);
        c=mix(c,hill,1.-smoothstep(h-.001,h+.001,p.y));
      }
      frag=vec4(c+glow(p)+(hash(gl_FragCoord.xy)-.5)*.016,1.);
    }`);

  const field = program(`
    uniform bool ground;
    uniform vec3 root, tipA, tipB, flowerA, flowerB, glowColor;
    uniform float tipMode, flowerOn, flowerScale, head, grainAmount;
    uniform float headStart, headEnd, flowerStart, flowerEnd;
    uniform float widthScale, heightScale, arch, spread;
    out vec3 rgb;
    out float v;
    out float flower;
    float terrain(vec2 p){
      float x=p.x,z=p.y;
      return hills*(.10*sin(x*1.15+z*.5+seed)+.14*sin(.47*x-.59*z)
        +z*(.049*sin(.28*x+.106*z+seed)+.032*cos(.19*x-.24*z+seed)))
        +(rough-1.)*.035*sin(x*2.7+z*3.1+seed);
    }
    vec2 project(vec3 p){
      return vec2(p.x,p.y-1.04)*1.08/p.z+vec2(0.,.63);
    }
    void main(){
      float id=float(gl_InstanceID);
      vec2 k=vec2(mod(id,317.),floor(id/317.))+vec2(seed,seed*.163);
      float r=hash(k), s=hash(k+13.5), a=hash(k-9.2), b=hash(k+4.9);
      float u=r;
      if(ground){
        u=float(gl_VertexID/2)/128.;
        s=(id+float(gl_VertexID%2))/128.;
      }
      float z=1.05*exp(3.65*s);
      vec2 p=vec2((u-.5)*(aspect*z/1.08+1.8),z);
      float y=terrain(p);
      vec3 pos=vec3(p.x,y,z);
      float patchiness=noise(p*vec2(.51,.8)+seed);
      float phase=p.x*1.52+p.y*.97-t*(1.65+.63*wind)+patchiness*2.7;
      float gust=sin(phase)+.42*sin(phase*1.85+z*.5+t);
      float light=.22+.63*noise(p*vec2(.21,.34)+seed)+.24*patchiness+.10*gust*wind;
      vec3 tip=mix(tipA,tipB,smoothstep(.25,.91,light));
      if(tipMode<.5) tip=tipA;
      v=0.; flower=0.;
      vec3 color=mix(root,tip,.28);
      if(!ground){
        float side=float(gl_VertexID%2)*2.-1.;
        v=float(gl_VertexID/2)*.25;
        float h=(.22+.23*a+.105*patchiness)*size*heightScale;
        flower=step(.48,b);
        if(flowerScale>0.) h*=.92+flower*.32;
        vec2 delta=project(pos+vec3(0.,h*.5,0.))-mouse;
        float force=1.-smoothstep(.0,.165,length(delta));
        float bend=(b-.48)*.95+wind*(.34+.24*gust+.09*sin(t*5.+a*15.+p.x*4.));
        bend+=force*sign(delta.x)*1.45;
        float width=(.004+.006*b+.00065*z)*(1.-v*v)*widthScale;
        if(head>0.) width*=1.+flower*head*smoothstep(headStart,headStart+.12,v)*(1.-smoothstep(headEnd-.12,headEnd,v));
        pos.x+=side*width+h*(bend*v*v+.10*v*(a-.5));
        pos.y+=h*v*(1.-min(.68,.19*bend*bend*arch)*v*v);
        pos.z+=h*(a-.5)*v*v*.6*spread;
        color=mix(root,tip,pow(v,.8));
        if(flowerOn>.5 && flower>.5){
          color=mix(color,mix(flowerA,flowerB,a),smoothstep(flowerStart,flowerEnd,v));
        }
        color*=.71+.36*b+.14*a+.22*max(0.,gust)*v*wind;
        color+=glowColor*pow(v,4.)*pow(a,8.)*.59;
      }
      vec2 screen=project(pos);
      color*=.54+.74*light;
      color*=ambient;
      color=mix(color,airColor,.64*fog*smoothstep(4.,42.,z));
      rgb=color+glow(screen);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*pos.z,
                       pos.z-1.,pos.z);
    }`, `
    uniform float grainAmount;
    in vec3 rgb;
    in float v,flower;
    out vec4 frag;
    void main(){
      float grain=hash(gl_FragCoord.xy)-.5;
      frag=vec4(rgb+grain*(.023+grainAmount*flower*step(.65,v)),1.);
    }`);

  function program(vertex, fragment) {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, common + source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const loc = {};
    for (const key of [
      'aspect', 'seed', 't', 'wind', 'size', 'ambient', 'fog', 'stars', 'sunI', 'hills', 'rough',
      'mouse', 'sunPos', 'airColor', 'zenithColor', 'hillColor', 'sunColor', 'ground',
      'root', 'tipA', 'tipB', 'flowerA', 'flowerB', 'glowColor', 'tipMode', 'flowerOn',
      'flowerScale', 'head', 'headStart', 'headEnd', 'flowerStart', 'flowerEnd', 'grainAmount',
      'widthScale', 'heightScale', 'arch', 'spread'
    ]) loc[key] = gl.getUniformLocation(p, key);
    return { p, loc };
  }

  function num(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return n < min ? min : n > max ? max : n;
  }

  function draw(o, seconds) {
    const aspect = canvas.width / Math.max(1, canvas.height);
    const flora = FLORA[o.flora] || FLORA[o.mode] || FLORA.grass;
    const light = LIGHTING[o.light] || LIGHTING[flora.defaultLight] || LIGHTING.morning;
    const terrain = o.terrain || {};
    const hills = num(terrain.hills, 1, 0, 2);
    const rough = num(terrain.roughness, 1, 0, 2);
    const wind = num(o.wind, 0.85, 0, 2);
    const density = num(o.density, 0.9, 0.2, 1);
    const size = num(o.height, 1, 0.5, 1.5);
    const sunY = num(o.sun, light.sun[1], 0.3, 0.95);
    const sunX = light.sun[0] * Math.min(1, aspect);
    const time = Number.isFinite(seconds) ? seconds : 0;
    const pointerX = Number.isFinite(o.x) ? o.x : -10;
    const pointerY = Number.isFinite(o.y) ? o.y : 0;
    const seed = ((Math.imul(Number(o.seed) | 0, 2654435761) >>> 0) / 4294967296) * 200;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    for (const { p, loc } of [sky, field]) {
      gl.useProgram(p);
      gl.uniform1f(loc.aspect, aspect);
      gl.uniform1f(loc.seed, seed);
      gl.uniform1f(loc.t, time);
      gl.uniform1f(loc.wind, wind);
      gl.uniform1f(loc.size, size);
      gl.uniform1f(loc.ambient, light.ambient);
      gl.uniform1f(loc.fog, light.fog);
      gl.uniform1f(loc.stars, light.stars);
      gl.uniform1f(loc.sunI, light.sunI);
      gl.uniform1f(loc.hills, hills);
      gl.uniform1f(loc.rough, rough);
      gl.uniform2f(loc.sunPos, sunX, sunY);
      gl.uniform3fv(loc.airColor, light.air);
      gl.uniform3fv(loc.zenithColor, light.zenith);
      gl.uniform3fv(loc.hillColor, light.hill);
      gl.uniform3fv(loc.sunColor, light.sunColor);
      gl.uniform2f(loc.mouse, (pointerX - 0.5) * aspect, 1 - pointerY);

      if (p === sky.p) {
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        gl.enable(gl.DEPTH_TEST);
        gl.uniform3fv(loc.root, flora.root);
        gl.uniform3fv(loc.tipA, flora.tipA);
        gl.uniform3fv(loc.tipB, flora.tipB);
        gl.uniform3fv(loc.flowerA, flora.flowerA);
        gl.uniform3fv(loc.flowerB, flora.flowerB);
        gl.uniform3fv(loc.glowColor, flora.glow);
        gl.uniform1f(loc.tipMode, flora.tipMode);
        gl.uniform1f(loc.flowerOn, flora.flowerOn);
        gl.uniform1f(loc.flowerScale, flora.flowerScale);
        gl.uniform1f(loc.head, flora.head);
        gl.uniform1f(loc.headStart, flora.headStart);
        gl.uniform1f(loc.headEnd, flora.headEnd);
        gl.uniform1f(loc.flowerStart, flora.flowerStart);
        gl.uniform1f(loc.flowerEnd, flora.flowerEnd);
        gl.uniform1f(loc.grainAmount, flora.grain);
        gl.uniform1f(loc.widthScale, flora.width);
        gl.uniform1f(loc.heightScale, flora.height);
        gl.uniform1f(loc.arch, flora.arch);
        gl.uniform1f(loc.spread, flora.spread);

        gl.uniform1i(loc.ground, 1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 258, 128);

        gl.uniform1i(loc.ground, 0);
        const blades = Math.floor(68000 * Math.min(2, aspect + 0.45) * density);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, blades);
      }
    }
  }

  draw.flora = FLORA;
  draw.lighting = LIGHTING;
  if (window.meadow) {
    window.meadow.flora = FLORA;
    window.meadow.lighting = LIGHTING;
  }
  return draw;
};
