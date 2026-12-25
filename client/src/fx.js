// 飘雪、萤光、炊烟、火星、魔法烟花、提灯拖尾
import * as THREE from '../vendor/three.bundle.js'
import { U, rng } from './core.js'
import { FIRE_PIT } from './decor.js'
import { HOUSE as H } from './land.js'

const DOT = 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*pow(max(1.-d,0.),1.7)*vA,1.);}'
function points(n, seed, uniforms, vs, opt = {}) {
  const r = rng(seed), d = new Float32Array(n * 4), g = new THREE.BufferGeometry()
  for (let i = 0; i < n * 4; i++) d[i] = r()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('q', new THREE.BufferAttribute(d, 4))
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: { uTime: U.time, uPx: U.pixel, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec4 q;uniform float uTime,uPx;varying vec3 vC;varying float vA;${vs}`, fragmentShader: DOT, ...opt
  }))
  m.frustumCulled = false; m.renderOrder = 5
  return m
}

const SNOW = 5200
export function createFx(scene, cabin) {
  const cam = { value: new THREE.Vector3() }, snowOn = { value: 1 }, fire = { value: 1 }
  const inHouse = `float ih(vec3 p){return step(${(H.porch - 1).toFixed(1)},p.x)*step(p.x,${(H.x1 + 0.8).toFixed(1)})*step(abs(p.z),5.)*step(p.y,${(H.ridge + 0.6).toFixed(1)}-abs(p.z)*.69);}`
  const snow = points(SNOW, 1, { uCam: cam, uOn: snowOn, uTreeC: U.treeColor, uGlow: U.treeGlow }, `uniform vec3 uCam,uTreeC;uniform float uOn,uGlow;${inHouse}
    void main(){vec3 B=vec3(34.,18.,34.);float sp=.45+q.w*.75;
      vec3 p=q.xyz*B+vec3(sin(uTime*.35+q.w*30.)*.8+uTime*.28,-uTime*sp,cos(uTime*.3+q.x*30.)*.8);
      p=mod(p-uCam,B)-B*.5+uCam;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float d=-m.z;
      float s=.012+.026*q.w*q.w;gl_PointSize=clamp(s*uPx/max(d,.3),1.,34.);
      vA=smoothstep(17.,11.,d)*smoothstep(.35,1.6,d)*(1.-ih(p))*uOn;
      vC=vec3(.55,.68,.95)*.75+uTreeC*uGlow*2.2/(1.+dot(p.xz,p.xz)*.035);}`)
  snow.layers.set(1)
  // 湖畔游移的光点
  const flies = points(370, 2, { uTreeC: U.treeColor }, `uniform vec3 uTreeC;${inHouse}
    void main(){float a=q.x*6.283+uTime*(.01+.02*q.y),r=6.+q.z*q.z*34.;
      vec3 p=vec3(cos(a)*r,.4+q.w*5.5+sin(uTime*(.3+q.y*.4)+q.x*50.)*.7,sin(a)*r)+vec3(sin(uTime*.5+q.w*20.),0.,cos(uTime*.43+q.z*20.))*1.1;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float tw=pow(.5+.5*sin(uTime*(.6+q.y*1.3)+q.w*60.),3.);
      gl_PointSize=clamp((.05+.08*q.y)*uPx/-m.z,1.,26.);vA=tw*(1.-ih(p));vC=mix(uTreeC,vec3(.4,.9,1.),step(.65,q.w))*1.5;}`)
  // 屋里的浮尘
  const dust = points(170, 3, {}, `void main(){vec3 p=vec3(${H.x0 + 0.6}+q.x*8.2,${H.floor}+.2+mod(q.y*3.4+uTime*.03*(.4+q.w),3.4),-3.7+q.z*7.4)+vec3(sin(uTime*.3+q.w*20.),0.,cos(uTime*.26+q.x*20.))*.3;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.012+.02*q.w)*uPx/-m.z,1.,9.);vA=.25+.4*sin(uTime*.8+q.w*40.);vC=vec3(1.,.66,.3)*.8;}`)
  const f = cabin.fire
  const embers = points(190, 4, { uFire: fire }, `uniform float uFire;void main(){float l=fract(q.x+uTime*(.22+q.y*.3));
      vec3 p=vec3(${f.x.toFixed(2)}-l*l*.25+sin(uTime*2.+q.z*30.)*.05*l,${(f.y - 0.25).toFixed(2)}+l*1.05,(q.z-.5)*.9*(1.-l*.4)+sin(uTime*1.7+q.w*30.)*.07*l);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.014+.014*q.w)*uPx/-m.z,1.,9.);vA=(1.-l)*uFire;vC=vec3(2.6,.85,.18);}`)
  const c = cabin.chimney
  const smoke = points(46, 5, { uFire: fire }, `uniform float uFire;void main(){float l=fract(q.x+uTime*.045);
      vec3 p=vec3(${c.x.toFixed(2)}+l*l*4.+sin(uTime*.3+q.y*20.)*l*.8,${c.y.toFixed(2)}+l*7.5,${c.z.toFixed(2)}+l*1.6+cos(uTime*.25+q.z*20.)*l*.8);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=(.6+l*3.2)*uPx/-m.z;vA=smoothstep(0.,.12,l)*(1.-l)*(.25+.75*min(uFire,1.));vC=mix(vec3(.11,.075,.055),vec3(.03,.045,.075),smoothstep(0.,.4,l));}`)
  // 星尘小径：从湖心圣诞树流向小屋门口的一条光河，细碎的光点绕着中线缓缓盘旋，飘到门前散开
  const river = points(1500, 6, { uTreeC: U.treeColor, uGlow: U.treeGlow, uPl: U.player }, `uniform vec3 uTreeC,uPl;uniform float uGlow;
    void main(){float l=fract(q.x+uTime*(.018+.012*q.y)),a=q.z*6.283+uTime*(.5+q.w*.7)+l*16.;
      float x=mix(4.4,17.4,l),w=.16+.5*pow(q.w,2.)+.55*smoothstep(.8,1.,l);
      vec3 p=vec3(x,1.55+2.6*pow(1.-l,2.2)+.3*sin(l*7.+.6)+sin(uTime*.4+l*9.)*.14,sin(x*.62+uTime*.12)*(1.1-.7*l)-1.*(1.-l));
      p+=vec3(cos(a)*.25,sin(a),cos(a))*w;vec3 d=p-uPl;float m=dot(d,d);p+=d*.35*exp(-m*1.6);
      vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float big=step(.965,fract(q.w*37.)),tw=.6+.4*sin(uTime*(2.+q.y*5.)+q.z*80.);
      gl_PointSize=clamp((.022+.03*q.y*q.y+.11*big)*uPx/max(-v.z,.3),1.6,26.);
      vA=smoothstep(0.,.08,l)*smoothstep(1.,.86,l)*tw*smoothstep(.35,1.4,-v.z)*uGlow*mix(1.,.55,big);
      vC=mix(mix(vec3(1.,.62,.22),uTreeC,.35),vec3(.75,.88,1.),step(.72,q.y))*mix(8.,4.,big);}`)
  // 篝火往上飘的火星
  const pit = points(120, 9, {}, `void main(){float l=fract(q.x+uTime*(.16+q.y*.2));
      vec3 p=vec3(${FIRE_PIT[0].toFixed(2)}+(q.z-.5)*.5*(1.-l)+sin(uTime*1.3+q.w*30.)*.28*l+l*l*.7,.5+l*(1.6+q.w*1.7),${FIRE_PIT[1].toFixed(2)}+(q.w-.5)*.5*(1.-l)+cos(uTime*1.1+q.z*30.)*.28*l);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.014+.018*q.w)*uPx/-m.z,1.,9.);vA=smoothstep(0.,.06,l)*pow(1.-l,1.3);vC=vec3(3.,1.05,.24);}`)
  // 烟囱里飞出的金色火星
  const sparks = points(90, 7, { uFire: fire }, `uniform float uFire;void main(){float l=fract(q.x+uTime*(.05+q.y*.05));
      vec3 p=vec3(${c.x.toFixed(2)}+l*l*3.4+sin(uTime*(.6+q.z)+q.y*30.)*l*1.3,${c.y.toFixed(2)}+l*(5.+q.w*3.),${c.z.toFixed(2)}+l*1.3+cos(uTime*(.5+q.w)+q.z*30.)*l*1.3);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.03+.035*q.w)*uPx/-m.z,1.,9.);vA=smoothstep(0.,.05,l)*pow(1.-l,1.4)*(.5+.5*sin(uTime*(5.+q.z*9.)+q.y*50.))*min(uFire,1.);vC=mix(vec3(2.6,.9,.2),vec3(1.8,1.3,.7),q.z);}`)
  // 落在月光柱里的浮尘：离开光柱就看不见
  const motes = points(420, 8, {}, `void main(){float k=step(.5,q.w);vec3 w=vec3(mix(20.6,24.3,k)+q.x*1.8,1.35+q.y*1.4,${H.z0.toFixed(1)});float t=fract(q.z+uTime*.006)*3.3;
      vec3 p=w+vec3(.52,-.5,.69)*t+vec3(sin(uTime*.23+q.x*40.),sin(uTime*.19+q.z*50.),cos(uTime*.21+q.y*40.))*.07;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.008+.01*fract(q.w*17.))*uPx/-m.z,1.,7.);vA=step(${(H.floor + 0.02).toFixed(2)},p.y)*smoothstep(.3,.6,t)*(.35+.65*pow(.5+.5*sin(uTime*.9+q.x*70.),2.));vC=vec3(.6,.8,1.15);}`)
  scene.add(snow, flies, dust, embers, smoke, river, sparks, pit, motes)

  // 魔法：一个爆点对应一组解析粒子，形状在 CPU 端算好
  const NB = 1100, pool = []
  const shape = (kind, r) => {
    const a = r() * 6.2832
    if (kind === 'heart') { const s = Math.pow(r(), 0.12), x = 16 * Math.sin(a) ** 3, y = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a); return [x / 16 * s, y / 16 * s + 0.1, (r() - 0.5) * 0.25] }
    if (kind === 'flake') { const k = Math.floor(r() * 6) * Math.PI / 3, t = r(); let x = 0, y = t; if (r() < 0.55) { const b = [0.4, 0.62, 0.82][Math.floor(r() * 3)], l = r() * (1.05 - b) * 0.75, s = r() < 0.5 ? -1 : 1; x = s * l * 0.86; y = b + l * 0.5 } return [x * Math.cos(k) - y * Math.sin(k), x * Math.sin(k) + y * Math.cos(k), (r() - 0.5) * 0.06] }
    if (kind === 'star') { const k = Math.floor(a / (Math.PI / 5)), q = a / (Math.PI / 5) - k, rr = n => (n % 2 ? 0.42 : 1), a0 = k * Math.PI / 5 + Math.PI / 2, a1 = a0 + Math.PI / 5, s = Math.pow(r(), 0.2); return [(Math.cos(a0) * rr(k) * (1 - q) + Math.cos(a1) * rr(k + 1) * q) * s, (Math.sin(a0) * rr(k) * (1 - q) + Math.sin(a1) * rr(k + 1) * q) * s, (r() - 0.5) * 0.12] }
    const u = r() * 2 - 1, s = Math.sqrt(1 - u * u), k = 0.75 + r() * 0.3; return [Math.cos(a) * s * k, u * k, Math.sin(a) * s * k]
  }
  for (let i = 0; i < 9; i++) {
    const g = new THREE.BufferGeometry(), r = rng(100 + i), q = new Float32Array(NB * 2); for (let k = 0; k < NB * 2; k++) q[k] = r()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NB * 3), 3)); g.setAttribute('q', new THREE.BufferAttribute(q, 2))
    const u = { uTime: U.time, uPx: U.pixel, uT0: { value: -99 }, uR: { value: 3 }, uLife: { value: 2.6 }, uG: { value: 0.35 }, uC1: { value: new THREE.Color() }, uC2: { value: new THREE.Color() }, uS: { value: 1 } }
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec2 q;uniform float uTime,uPx,uT0,uR,uLife,uG,uS;uniform vec3 uC1,uC2;varying vec3 vC;varying float vA;
      void main(){float t=(uTime-uT0)/uLife;if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;return;}
      float e=1.-exp(-4.6*t);vec3 p=position*uR*e*(.93+.1*q.x);p.y-=uG*uR*t*t*(.6+q.y*.8);p+=vec3(sin(q.x*50.+t*6.),0.,cos(q.y*50.+t*5.))*.05*uR*t;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.05+.07*q.y)*uS*(1.2-t*.7)*uPx/-m.z,1.,40.);
      float tw=.55+.45*sin(uTime*(14.+q.x*16.)+q.y*90.);vA=pow(1.-t,1.5)*mix(1.,tw,smoothstep(.2,.6,t));vC=mix(uC1,uC2,q.x)*(1.6+3.*exp(-t*9.));}`, fragmentShader: DOT }))
    m.frustumCulled = false; m.renderOrder = 6; m.visible = false; scene.add(m); pool.push({ m, u, r, end: -1 })
  }
  let bi = 0
  function burst(at, { kind = 'sphere', radius = 3, life = 2.6, gravity = 0.35, c1 = '#ffd27a', c2 = '#fff3d6', size = 1, delay = 0, face = null } = {}) {
    const b = pool[bi]; bi = (bi + 1) % pool.length
    const p = b.m.geometry.attributes.position
    for (let i = 0; i < NB; i++) { const s = shape(kind, b.r); p.setXYZ(i, s[0], s[1], s[2]) }
    p.needsUpdate = true; b.m.position.set(...at); b.m.rotation.y = face ?? 0
    b.u.uT0.value = U.time.value + delay; b.u.uR.value = radius; b.u.uLife.value = life; b.u.uG.value = gravity; b.u.uC1.value.set(c1); b.u.uC2.value.set(c2); b.u.uS.value = size
    b.m.visible = true; b.end = U.time.value + delay + life
  }
  // 烟花开在视线前方的夜空；在屋里施放时缩小，留在房间里
  function cast(spell, at, face = 0, indoor = false) {
    const [x, y, z] = at, k = indoor ? 0.24 : 1, ahead = indoor ? 1.3 : 9, bx = x - Math.sin(face) * ahead, bz = z - Math.cos(face) * ahead, rx = Math.cos(face), rz = -Math.sin(face)
    const near = o => burst([x, y + (indoor ? 0.2 : 0.6), z], { radius: indoor ? 0.7 : 1.5, life: 1.7, size: indoor ? 0.35 : 0.6, ...o })
    const up = (side, dy, back, o) => burst([bx + rx * side * k - Math.sin(face) * back * k, y + (indoor ? 0.35 + dy * 0.05 : dy), bz + rz * side * k - Math.cos(face) * back * k], { delay: 0.35, face, size: 1.7 * (indoor ? 0.3 : 1), life: 3.4, gravity: 0.22, ...o, radius: (o.radius || 3) * k })
    if (spell === 'snow') { near({ c1: '#9fd8ff', c2: '#ffffff' }); up(0, 4.6, 0, { kind: 'flake', radius: 4.2, c1: '#8fd0ff', c2: '#ffffff' }); up(6, 6, 4, { kind: 'flake', radius: 2.4, delay: 0.8, c1: '#bfe4ff', c2: '#ffffff' }) }
    else if (spell === 'hearth') { near({ c1: '#ff6a3c', c2: '#ffd08a' }); up(0, 4.2, 0, { kind: 'heart', radius: 3.6, c1: '#ff3a55', c2: '#ffb27a' }) }
    else if (spell === 'aurora') { near({ c1: '#39ffb0', c2: '#8f7bff' }); up(0, 5.5, 2, { radius: 5.5, life: 4.4, gravity: 0.1, c1: '#2dffa6', c2: '#a27bff' }) }
    else { near({}); up(0, 4.4, 0, { kind: 'star', radius: 3.4 }); up(-6.5, 6.4, 4, { radius: 3.2, delay: 0.7, c1: '#ff5f6e', c2: '#ffd9a0' }); up(6.5, 5.8, 3, { radius: 2.8, delay: 1.05, c1: '#58c8ff', c2: '#ffffff' }) }
  }

  // 提灯拖尾
  const TN = 240, tp = new Float32Array(TN * 3), td = new Float32Array(TN * 2).fill(-99), tg = new THREE.BufferGeometry()
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('d', new THREE.BufferAttribute(td, 2))
  const trail = new THREE.Points(tg, new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uPx: U.pixel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec2 d;uniform float uTime,uPx;varying vec3 vC;varying float vA;void main(){float t=(uTime-d.x)/2.2;vec3 p=position+vec3(sin(d.y*40.+uTime)*.12*t,-.28*t+.1*sin(d.y*70.),cos(d.y*50.+uTime)*.12*t);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;vA=t<0.||t>1.?0.:(1.-t)*(.5+.5*sin(uTime*11.+d.y*90.));gl_PointSize=clamp((.018+.03*d.y)*uPx/-m.z,1.,14.);vC=mix(vec3(1.7,.95,.35),vec3(1.4,1.3,1.1),d.y);}', fragmentShader: DOT }))
  trail.frustumCulled = false; trail.renderOrder = 5; scene.add(trail)
  let ti = 0, acc = 0
  // 飞鹿身后的星尘：金、白、冰蓝三色，边飘边散
  const CN = 3600, cp = new Float32Array(CN * 3), cd = new Float32Array(CN * 3).fill(-99), cg = new THREE.BufferGeometry(); let ci = 0
  cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('d', new THREE.BufferAttribute(cd, 3))
  const comet = new THREE.Points(cg, new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uPx: U.pixel }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec3 d;uniform float uTime,uPx;varying vec3 vC;varying float vA;void main(){
    float t=(uTime-d.x)/(1.6+2.6*d.y);if(t<0.||t>1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;vC=vec3(0.);return;}
    float a=d.z*6.283,s=1.-exp(-3.*t);vec3 p=position+vec3(cos(a),sin(a*3.)*.5,sin(a))*s*(.12+.5*d.y)+vec3(sin(uTime*.9+a)*.1,-.75*t*t*(.4+d.y),0.);
    vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float big=step(.93,fract(d.z*17.));
    gl_PointSize=clamp((.05+.06*d.y+.2*big)*(1.15-.6*t)*uPx/-m.z,1.6,34.);
    vA=pow(1.-t,1.4)*(.45+.55*sin(uTime*(9.+d.y*12.)+a*20.));float k=fract(d.z*7.);
    vC=(k<.55?vec3(1.,.66,.24):k<.8?vec3(1.,.95,.85):vec3(.45,.8,1.))*(1.1+2.4*exp(-t*7.))*mix(1.,.6,big);}`, fragmentShader: DOT }))
  comet.frustumCulled = false; comet.renderOrder = 5; comet.visible = false; scene.add(comet)
  let cometEnd = -1
  return {
    burst, cast, snowOn,
    comet(x, y, z, n, spread) {
      for (let i = 0; i < n; i++) { cp.set([x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, z + (Math.random() - 0.5) * spread], ci * 3); cd.set([U.time.value, Math.random(), Math.random()], ci * 3); ci = (ci + 1) % CN }
      cg.attributes.position.needsUpdate = cg.attributes.d.needsUpdate = true; comet.visible = true; cometEnd = U.time.value + 4.3
    }, setDensity(k) { snow.geometry.setDrawRange(0, Math.round(SNOW * k)); flies.geometry.setDrawRange(0, Math.round(370 * k)); river.geometry.setDrawRange(0, Math.round(1500 * (0.4 + 0.6 * k))) },
    emit(p, dt, speed) {
      acc += dt * (6 + speed * 22)
      while (acc > 1) { acc--; tp.set([p.x + (Math.random() - 0.5) * 0.14, p.y + (Math.random() - 0.5) * 0.18, p.z + (Math.random() - 0.5) * 0.14], ti * 3); td.set([U.time.value, Math.random()], ti * 2); ti = (ti + 1) % TN }
      tg.attributes.position.needsUpdate = tg.attributes.d.needsUpdate = true
    },
    tick(camera, inside, fireLevel) {
      cam.value.copy(camera.position); fire.value = fireLevel
      dust.visible = embers.visible = motes.visible = Math.hypot(camera.position.x - 24, camera.position.z) < 14
      if (comet.visible && U.time.value > cometEnd) comet.visible = false
      for (const b of pool) if (b.m.visible && U.time.value > b.end) b.m.visible = false
    }
  }
}
