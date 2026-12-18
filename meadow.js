// Meadow — standalone WebGL 2 field renderer. Coordinates use +Z into the scene.
window.meadow = function meadow(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw new Error('This field needs WebGL 2.');
  const common = `#version 300 es
  precision highp float;
  precision highp int;
  uniform float aspect, seed, t, wind, size;
  uniform int mode;
  uniform vec2 mouse;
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
  vec2 sun(){ return vec2(.21*min(1.,aspect),.768); }
  vec3 air(){return mode==2?vec3(.98,.75,.74):vec3(1.,.90,.68);}
  vec3 glow(vec2 p){
    float d=length(p-sun());
    return vec3(1.,.71,.36)*(.17*exp(-4.1*d)+.09*exp(-15.*d));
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
      float d=length(p-sun());
      vec3 zenith=mode==2?vec3(.30,.32,.60):vec3(.20,.50,.66);
      vec3 c=mix(air(),zenith,smoothstep(.60,1.10,p.y));
      vec2 q=p*vec2(5.,29.)+seed;
      float w=noise(q)*.6+noise(2.5*q)*.28+noise(6.*q)*.12;
      c+=.15*smoothstep(.48,.84,w);
      c+=vec3(1.,.74,.41)*(.58*exp(-7.*d)+.5*exp(-29.*d));
      c=mix(c,vec3(1.,1.,.96),1.-smoothstep(.027,.029,d));
      for(int j=0;j<4;j++){
        float i=float(j);
        float x=p.x*(2.+i*.3)+seed+i*7.8;
        float h=.696-i*.030+.067*(noise(vec2(x,i))-.5)
              +.027*noise(vec2(x*3.2,i))+.009*noise(vec2(x*15.,i))
              +(.003+.001*i)*noise(vec2(x*96.,i));
        vec3 hill=mix(air(),mode==2?vec3(.18,.14,.30):vec3(.055,.21,.20),.29+.159*i);
        hill+=.13*smoothstep(0.,.075,h-p.y);
        c=mix(c,hill,1.-smoothstep(h-.001,h+.001,p.y));
      }
      frag=vec4(c+glow(p)+(hash(gl_FragCoord.xy)-.5)*.016,1.);
    }`);
  const field = program(`
    uniform bool ground;
    out vec3 rgb;
    out float v;
    out float flower;
    float terrain(vec2 p){
      float x=p.x,z=p.y;
      return .10*sin(x*1.15+z*.5+seed)+.14*sin(.47*x-.59*z)
        +z*(.049*sin(.28*x+.106*z+seed)+.032*cos(.19*x-.24*z+seed));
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
      vec3 root=vec3(.042,.105,.063);
      vec3 tip=mix(vec3(.25,.46,.19),vec3(.85,.93,.32),smoothstep(.25,.91,light));
      if(mode==1){root=vec3(.23,.105,.031);tip=mix(vec3(.72,.39,.13),vec3(1.,.89,.46),light);}
      if(mode==2){root=vec3(.065,.065,.14);tip=vec3(.38,.52,.39);}
      v=0.; flower=0.;
      vec3 color=mix(root,tip,.28);
      if(!ground){
        float side=float(gl_VertexID%2)*2.-1.;
        v=float(gl_VertexID/2)*.25;
        float h=(.22+.23*a+.105*patchiness)*size;
        flower=step(.48,b);
        if(mode!=0) h*=.92+flower*.32;
        vec2 delta=project(pos+vec3(0.,h*.5,0.))-mouse;
        float force=1.-smoothstep(.0,.165,length(delta));
        float bend=(b-.48)*.95+wind*(.34+.24*gust+.09*sin(t*5.+a*15.+p.x*4.));
        bend+=force*sign(delta.x)*1.45;
        float width=(.004+.006*b+.00065*z)*(1.-v*v);
        if(mode!=0) width*=1.+flower*step(.7,v)*2.7;
        pos.x+=side*width+h*(bend*v*v+.10*v*(a-.5));
        pos.y+=h*v*(1.-min(.68,.19*bend*bend)*v*v);
        pos.z+=h*(a-.5)*v*v*.6;
        color=mix(root,tip,pow(v,.8));
        if(mode==2 && flower>.5){
          color=mix(color,mix(vec3(.39,.20,.66),vec3(.88,.64,1.),a),smoothstep(.48,.75,v));
        }
        color*=.71+.36*b+.14*a+.22*max(0.,gust)*v*wind;
        color+=vec3(1.,.88,.54)*pow(v,4.)*pow(a,8.)*.59;
      }
      vec2 screen=project(pos);
      color*=.54+.74*light;
      color=mix(color,air(),.64*smoothstep(4.,42.,z));
      rgb=color+glow(screen);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*pos.z,
                       pos.z-1.,pos.z);
    }`, `
    in vec3 rgb;
    in float v,flower;
    out vec4 frag;
    void main(){
      float grain=hash(gl_FragCoord.xy)-.5;
      frag=vec4(rgb+grain*(.023+(mode==0?0.:.16*flower*step(.65,v))),1.);
    }`);
  function program(vertex, fragment) {
    const p=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,common+source);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if(!gl.getProgramParameter(p,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
    const loc={};
    for(const key of ['aspect','seed','mode','wind','size','t','mouse','ground']) loc[key]=gl.getUniformLocation(p,key);
    return {p,loc};
  }
  return function draw(o,seconds){
    const aspect=canvas.width/canvas.height;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for(const {p,loc} of [sky,field]){
      gl.useProgram(p);
      gl.uniform1f(loc.aspect,aspect);
      gl.uniform1f(loc.seed,((Math.imul(o.seed,2654435761)>>>0)/4294967296)*200);
      gl.uniform1i(loc.mode,o.mode==='wheat'?1:o.mode==='lavender'?2:0);
      if(p===sky.p){
        gl.disable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLES,0,3);
      } else {
        gl.enable(gl.DEPTH_TEST);
        gl.uniform1f(loc.t,seconds);
        gl.uniform1f(loc.wind,o.wind);
        gl.uniform1f(loc.size,o.height);
        gl.uniform2f(loc.mouse,(o.x-.5)*aspect,1-o.y);
        gl.uniform1i(loc.ground,1);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,258,128);
        gl.uniform1i(loc.ground,0);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,10,Math.floor(68000*Math.min(2,aspect+.45)*o.density));
      }
    }
  };
};
