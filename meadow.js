// Meadow — standalone WebGL 2 field renderer. Coordinates use +Z into the scene.
window.meadow = function meadow(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw new Error('This field needs WebGL 2.');
  const common = `#version 300 es
  precision highp float;
  precision highp int;
  uniform float aspect, seed, t, wind, size, water;
  uniform int mode;
  uniform vec2 mouse;
  vec2 project(vec3 p){
    return vec2(p.x,p.y-1.04)*1.08/p.z+vec2(0.,.63);
  }
  const vec2 pondC=vec2(.15,4.4), pondR=vec2(2.3,1.5);
  float baseTerrain(vec2 p){
    float x=p.x,z=p.y;
    return .10*sin(x*1.15+z*.5+seed)+.14*sin(.47*x-.59*z)
      +z*(.049*sin(.28*x+.106*z+seed)+.032*cos(.19*x-.24*z+seed));
  }
  float pondMask(vec2 p){
    vec2 q=(p-pondC)/pondR;
    return 1.-smoothstep(.35,1.,length(q));
  }
  float terrain(vec2 p){ return baseTerrain(p)-.62*water*pondMask(p); }
  float pondLevel(){ return baseTerrain(pondC)-.06*water; }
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
        float submerged=smoothstep(.0,.045,pondLevel()-terrain(p))*step(.0001,water);
        h*=1.-submerged;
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
      if(ground && water>.0001){
        float d=terrain(p)-pondLevel();
        float wet=(1.-smoothstep(.0,.085,d))*step(.0,d);
        color*=1.-.26*wet;
        color=mix(color,color*vec3(.74,.84,.9),wet*.6);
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
  const pond = program(`
    out vec2 vp;
    void main(){
      float id=float(gl_VertexID);
      float tri=floor(id/3.), corner=mod(id,3.);
      float cell=floor(tri/2.), odd=mod(tri,2.);
      vec2 g=vec2(mod(cell,95.),floor(cell/95.));
      if(odd<.5) g+=corner<.5?vec2(0.):corner<1.5?vec2(1.,0.):vec2(0.,1.);
      else g+=corner<.5?vec2(1.,0.):corner<1.5?vec2(1.,1.):vec2(0.,1.);
      vec2 p=pondC+(g/vec2(95.,79.)-.5)*pondR*2.12;
      vp=p;
      vec3 wp=vec3(p.x,terrain(p)+.015,p.y);
      vec2 screen=project(wp);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*wp.z,wp.z-1.,wp.z);
    }`, `
    in vec2 vp;
    out vec4 frag;
    float causticPattern(vec2 p,float t){
      vec2 a=p*.85+vec2(t*.22,-t*.17);
      vec2 b=p*1.15+vec2(-t*.19,t*.25);
      float n1=abs(noise(a)-.5)*2.;
      float n2=abs(noise(b)-.5)*2.;
      return pow(clamp(1.-min(n1,n2),0.,1.),4.);
    }
    vec2 waveSlope(vec2 p,float t){
      vec2 wd=normalize(vec2(.86,.51)),wp=vec2(-wd.y,wd.x);
      float amp=.22+wind*.55;
      vec2 s=vec2(0.);
      vec2 d=wd;
      float k=6.2831853/1.9;
      s+=d*(cos(dot(d,p)*k-t*sqrt(9.81*k)*.9)*k*.022*amp);
      d=normalize(wd*.85+wp*.52);
      k=6.2831853/1.15;
      s+=d*(cos(dot(d,p)*k-t*sqrt(9.81*k)*1.1+1.7)*k*.014*amp);
      d=normalize(wd*.72-wp*.69);
      k=6.2831853/.72;
      s+=d*(cos(dot(d,p)*k-t*sqrt(9.81*k)*1.3+4.1)*k*.0075*amp);
      d=normalize(-wd*.35+wp*.93);
      k=6.2831853/.43;
      s+=d*(cos(dot(d,p)*k-t*sqrt(9.81*k)*1.5+2.4)*k*.0032*amp);
      vec2 q=p*5.+vec2(t*.35,-t*.22);
      float n0=noise(q),nx=noise(q+vec2(.04,0.)),nz=noise(q+vec2(0.,.04));
      s+=vec2(nx-n0,nz-n0)*.15*amp;
      return s;
    }
    void main(){
      if(water<=.001) discard;
      float lvl=pondLevel();
      float depth=lvl-terrain(vp);
      float mask=pondMask(vp);
      if(depth<=0.||mask<=.001) discard;
      float df=clamp(depth/.34,0.,1.);
      vec2 slope=waveSlope(vp,t);
      vec2 sc=project(vec3(vp.x,terrain(vp)+.015,vp.y));
      vec2 md=sc-mouse;
      float rd=length(md),hover=step(abs(mouse.x),8.);
      slope+=(md/max(rd,.0001))*cos(rd*78.-t*9.)*exp(-rd*13.)*hover*.3;
      vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
      float e=.05;
      vec2 tg=vec2(
        (terrain(vp+vec2(e,0.))-terrain(vp-vec2(e,0.)))/(2.*e),
        (terrain(vp+vec2(0.,e))-terrain(vp-vec2(0.,e)))/(2.*e));
      N=normalize(N+vec3(-tg.x,0.,-tg.y)*.55);
      vec3 V=normalize(vec3(0.,1.04,0.)-vec3(vp.x,lvl,vp.y));
      vec3 R=reflect(-V,N);
      vec3 L=normalize(vec3(.18,.24,.95));
      float nv=max(dot(N,V),0.);
      float fres=.04+.96*pow(1.-nv,4.);
      vec3 zen=mode==2?vec3(.30,.32,.60):vec3(.20,.50,.66);
      vec3 sky=mix(air(),zen,smoothstep(.45,1.,clamp(R.y,0.,1.)));
      float sd=max(dot(R,L),0.);
      sky+=vec3(1.,.74,.41)*(pow(sd,8.)*.35+pow(sd,180.)*1.2);
      vec3 shallow=vec3(.18,.50,.44),deep=vec3(.025,.10,.14);
      if(mode==1){shallow=vec3(.24,.46,.36);deep=vec3(.04,.10,.10);}
      if(mode==2){shallow=vec3(.40,.36,.62);deep=vec3(.07,.06,.19);}
      vec3 body=mix(shallow,deep,df);
      vec3 refr=refract(-V,N,.7501875);
      if(length(refr)<.001) refr=vec3(0.,-1.,0.);
      vec2 fp=vp+refr.xz*(depth/max(.18,abs(refr.y)));
      float caus=causticPattern(fp*1.35,t);
      body+=vec3(1.,.86,.62)*caus*(.16+.22*wind)*(1.-df*.5);
      float fn=noise(vp*3.2+vec2(t*.18,-t*.12))*.62+noise(vp*7.3+vec2(-t*.24,t*.08))*.38;
      float shore=1.-smoothstep(0.,.075,depth);
      float foam=shore*smoothstep(.40,.78,fn)+smoothstep(.04,.008,depth)*smoothstep(.48,.9,fn);
      foam=clamp(foam,0.,1.);
      vec3 H=normalize(V+L);
      float nh=max(dot(N,H),0.);
      float rough=mix(.14,.32,clamp(wind*.45,0.,.7));
      float a2=rough*rough;
      float den=nh*nh*(a2*a2-1.)+1.;
      float spec=(a2/(3.14159265*den*den))*max(dot(N,L),0.)*.5*(.4+wind);
      vec3 color=mix(body,sky,clamp(.30+fres*.7,0.,.94));
      color+=vec3(1.,.82,.55)*spec;
      color=mix(color,vec3(.94,.97,.99),foam*.55);
      color+=(hash(gl_FragCoord.xy)-.5)*.014;
      float alpha=clamp(smoothstep(0.,.04,depth)*(.76+df*.18+fres*.16),0.,.97);
      alpha*=smoothstep(0.,.06,mask);
      frag=vec4(color,alpha);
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
    for(const key of ['aspect','seed','mode','wind','size','t','mouse','ground','water']) loc[key]=gl.getUniformLocation(p,key);
    return {p,loc};
  }
  return function draw(o,seconds){
    const aspect=canvas.width/canvas.height;
    const seeded=((Math.imul(o.seed,2654435761)>>>0)/4294967296)*200;
    const water=Number.isFinite(o.water)?Math.max(0,Math.min(1,o.water)):0;
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    for(const {p,loc} of [sky,field]){
      gl.useProgram(p);
      gl.uniform1f(loc.aspect,aspect);
      gl.uniform1f(loc.seed,seeded);
      gl.uniform1f(loc.water,water);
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
    if(water>.001){
      const {p,loc}=pond;
      gl.useProgram(p);
      gl.uniform1f(loc.aspect,aspect);
      gl.uniform1f(loc.seed,seeded);
      gl.uniform1f(loc.water,water);
      gl.uniform1i(loc.mode,o.mode==='wheat'?1:o.mode==='lavender'?2:0);
      gl.uniform1f(loc.t,seconds);
      gl.uniform1f(loc.wind,o.wind);
      gl.uniform2f(loc.mouse,(o.x-.5)*aspect,1-o.y);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES,0,95*79*6);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
    }
  };
};
