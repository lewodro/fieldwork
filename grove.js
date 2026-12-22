import * as T from './world/vendor/three.module.min.js'

const $ = id => document.getElementById(id)
const canvas = document.querySelector('canvas')
const renderer = new T.WebGLRenderer({canvas, antialias:true})
renderer.setPixelRatio(Math.min(1.6, devicePixelRatio))
const scene = new T.Scene(), camera = new T.PerspectiveCamera(40,1,.1,150)
const sky = new T.Color(0xc9e0df), grey = new T.Color(0x71828d)
scene.background = sky.clone()
scene.fog = new T.FogExp2(sky, .015)
const sun = new T.DirectionalLight(0xffedca,2.3)
sun.position.set(-12,16,5)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:52})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(1024,1024)
sun.shadow.normalBias=.035
scene.add(sun,new T.HemisphereLight(0xfffbea,0x878477,1.65))
let yaw=.56, pitch=.65, distance=31, paused=matchMedia('(prefers-reduced-motion: reduce)').matches
function orbit(){
 camera.position.setFromSphericalCoords(distance,Math.PI/2-pitch,yaw)
 camera.lookAt(0,0,0)
 camera.updateMatrixWorld()
}
new ResizeObserver(()=>{
 renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
 camera.aspect=canvas.clientWidth/canvas.clientHeight
 camera.updateProjectionMatrix()
}).observe(canvas)
const clamp=T.MathUtils.clamp
function zoom(d){ distance=clamp(distance+d,11,62); orbit() }
$('left').onclick=()=>{ yaw-=.3; orbit() }
$('right').onclick=()=>{ yaw+=.3; orbit() }
$('near').onclick=()=>zoom(-3)
$('far').onclick=()=>zoom(3)
canvas.onwheel=e=>{ e.preventDefault(); zoom(Math.sign(e.deltaY)*2) }
orbit()

const N=81, cells=N*N, step=.25
const xAt=i=>(i%N-40)*step, zAt=i=>(Math.floor(i/N)-40)*step
function island(seed){
 const heights=[], trees=[]
 for(let i=0;i<cells;i++){
  const x=xAt(i),z=zAt(i)
  const hill=Fieldwork.terrainHeight(x,z+13,seed,{hills:1.35,roughness:1.3},0,0)
  const rim=Math.hypot(x,z)+.5*Math.sin(x+seed)+.42*Math.cos(z*1.5)
  heights.push(clamp(1.45+hill-.35*Math.max(0,rim-6)**2-2.15*Math.exp(-((x-1)**2/10+(z-1)**2/6)),-30,7))
  trees.push(Math.sin(x*.7+seed)+Math.cos(z*.8)>.7 && z<4 ? 1 : 0)
 }
 return {format:'grove-1',seed,heights,trees,weather:'fair',bearing:249}
}
let project, weather
const history=[]
const roots=[]
function remember(){
 history.push(structuredClone(project))
 if(history.length>24)history.shift()
 $('undo').disabled=false
}
const mesh=(geometry,color)=>{
 const m=new T.Mesh(geometry,new T.MeshStandardMaterial({color,flatShading:true,roughness:.85}))
 scene.add(m)
 return m
}
const ground=mesh(new T.PlaneGeometry(20,20,N-1,N-1).rotateX(-Math.PI/2),0xffffff)
ground.receiveShadow=true
const geometry=ground.geometry, pos=geometry.attributes.position
const colors=new T.BufferAttribute(new Float32Array(cells*3),3)
geometry.setAttribute('color',colors)
ground.material.vertexColors=true
const water=mesh(new T.PlaneGeometry(28,28).rotateX(-Math.PI/2),0x419caa)
water.material.roughness=.28
// Fade the preview into the horizon, keeping the exported tile compact.
const horizon=mesh(new T.PlaneGeometry(240,240).rotateX(-Math.PI/2),0x419caa)
horizon.position.y=-.01
horizon.material=water.material
water.receiveShadow=true
const pool=(shape,color,max)=>{
 const m=new T.InstancedMesh(shape,new T.MeshStandardMaterial({color,flatShading:true}),max)
 m.frustumCulled=false
 scene.add(m)
 return m
}
const trunks=pool(new T.CylinderGeometry(.055,.095,1,6),0x805538,cells)
const crowns=pool(new T.ConeGeometry(.55,1.4,8),0xffffff,cells*3)
const grass=pool(new T.ConeGeometry(.054,.36,3).translate(0,.18,0),0xffffff,cells)
trunks.castShadow=crowns.castShadow=true
grass.receiveShadow=true
const dummy=new T.Object3D(), tint=new T.Color()
function place(m,x,y,z,size,angle,color){
 dummy.position.set(x,y,z)
 dummy.rotation.set(0,angle,0)
 dummy.scale.setScalar(size)
 dummy.updateMatrix()
 m.setMatrixAt(m.count,dummy.matrix)
 if(color)m.setColorAt(m.count,tint.set(color))
 m.count++
}
function rebuild(){
 renderer.shadowMap.needsUpdate=true
 const {heights:h,trees,seed}=project
 roots.length=0
 trunks.count=crowns.count=grass.count=0
 for(let i=0;i<cells;i++){
  const x=xAt(i),z=zAt(i),y=h[i]
  pos.setY(i,y)
  const a=Fieldwork.fract(Math.sin(i*7.3+seed)*3821)
  tint.set(y<.22?0xd6be88:y>2.7?0x879475:trees[i]?0x59794d:0x9eb957).multiplyScalar(.88+a*.2).toArray(colors.array,i*3)
  if(y<.14)continue
  if(trees[i] && i%N%4===0 && Math.floor(i/N)%4===0 && a>.17){
   const k=.62+a*.62
   roots.push([x,y,z,a,k])
   place(trunks,x,y+.35*k,z,k,a)
   for(let j=0;j<3;j++)place(crowns,x,y+(1.07+j*.48)*k,z,k*(1-j*.16),a*6,[0x1d5548,0x347254,0x599355][j])
  }else place(grass,x,y-.04,z,.52+a*.87,a*6,trees[i]?0x678842:0xbfd767)
 }
 pos.needsUpdate=colors.needsUpdate=true
 geometry.computeVertexNormals()
 geometry.computeBoundingSphere()
 for(const m of [trunks,crowns,grass]){
  m.instanceMatrix.needsUpdate=true
  if(m.instanceColor)m.instanceColor.needsUpdate=true
 }
 $('status').textContent=trunks.count+' pines  ·  Seed '+seed+'  ·  '+project.weather
}
function load(p){
 project=p
 $('seed').value=p.seed
 $('sky').value=p.weather
 $('bearing').value=p.bearing
 $('bearingText').value=p.bearing+'°'
 weather=GroveWeather.createWeather({preset:p.weather,direction:p.bearing,seed:p.seed,transition:.6,flashes:false})
 rebuild()
}
$('undo').onclick=()=>{ if(history.length)load(history.pop()); $('undo').disabled=!history.length }
$('seed').onchange=()=>{
 if(!$('seed').value||!$('seed').validity.valid){ $('seed').value=project.seed; return }
 remember()
 load({...island(+$('seed').value),weather:project.weather,bearing:project.bearing})
}
$('reset').onclick=()=>{remember(); load(island(project.seed))}
$('sky').onchange=e=>{
 project.weather=e.target.value
 weather.set(project.weather,{immediate:paused})
 weather.update(0)
 rebuild()
}
$('bearing').oninput=e=>{
 project.bearing=+e.target.value
 weather.setDirection(project.bearing)
 $('bearingText').value=project.bearing+'°'
}
load(island(42))

let tool='Orbit', stroke=null
const ray=new T.Raycaster()
const ring=mesh(new T.RingGeometry(.96,1,64).rotateX(-Math.PI/2),0xffffff)
ring.material=new T.MeshBasicMaterial({color:0xfff3b6,depthTest:false,transparent:true,opacity:.85})
ring.renderOrder=10
ring.visible=false
$('radius').oninput=e=>{ $('radiusText').value=Number(e.target.value).toFixed(1)+' m' }
for(const button of $('tools').children){
 button.onclick=()=>{
  tool=button.textContent
  for(const b of $('tools').children)b.setAttribute('aria-pressed',String(b===button))
  ring.visible=false
  $('hint').textContent=tool==='Orbit'?'Drag to orbit. Scroll to zoom.':tool==='Flatten'?'Drag from the target height to level a building site.':tool==='Plant'?'Paint pines on dry land. Raise submerged areas to reveal planted trees.':'Drag across the terrain. Undo restores the last stroke.'
 }
}
$('tools').firstElementChild.click()
function paint(point){
 const {heights:h,trees}=project, radius=+$('radius').value
 if(tool==='Flatten')stroke.level??=point.y
 const old=tool==='Smooth'?h.slice():h
 for(let i=0;i<cells;i++){
  const d=((xAt(i)-point.x)**2+(zAt(i)-point.z)**2)/radius**2
  if(d>=1)continue
  if(tool==='Plant'||tool==='Clear'){trees[i]=Number(tool==='Plant');continue}
  if(tool==='Flatten'){
   h[i]=clamp(old[i]+(stroke.level-old[i])*Math.min(1,(1-d)*2),-30,7)
   continue
  }
  const delta=tool==='Smooth' ? ((i%N===0?old[i]:old[i-1])+(i%N===N-1?old[i]:old[i+1])+(old[i-N]??old[i])+(old[i+N]??old[i]))/4-old[i]:tool==='Raise' ? .24 : -.24
  h[i]=clamp(old[i]+delta*(1-d)**2,-30,7)
 }
 rebuild()
}
function move(e){
 if(stroke && stroke.id!==e.pointerId)return
 if(tool==='Orbit'){
  if(stroke){
   yaw-=(e.clientX-stroke.x)*.01
   pitch=clamp(pitch+(e.clientY-stroke.y)*.008,.22,1.53)
   stroke.x=e.clientX; stroke.y=e.clientY
   orbit()
  }
  return
 }
 const r=canvas.getBoundingClientRect()
 ray.setFromCamera({x:2*(e.clientX-r.left)/r.width-1,y:1-2*(e.clientY-r.top)/r.height},camera)
 const hit=ray.intersectObject(ground)[0]
 ring.visible=!!hit
 if(!hit)return
 ring.position.copy(hit.point)
 ring.position.y=Math.max(.01,ring.position.y)
 ring.scale.setScalar(+$('radius').value)
 if(stroke){
  if(!stroke.started){remember();stroke.started=true}
  paint(hit.point)
 }
}
canvas.onpointerdown=e=>{
 if(stroke)return
 canvas.setPointerCapture(e.pointerId)
 stroke={id:e.pointerId,x:e.clientX,y:e.clientY}
 move(e)
}
canvas.onpointermove=move
canvas.onpointerleave=()=>{ring.visible=false}
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>{
 if(stroke?.id===e.pointerId){stroke=null;ring.visible=false}
}

function download(suffix,text){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([text],{type:typeof text==='string'?'text/plain':'application/octet-stream'}))
 link.download='grove-'+project.seed+suffix
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),5000)
}
$('save').onclick=()=>download('.json',JSON.stringify(project))
$('open').onclick=()=>$('file').click()
$('file').onchange=async e=>{
 const file=e.target.files[0]
 if(!file)return
 e.target.value=''
 try{
  if(file.size>1000000)throw Error()
  const p=JSON.parse(await file.text())
  const grid=(a,test)=>Array.isArray(a)&&a.length===cells&&a.every(test)
  if(p.format!=='grove-1'||!Number.isInteger(p.seed)||p.seed<1||p.seed>99999||
    !Number.isInteger(p.bearing)||p.bearing<0||p.bearing>359||
    !Array.from($('sky').options).some(o=>o.value===p.weather)||
    !grid(p.heights,y=>Number.isFinite(y)&&y>=-30&&y<=7)||
    !grid(p.trees,v=>v===0||v===1))throw Error()
  remember(); load(p)
 }catch{ $('status').textContent='Open a valid Grove JSON project.' }
}
// Follow the same diagonal as Three.js PlaneGeometry, including at the far edges.
function sampleGrid(h,u,v){
 const col=Math.min(N-2,Math.floor(u)), row=Math.min(N-2,Math.floor(v))
 const i=row*N+col, x=u-col, z=v-row
 if(x+z<=1)return h[i]*(1-x-z)+h[i+1]*x+h[i+N]*z
 return h[i+N+1]*(x+z-1)+h[i+1]*(1-z)+h[i+N]*(1-x)
}
$('r16').onclick=()=>{
 const bytes=new Uint8Array(513*513*2)
 const view=new DataView(bytes.buffer)
 for(let row=0;row<=512;row++)for(let col=0;col<=512;col++){
  const y=sampleGrid(project.heights,col*(N-1)/512,row*(N-1)/512)
  view.setUint16(2*(row*513+col),Math.round(32768+y*1024),true)
 }
 download('-513.r16',bytes)
}
$('csv').onclick=()=>{
 const lines=['x_m,y_m,z_m,yaw_rad,scale',...roots.map(root=>root.join(','))]
 download('-pines.csv',lines.join('\n')+'\n')
}
$('obj').onclick=()=>{
 const lines=['# Fieldwork Grove · metres · Y up']
 let start=1
 const v=new T.Vector3(), matrix=new T.Matrix4()
 for(const [name,m] of Object.entries({Ground:ground,Water:water,Trunks:trunks,Pines:crowns})){
  lines.push('o '+name)
  const {attributes:{position},index}=m.geometry
  for(let k=0;k<(m.isInstancedMesh?m.count:1);k++){
   if(m.isInstancedMesh)m.getMatrixAt(k,matrix)
   else matrix.identity()
   for(let i=0;i<position.count;i++){
    v.fromBufferAttribute(position,i).applyMatrix4(matrix)
    lines.push('v '+v.x.toFixed(5)+' '+v.y.toFixed(5)+' '+v.z.toFixed(5))
   }
   for(let i=0;i<index.count;i+=3)lines.push('f '+(start+index.getX(i))+' '+(start+index.getX(i+1))+' '+(start+index.getX(i+2)))
   start+=position.count
  }
 }
 download('.obj',lines.join('\n')+'\n')
}

// Only the preview animates. Exports always use the rest pose.
const breeze={value:new T.Vector3()}
grass.material.onBeforeCompile=shader=>{
 shader.uniforms.breeze=breeze
 shader.vertexShader='uniform vec3 breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
  #include <begin_vertex>
  transformed.xz+=breeze.xy*position.y*position.y*(.32+.14*sin(instanceMatrix[3].x+breeze.z));
 `)
}
const rain={value:new T.Vector2()}
water.material.onBeforeCompile=shader=>{
 shader.uniforms.rain=rain
 shader.vertexShader='varying vec2 sea;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n sea=position.xz;')
 shader.fragmentShader='varying vec2 sea; uniform vec2 rain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
  #include <color_fragment>
  float wave=sin(sea.x*2.8+sea.y*8.+sin(sea.x*4.+rain.y)+rain.y*1.4);
  float shallows=1.-smoothstep(7.,14.,length(sea));
  diffuseColor.rgb=mix(vec3(.028,.17,.22),diffuseColor.rgb,shallows);
  diffuseColor.rgb+=.022*wave+.085*smoothstep(.93,1.,wave)*max(0.,sin(sea.y*4.+sea.x));
  vec2 p=sea*2.5;
  vec2 cell=floor(p);
  float age=fract(rain.y*1.6+fract(sin(dot(cell,vec2(37.,91.)))*4157.));
  float ring=abs(length(fract(p)-.5)-age*.48);
  diffuseColor.rgb+=rain.x*(1.-smoothstep(.01,.05,ring))*(1.-age)*.32;
 `)
}
const drops=new T.BufferGeometry()
const xyz=new Float32Array(2200*3)
for(let i=0;i<xyz.length;i++)xyz[i]=(Math.random()-.5)*24
drops.setAttribute('position',new T.BufferAttribute(xyz,3))
const particles=new T.Points(drops,new T.PointsMaterial({color:0xffffff,transparent:true,opacity:.7}))
scene.add(particles)
function syncPause(){ $('pause').textContent=paused?'Play':'Pause' }
$('pause').onclick=()=>{paused=!paused;syncPause()}
syncPause()
let last=0
function frame(ms){
 const dt=paused?0:Math.min(.05,(ms-last)/1000)
 last=ms
 if(dt)weather.update(dt)
 const s=weather.state
 breeze.value.set(s.windX,s.windZ,s.time*3)
 rain.value.set(s.rain,s.time)
 scene.background.copy(sky).lerp(grey,s.clouds*.83)
 scene.fog.color.copy(scene.background)
 scene.fog.density=.011+s.fog*.032
 sun.intensity=2.85-2*s.clouds
 water.material.roughness=.26+.42*s.rain
 ground.material.color.setScalar(1-.24*s.wetness)
 particles.material.size=.04+.065*s.snow
 drops.setDrawRange(0,Math.floor(2200*Math.max(s.rain,s.snow)))
 for(let i=0;i<drops.drawRange.count*3;i+=3){
  xyz[i]=(xyz[i]+36+dt*s.windX)%24-12
  xyz[i+1]=(xyz[i+1]+36-dt*(12-10*s.snow))%24-12
  xyz[i+2]=(xyz[i+2]+36+dt*s.windZ)%24-12
 }
 drops.attributes.position.needsUpdate=true
 renderer.render(scene,camera)
 requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
