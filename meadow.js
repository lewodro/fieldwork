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
  uniform float aspect, seed, t, wind, size, ambient, fog, stars, sunI, hills, rough, water, fall;
  uniform highp sampler2D wake;
  uniform vec2 mouse, sunPos, res;
  uniform vec3 airColor, zenithColor, hillColor, sunColor;
  const vec2 pondC=vec2(.15,4.05), pondR=vec2(2.5,1.75);
  float pondMask(vec2 p){
    vec2 q=(p-pondC)/pondR;
    return 1.-smoothstep(.45,1.,length(q));
  }
  float cliffLine(float x){ return pondC.y+1.15+.28*sin((x-pondC.x)*1.3+.5)+.10*sin((x-pondC.x)*3.1+1.2); }
  float cliffT(vec2 p){ return p.y-cliffLine(p.x); }
  float plateauX(vec2 p){ return 1.-smoothstep(2.4,4.4,abs(p.x-pondC.x)); }
  float plateau(vec2 p){ return smoothstep(-.32,.34,cliffT(p))*plateauX(p); }
  float streamX(float z){ return pondC.x+.22*sin((z-cliffLine(pondC.x))*1.6); }
  float streamMask(vec2 p){
    float d=p.y-(cliffLine(pondC.x)+.30);
    float band=smoothstep(0.,.25,d)*(1.-smoothstep(3.,3.6,d));
    return band*(1.-smoothstep(.16,.34,abs(p.x-streamX(p.y))));
  }
  float impactZ(){ return cliffLine(pondC.x)-.42; }
  float baseTerrain(vec2 p){
    float x=p.x,z=p.y;
    return hills*(.10*sin(x*1.15+z*.5+seed)+.14*sin(.47*x-.59*z)
      +z*(.049*sin(.28*x+.106*z+seed)+.032*cos(.19*x-.24*z+seed)))
      +(rough-1.)*.035*sin(x*2.7+z*3.1+seed);
  }
  float terrain(vec2 p){ return baseTerrain(p)-1.35*water*pondMask(p)+1.3*fall*plateau(p); }
  float pondLevel(){ return baseTerrain(pondC)-.10*water; }
  vec2 project(vec3 p){
    return vec2(p.x,p.y-1.04)*1.08/p.z+vec2(0.,.63);
  }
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
  vec3 sunDir(){ return normalize(vec3(.1944*min(1.,aspect),.1278,1.)); }
  vec3 skyColor(vec2 p,float withHills){
    float d=length(p-sunPos);
    vec3 c=mix(airColor,zenithColor,smoothstep(.60,1.10,p.y));
    vec2 q=p*vec2(5.,29.)+seed;
    float w=noise(q)*.6+noise(2.5*q)*.28+noise(6.*q)*.12;
    c+=.15*smoothstep(.48,.84,w);
    c+=sunColor*sunI*(.58*exp(-7.*d)+.5*exp(-29.*d));
    c=mix(c,vec3(1.,1.,.96),1.-smoothstep(.027,.029,d));
    if(withHills>.5){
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
    }
    return c;
  }
  float causticPattern(vec2 p,float tt){
    vec2 a=p*.85+vec2(tt*.22,-tt*.17);
    vec2 b=p*1.15+vec2(-tt*.19,tt*.25);
    float n1=abs(noise(a)-.5)*2.;
    float n2=abs(noise(b)-.5)*2.;
    return pow(clamp(1.-min(n1,n2),0.,1.),4.);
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
      float star=step(.9982,hash(floor(uv*vec2(900.,450.))));
      star*=smoothstep(.35,.75,p.y);
      vec3 c=skyColor(p,1.);
      c+=stars*star*vec3(.9,.95,1.)*.8;
      frag=vec4(c+glow(p)+(hash(gl_FragCoord.xy)-.5)*.016,1.);
    }`);

  const field = program(`
    uniform bool ground;
    uniform float mirror;
    uniform vec3 root, tipA, tipB, flowerA, flowerB, glowColor;
    uniform float tipMode, flowerOn, flowerScale, head, grainAmount;
    uniform float headStart, headEnd, flowerStart, flowerEnd;
    uniform float widthScale, heightScale, arch, spread;
    uniform float uBiomeIri, uBiomeMetal, uBiomeGlow, uBiomeSss;
    uniform vec3 uBiomeIriA, uBiomeIriB, uBiomeIriC, uBiomeWarm;
    out vec3 rgb;
    out float v;
    out float flower;
    out float wyv;
    out vec3 wpos;
    void main(){
      float id=float(gl_InstanceID);
      vec2 k=vec2(mod(id,317.),floor(id/317.))+vec2(seed,seed*.163);
      float r=hash(k), s=hash(k+13.5), a=hash(k-9.2), b=hash(k+4.9);
      float u=r;
      if(ground){
        float gd=(water>.001||fall>.001)?384.:128.;
        u=float(gl_VertexID/2)/gd;
        s=(id+float(gl_VertexID%2))/gd;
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
      float ct=cliffT(p), px=plateauX(p);
      float cliffBand=px*smoothstep(-.42,-.16,ct)*(1.-smoothstep(.16,.40,ct))*step(.02,fall);
      if(!ground){
        float side=float(gl_VertexID%2)*2.-1.;
        v=float(gl_VertexID/2)*.25;
        float h=(.22+.23*a+.105*patchiness)*size*heightScale;
        flower=step(.48,b);
        if(flowerScale>0.) h*=.92+flower*.32;
        float submerged=smoothstep(.0,.045,pondLevel()-terrain(p))*pondMask(p)*step(.0001,water);
        h*=1.-submerged;
        h*=1.-cliffBand;
        h*=1.-streamMask(p)*smoothstep(.02,.25,fall);
        vec2 delta=project(pos+vec3(0.,h*.5,0.))-mouse;
        float force=1.-smoothstep(.0,.165,length(delta));
        float bend=(b-.48)*.95+wind*(.34+.24*gust+.09*sin(t*5.+a*15.+p.x*4.));
        vec2 q=project(pos+vec3(0.,h*.42,0.))/vec2(aspect,1.)+vec2(.5,0.);
        float flex=(textureLod(wake,q,0.).r*255.-128.)/105.;
        bend+=force*sign(delta.x)*1.45+flex;
        pos.y-=h*abs(flex)*.24*v*v;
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
        if(uBiomeIri>.001){
          float ib=.5+.5*sin(p.x*1.7+p.y*1.1+v*4.2+a*6.283);
          vec3 iri=mix(uBiomeIriA,uBiomeIriB,smoothstep(0.,.55,ib));
          iri=mix(iri,uBiomeIriC,smoothstep(.55,1.,ib));
          float rim=pow(v,1.6)*(.35+.65*abs(a-.5)*2.);
          color=mix(color,iri,rim*.86);
          float forceI=1.-smoothstep(.0,.17,length(delta));
          color+=iri*forceI*(.35+.65*v)*1.4;
        }
        if(uBiomeMetal>.001){
          float spec=pow(v,3.5)*(.35+.65*abs(b-.5)*2.);
          color=mix(color,uBiomeWarm,.28*(1.-v)+.18*v);
          color+=vec3(1.,.82,.52)*spec*uBiomeMetal*1.25;
        }
        if(uBiomeSss>.001||uBiomeGlow>.001){
          float rimG=pow(1.-v,2.)*.35+pow(v,2.5)*.45;
          color+=vec3(.42,.62,1.)*(uBiomeSss*.35*rimG+uBiomeGlow*(.55+.45*v));
        }
      }
      wyv=pos.y;
      wpos=vec3(pos.x,pos.y,pos.z);
      color*=.54+.74*light;
      color*=ambient;
      color=mix(color,airColor,.64*fog*smoothstep(4.,42.,z));
      if(mirror>.5){
        float lvl=pondLevel();
        pos.y=2.*lvl-pos.y;
        vec2 ms=project(pos);
        rgb=color;
        gl_Position=vec4((ms*vec2(1./aspect,1.)-vec2(0.,.5))*2.*pos.z,pos.z-1.,pos.z);
      } else {
        vec2 screen=project(pos);
        rgb=color+glow(screen);
        gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*pos.z,pos.z-1.,pos.z);
      }
    }`, `
    uniform bool ground;
    uniform float mirror, grainAmount;
    in vec3 rgb;
    in float v,flower,wyv;
    in vec3 wpos;
    out vec4 frag;
    void main(){
      if(mirror>.5 && wyv<pondLevel()) discard;
      vec3 color=rgb;
      if(ground){
        vec2 p=wpos.xz;
        float y=wpos.y;
        if(fall>.001){
          float ct=cliffT(p), px=plateauX(p);
          float rockMask=px*(1.-smoothstep(.10,.56,abs(ct)))*smoothstep(.005,.12,fall);
          if(rockMask>.001){
            vec2 rp=vec2(p.x,y*1.15);
            float rn=noise(rp*vec2(5.,6.2)+seed*.37)*.45+noise(rp*vec2(12.,14.))*.3+noise(rp*vec2(27.,31.))*.25;
            float crack=abs(noise(vec2(p.x*4.6+p.y*.7,y*.8)+4.)-.5);
            float strata=noise(vec2(y*12.+sin(p.x*2.4)*.7,p.x*.4));
            vec3 rock=mix(vec3(.25,.235,.22),vec3(.74,.70,.62),rn*.78+.22*strata);
            rock*=1.-.32*smoothstep(.0,.06,crack);
            rock=mix(rock,rock*vec3(.62,.60,.57),smoothstep(.52,.78,strata)*.55);
            rock=mix(rock,vec3(.17,.25,.11),smoothstep(.74,.93,noise(rp*vec2(1.6,2.2)+7.))*.30);
            rock*=.70+.42*smoothstep(.1,.9,rn);
            rock*=mix(.55,1.,smoothstep(-.5,.5,-ct));
            color=mix(color,rock,rockMask);
          }
        }
        if(water>.0001 && pondMask(p)>.001){
          float pm=pondMask(p);
          float d=terrain(p)-pondLevel();
          float wet=pm*(1.-smoothstep(.0,.085,d))*step(.0,d);
          color*=1.-.24*wet;
          color=mix(color,color*vec3(.72,.82,.88),wet*.6);
          float ud=pondLevel()-terrain(p);
          if(ud>0.){
            float cs=causticPattern(p*2.1+vec2(0.,seed),t);
            color*=mix(vec3(1.),vec3(.50,.68,.62),pm*clamp(ud*1.5,0.,1.));
            color+=vec3(.9,.95,.75)*cs*(.32+.25*wind)*smoothstep(0.,.12,ud)*pm;
          }
        }
      }
      float grain=hash(gl_FragCoord.xy)-.5;
      frag=vec4(color+grain*(.023+grainAmount*flower*step(.65,v)),1.);
    }`);

  const stream = program(`
    out vec2 sp;
    void main(){
      float id=float(gl_VertexID);
      float tri=floor(id/3.), corner=mod(id,3.);
      float cell=floor(tri/2.), odd=mod(tri,2.);
      vec2 g=vec2(mod(cell,12.),floor(cell/12.));
      if(odd<.5) g+=corner<.5?vec2(0.):corner<1.5?vec2(1.,0.):vec2(0.,1.);
      else g+=corner<.5?vec2(1.,0.):corner<1.5?vec2(1.,1.):vec2(0.,1.);
      float u=g.x/12., v=g.y/20.;
      float zc=cliffLine(pondC.x)+.32+v*3.3;
      float x=streamX(zc)+(u-.5)*.60;
      vec2 p=vec2(x,zc);
      sp=vec2(u,v);
      vec3 wp=vec3(x,terrain(p)+.03,zc);
      vec2 screen=project(wp);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*wp.z,wp.z-1.,wp.z);
    }`, `
    in vec2 sp;
    out vec4 frag;
    uniform vec3 streamDeep;
    void main(){
      float u=sp.x, v=sp.y;
      float spd=1.8+.7*wind;
      float n=noise(vec2(u*8.+sin(v*4.+t)*.25,v*7.+t*spd))*.6
             +noise(vec2(u*19.-3.,v*15.+t*spd*1.5))*.4;
      float streak=smoothstep(.40,.78,n);
      float edge=1.-smoothstep(.32,.5,abs(u-.5));
      float ends=1.-smoothstep(.94,1.,v);
      vec3 col=mix(streamDeep,vec3(.86,.94,.96),streak*.5);
      col=mix(col,skyColor(vec2((u-.5)*1.2,.70+v*.25),0.)*.9,.22);
      col+=vec3(1.,.9,.7)*streak*.12;
      frag=vec4(col,edge*ends*(.72+.2*streak));
    }`);

  const falls = program(`
    out vec2 fp;
    void main(){
      float id=float(gl_VertexID);
      float tri=floor(id/3.), corner=mod(id,3.);
      float cell=floor(tri/2.), odd=mod(tri,2.);
      vec2 g=vec2(mod(cell,23.),floor(cell/23.));
      if(odd<.5) g+=corner<.5?vec2(0.):corner<1.5?vec2(1.,0.):vec2(0.,1.);
      else g+=corner<.5?vec2(1.,0.):corner<1.5?vec2(1.,1.):vec2(0.,1.);
      float u=g.x/23., v=g.y/32.;
      float cx=pondC.x;
      float zTop=cliffLine(cx)+.34, zBase=impactZ();
      float topY=terrain(vec2(cx,zTop))+.03;
      float lvl=pondLevel();
      float drop=topY-(lvl-.03);
      float tt=sqrt(v);
      float z=mix(zTop,zBase,tt)+.025*sin(u*6.283+tt*5.);
      float width=mix(.68,1.38,pow(v,.8));
      float x=cx+(u-.5)*width+.035*sin(v*9.+u*3.);
      float y=topY-drop*pow(v,1.25)+.012*sin(u*9.+t*7.);
      fp=vec2(u,v);
      vec3 wp=vec3(x,y,z);
      vec2 screen=project(wp);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*wp.z,wp.z-1.,wp.z);
    }`, `
    in vec2 fp;
    out vec4 frag;
    uniform vec3 fallTint;
    void main(){
      float u=fp.x, v=fp.y;
      float speed=3.0+.9*wind;
      float n1=noise(vec2(u*13.+sin(v*6.+t)*.35,v*3.0-t*speed));
      float n2=noise(vec2(u*29.-1.7,v*7.5-t*speed*1.7));
      float n3=noise(vec2(u*8.+sin(v*12.+t*2.)*.5,v*11.-t*speed*1.25+3.));
      float streak=n1*.5+n2*.3+n3*.2;
      float strands=smoothstep(.40,.70,streak);
      float white=smoothstep(.28,.92,v);
      float lip=1.-smoothstep(0.,.09,v);
      vec3 tint=mix(fallTint,airColor,.22);
      vec3 col=mix(tint,vec3(.93,.97,1.),clamp(strands*(.30+.55*white)+white*.42+lip*.35,0.,1.));
      col+=vec3(1.,.86,.6)*pow(strands,3.)*.25;
      float edge=1.-smoothstep(.30,.5,abs(u-.5));
      float a=edge*(.62+.32*white+strands*.18+lip*.12);
      a*=smoothstep(0.,.025,v)*(1.-smoothstep(.93,1.,v)*.7);
      frag=vec4(col,clamp(a,0.,.96));
    }`);

  const spray = program(`
    out vec2 sp;
    out float spAlpha;
    void main(){
      float id=float(gl_InstanceID);
      float r1=hash(vec2(id,3.71)), r2=hash(vec2(id+11.,7.3)), r3=hash(vec2(id+23.,1.9));
      float misty=step(.60,r1);
      float ph=fract(t*mix(.42+.4*r1,.14+.13*r1,misty)+r2);
      float cx=pondC.x, bz=impactZ();
      float spread=(.45+.75*ph)*(.5+r3);
      float x=cx+(r3-.5)*1.05+(r1-.5)*spread*mix(.9,1.9,misty)+wind*.28*ph;
      float z=bz+.22-ph*mix(.62,1.05,misty);
      float y=pondLevel()+.06+ph*(.45+.85*r2+mix(0.,.35,misty));
      vec3 wp=vec3(x,y,z);
      vec2 screen=project(wp);
      vec4 clip=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*wp.z,wp.z-1.,wp.z);
      float ix=mod(float(gl_VertexID),3.), iy=floor(float(gl_VertexID)/3.);
      vec2 corner=vec2(ix*2.-1.,iy*2.-1.);
      float sz=mix((.028+.05*r2)*(.5+ph*1.6),(.13+.10*r2)*(.55+ph*.8),misty);
      sz*=smoothstep(.02,.15,fall);
      clip.xy+=corner*sz*wp.z;
      gl_Position=clip;
      sp=vec2(corner.x,corner.y);
      spAlpha=pow(1.-ph,1.4)*smoothstep(.02,.15,fall)*mix(.85,.48,misty);
    }`, `
    in vec2 sp;
    in float spAlpha;
    out vec4 frag;
    void main(){
      float d=length(sp);
      float a=(1.-smoothstep(.15,1.,d))*spAlpha;
      frag=vec4(vec3(.94,.97,1.),a*.72);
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
      vec2 p=pondC+(g/vec2(95.,79.)-.5)*pondR*2.0;
      vp=p;
      vec3 wp=vec3(p.x,pondLevel(),p.y);
      vec2 screen=project(wp);
      gl_Position=vec4((screen*vec2(1./aspect,1.)-vec2(0.,.5))*2.*wp.z,wp.z-1.,wp.z);
    }`, `
    in vec2 vp;
    out vec4 frag;
    uniform sampler2D sceneTex, reflTex;
    uniform vec3 waterScat;
    vec2 waveSlope(vec2 p,float tt){
      vec2 wd=normalize(vec2(.86,.51)),wp=vec2(-wd.y,wd.x);
      float amp=.20+wind*.6;
      vec2 s=vec2(0.);
      vec2 d=wd;
      float k=6.2831853/2.2;
      s+=d*(cos(dot(d,p)*k-tt*sqrt(9.81*k)*.9)*k*.024*amp);
      d=normalize(wd*.85+wp*.52);
      k=6.2831853/1.3;
      s+=d*(cos(dot(d,p)*k-tt*sqrt(9.81*k)*1.1+1.7)*k*.015*amp);
      d=normalize(wd*.72-wp*.69);
      k=6.2831853/.78;
      s+=d*(cos(dot(d,p)*k-tt*sqrt(9.81*k)*1.3+4.1)*k*.0085*amp);
      d=normalize(-wd*.35+wp*.93);
      k=6.2831853/.44;
      s+=d*(cos(dot(d,p)*k-tt*sqrt(9.81*k)*1.5+2.4)*k*.0038*amp);
      vec2 q=p*4.6+vec2(tt*.33,-tt*.21);
      float n0=noise(q),nx=noise(q+vec2(.05,0.)),nz=noise(q+vec2(0.,.05));
      s+=vec2(nx-n0,nz-n0)*.22*amp;
      vec2 q2=p*13.5+vec2(-tt*.7,tt*.45);
      float m0=noise(q2),mx=noise(q2+vec2(.07,0.)),mz=noise(q2+vec2(0.,.07));
      s+=vec2(mx-m0,mz-m0)*.12*(.4+wind);
      return s;
    }
    void main(){
      if(water<=.001) discard;
      float lvl=pondLevel();
      float vd=lvl-terrain(vp);
      if(vd<=0.||pondMask(vp)<=.001) discard;
      vec2 uv=gl_FragCoord.xy/res;
      vec2 slope=waveSlope(vp,t);
      vec2 base=vec2(pondC.x,impactZ());
      vec2 idv=vp-base;
      float idd=length(idv);
      float imp=smoothstep(.01,.08,fall);
      slope+=(idv/max(idd,.001))*sin(idd*19.-t*7.5)*exp(-idd*1.5)*imp*.55;
      vec2 md=project(vec3(vp.x,lvl,vp.y))-mouse; // Match the rendered water plane. Projecting the bed offsets the ripple (#1).
      float rd=length(md),hover=step(abs(mouse.x),8.);
      slope+=(md/max(rd,.0001))*cos(rd*78.-t*9.)*exp(-rd*13.)*hover*.3;
      slope+=(texture(wake,uv).gb*255.-128.)/360.; vec3 N=normalize(vec3(-slope.x,1.,-slope.y));
      vec3 V=normalize(vec3(0.,1.04,0.)-vec3(vp.x,lvl,vp.y));
      float nv=max(dot(N,V),0.);
      float fres=clamp(.02+.98*pow(1.-nv,5.),0.,1.);
      vec3 refr=refract(-V,N,.7501875);
      if(length(refr)<.001) refr=vec3(0.,-1.,0.);
      float path=min(vd/max(-refr.y,.18),6.);
      vec2 ruv=clamp(uv+vec2(slope.x,slope.y)*vec2(.85,-.55)*.045*(.45+clamp(vd/.3,0.,1.)),vec2(.002),vec2(.998));
      vec3 under=texture(sceneTex,ruv).rgb;
      vec3 absorb=exp(-path*vec3(.85,.34,.20));
      vec3 body=under*absorb+waterScat*(1.-absorb);
      vec4 rg=texture(reflTex,clamp(uv+slope*vec2(.05,.11),vec2(.001),vec2(.999)));
      rg+=texture(reflTex,clamp(uv+slope*vec2(.05,.11)+vec2(0.,.009),vec2(.001),vec2(.999)));
      rg*=.5;
      vec3 R=reflect(-V,N);
      float rz=max(R.z,.06);
      vec2 skyp=vec2(R.x/rz*1.08,.63+R.y/rz*1.08);
      vec3 skyR=glow(skyp)+skyColor(skyp,0.);
      vec3 geoC=rg.rgb/max(rg.a,.001);
      vec3 refl=mix(skyR,geoC,clamp(rg.a,0.,1.));
      vec3 color=mix(body,refl,fres);
      vec3 L=sunDir();
      float sd=max(dot(R,L),0.);
      float glit=pow(sd,900.)*6.+pow(sd,120.)*.45+pow(sd,18.)*.08;
      color+=vec3(1.,.86,.62)*glit*(.35+wind*.55)*clamp(fres*2.2,.15,1.);
      float fn=noise(vp*3.2+vec2(t*.16,-t*.11))*.55+noise(vp*7.1+vec2(-t*.22,t*.09))*.3+noise(vp*15.+vec2(t*.3,t*.17))*.15;
      float shore=1.-smoothstep(0.,.085,vd);
      float foam=smoothstep(.52,.85,fn+shore*.42)*shore;
      foam+=smoothstep(.06,.012,vd)*smoothstep(.45,.85,fn)*.8;
      float impF=imp*exp(-idd*2.4)*(.55+.45*noise(vp*6.+vec2(0.,t*1.8)));
      foam+=smoothstep(.22,.66,impF)*.95;
      foam+=imp*exp(-idd*1.35)*smoothstep(.42,.72,noise(vec2(atan(idv.y,idv.x)*5.,idd*5.-t*2.2)))*.75;
      foam+=imp*exp(-idd*1.5)*smoothstep(.55,.8,noise(vp*vec2(5.,2.5)+vec2(0.,t*.6)))*.45;
      foam=clamp(foam,0.,1.);
      color=mix(color,vec3(.93,.97,1.),foam*.84);
      color=mix(color,airColor,.30*smoothstep(8.,45.,vp.y));
      color+=(hash(gl_FragCoord.xy)-.5)*.012;
      frag=vec4(color,smoothstep(0.,.035,vd)*smoothstep(0.,.08,pondMask(vp)));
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
      'water', 'fall', 'mouse', 'sunPos', 'res', 'airColor', 'zenithColor', 'hillColor', 'sunColor',
      'ground', 'mirror',
      'root', 'tipA', 'tipB', 'flowerA', 'flowerB', 'glowColor', 'tipMode', 'flowerOn',
      'flowerScale', 'head', 'headStart', 'headEnd', 'flowerStart', 'flowerEnd', 'grainAmount',
      'widthScale', 'heightScale', 'arch', 'spread',
      'wake','sceneTex', 'reflTex', 'waterScat', 'streamDeep', 'fallTint'
    ]) loc[key] = gl.getUniformLocation(p, key);
    return { p, loc };
  }

  function num(value, fallback, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return n < min ? min : n > max ? max : n;
  }

  function mixColor(a, b, k) {
    return [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k
    ];
  }

  // Offscreen targets for the refraction copy and the mirrored reflection.
  let sceneTex, reflTex, sceneFbo, reflFbo, depthBuf, targetW = 0, targetH = 0;
  function targets(width, height) {
    if (width === targetW && height === targetH) return;
    targetW = width;
    targetH = height;
    if (!sceneTex) {
      sceneTex = gl.createTexture();
      reflTex = gl.createTexture();
      sceneFbo = gl.createFramebuffer();
      reflFbo = gl.createFramebuffer();
      depthBuf = gl.createRenderbuffer();
    }
    for (const [tex, fbo] of [[sceneTex, sceneFbo], [reflTex, reflFbo]]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.bindRenderbuffer(gl.RENDERBUFFER, depthBuf);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depthBuf);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  const neutral = new Uint8Array([128,128,128,255]);
  const waveTex=gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,waveTex);
  for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
  for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  function draw(o, seconds) {
    gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,waveTex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,o.grid || 1,o.field ? 100 : 1,0,gl.RGBA,gl.UNSIGNED_BYTE,o.field || neutral);
    gl.activeTexture(gl.TEXTURE0);

    const aspect = canvas.width / Math.max(1, canvas.height);
    let flora = FLORA[o.flora] || FLORA[o.mode] || FLORA.grass;
    const light = LIGHTING[o.light] || LIGHTING[flora.defaultLight] || LIGHTING.morning;
    // Optional shared biome palette + magical material accents (window.FieldworkBiomes).
    const Biomes = window.FieldworkBiomes;
    const biome = Biomes && o.biome != null ? Biomes.getBiome(o.biome) : null;
    const biomeSpec = biome ? Biomes.materialSpecFor(biome, o.weather || 'fair') : null;
    const srgbLin = v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    const linHex = hex => { const c = Biomes.parseHex(hex); return [srgbLin(c[0]), srgbLin(c[1]), srgbLin(c[2])]; };
    const zero3 = [0, 0, 0];
    let biomeIriA = zero3, biomeIriB = zero3, biomeIriC = zero3, biomeWarm = zero3;
    const biomeUniforms = { uBiomeIri: 0, uBiomeMetal: 0, uBiomeGlow: 0, uBiomeSss: 0 };
    if (biome) {
      const isGrass = !o.flora || o.flora === 'grass' || o.mode === 'grass';
      if (isGrass) {
        flora = {
          ...flora,
          root: linHex(biome.colors.grassDark),
          tipA: linHex(biome.colors.grass),
          tipB: linHex(biome.colors.grassLight),
          flowerA: linHex(biome.colors.grass),
          flowerB: linHex(biome.colors.grassLight)
        };
      }
      biomeUniforms.uBiomeIri = biome.id === 'void' ? 1 : 0;
      biomeUniforms.uBiomeMetal = biome.id === 'sunstone' ? biome.metalness : 0;
      biomeUniforms.uBiomeGlow = biomeSpec.emissiveIntensity || 0;
      biomeUniforms.uBiomeSss = biomeSpec.subsurface || 0;
      biomeWarm = [1.0, 0.62, 0.3];
      if (biome.iridescence) {
        biomeIriA = linHex(biome.iridescence[0]);
        biomeIriB = linHex(biome.iridescence[1]);
        biomeIriC = linHex(biome.iridescence[2]);
      }
    }
    const terrainShape = o.terrain || {};
    const hills = num(terrainShape.hills, 1, 0, 2);
    const rough = num(terrainShape.roughness, 1, 0, 2);
    const wind = num(o.wind, 0.85, 0, 2);
    const density = num(o.density, 0.9, 0.2, 1);
    const size = num(o.height, 1, 0.5, 1.5);
    const sunY = num(o.sun, light.sun[1], 0.3, 0.95);
    const sunX = light.sun[0] * Math.min(1, aspect);
    const water = num(o.water, 0, 0, 1);
    const fall = num(o.fall, 0, 0, 1);
    const time = Number.isFinite(seconds) ? seconds : 0;
    const pointerX = Number.isFinite(o.x) ? o.x : -10;
    const pointerY = Number.isFinite(o.y) ? o.y : 0;
    const seed = ((Math.imul(Number(o.seed) | 0, 2654435761) >>> 0) / 4294967296) * 200;
    const wet = water > 0.001;
    const moving = fall > 0.001;

    const waterTint = flora.flowerOn > 0.5 ? flora.flowerA : flora.tipA;
    const waterScat = mixColor([0.03, 0.21, 0.23], waterTint, 0.45);
    const streamDeep = mixColor([0.04, 0.20, 0.22], waterTint, 0.5);
    const fallTint = mixColor([0.10, 0.32, 0.36], waterTint, 0.25);

    if (wet) targets(canvas.width, canvas.height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    function applyCommon(loc, extra) {
      if (!loc) return; if(loc.wake) gl.uniform1i(loc.wake,2);
      const floats = {
        aspect, seed, t: time, wind, size, ambient: light.ambient, fog: light.fog,
        stars: light.stars, sunI: light.sunI, hills, rough, water, fall, ...biomeUniforms
      };
      for (const key in floats) {
        if (loc[key]) gl.uniform1f(loc[key], floats[key]);
      }
      if (loc.res) gl.uniform2f(loc.res, canvas.width, canvas.height);
      if (loc.mouse) gl.uniform2f(loc.mouse, (pointerX - 0.5) * aspect, 1 - pointerY);
      if (loc.sunPos) gl.uniform2f(loc.sunPos, sunX, sunY);
      if (loc.airColor) gl.uniform3fv(loc.airColor, light.air);
      if (loc.zenithColor) gl.uniform3fv(loc.zenithColor, light.zenith);
      if (loc.hillColor) gl.uniform3fv(loc.hillColor, light.hill);
      if (loc.sunColor) gl.uniform3fv(loc.sunColor, light.sunColor);
      if (loc.waterScat) gl.uniform3fv(loc.waterScat, waterScat);
      if (loc.streamDeep) gl.uniform3fv(loc.streamDeep, streamDeep);
      if (loc.fallTint) gl.uniform3fv(loc.fallTint, fallTint);
      if (loc.uBiomeIriA) gl.uniform3fv(loc.uBiomeIriA, biomeIriA);
      if (loc.uBiomeIriB) gl.uniform3fv(loc.uBiomeIriB, biomeIriB);
      if (loc.uBiomeIriC) gl.uniform3fv(loc.uBiomeIriC, biomeIriC);
      if (loc.uBiomeWarm) gl.uniform3fv(loc.uBiomeWarm, biomeWarm);
      if (extra) {
        for (const key in extra) {
          if (!loc[key]) continue;
          const value = extra[key];
          if (Array.isArray(value)) gl.uniform1i(loc[key], value[0]);
          else gl.uniform1f(loc[key], value);
        }
      }
    }

    function fieldPass(mirror) {
      gl.useProgram(field.p);
      applyCommon(field.loc, { mirror });
      gl.enable(gl.DEPTH_TEST);
      gl.uniform3fv(field.loc.root, flora.root);
      gl.uniform3fv(field.loc.tipA, flora.tipA);
      gl.uniform3fv(field.loc.tipB, flora.tipB);
      gl.uniform3fv(field.loc.flowerA, flora.flowerA);
      gl.uniform3fv(field.loc.flowerB, flora.flowerB);
      gl.uniform3fv(field.loc.glowColor, flora.glow);
      gl.uniform1f(field.loc.tipMode, flora.tipMode);
      gl.uniform1f(field.loc.flowerOn, flora.flowerOn);
      gl.uniform1f(field.loc.flowerScale, flora.flowerScale);
      gl.uniform1f(field.loc.head, flora.head);
      gl.uniform1f(field.loc.headStart, flora.headStart);
      gl.uniform1f(field.loc.headEnd, flora.headEnd);
      gl.uniform1f(field.loc.flowerStart, flora.flowerStart);
      gl.uniform1f(field.loc.flowerEnd, flora.flowerEnd);
      gl.uniform1f(field.loc.grainAmount, flora.grain);
      gl.uniform1f(field.loc.widthScale, flora.width);
      gl.uniform1f(field.loc.heightScale, flora.height);
      gl.uniform1f(field.loc.arch, flora.arch);
      gl.uniform1f(field.loc.spread, flora.spread);

      const grid = wet || moving ? 384 : 128;
      gl.uniform1i(field.loc.ground, 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, grid * 2 + 2, grid);
      gl.uniform1i(field.loc.ground, 0);
      const blades = Math.floor(68000 * Math.min(2, aspect + 0.45) * density);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 10, blades);
    }

    function overlay(prog, draw) {
      gl.useProgram(prog.p);
      applyCommon(prog.loc, { mirror: 0 });
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      draw();
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    gl.useProgram(sky.p);
    applyCommon(sky.loc);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    fieldPass(0);
    if (moving) {
      overlay(stream, () => gl.drawArrays(gl.TRIANGLES, 0, 12 * 20 * 6));
      overlay(falls, () => gl.drawArrays(gl.TRIANGLES, 0, 23 * 32 * 6));
    }
    if (wet) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, canvas.width, canvas.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, reflFbo);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      fieldPass(1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);

      gl.useProgram(pond.p);
      applyCommon(pond.loc, { mirror: 0 });
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTex);
      gl.uniform1i(pond.loc.sceneTex, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, reflTex);
      gl.uniform1i(pond.loc.reflTex, 1);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, 95 * 79 * 6);
      gl.depthMask(true);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
    }
    if (moving) {
      overlay(spray, () => gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, 80));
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
