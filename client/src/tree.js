// 粒子圣诞树：带积霜的云杉枝叶、金色灯带、玻璃彩球、八芒星。松枝花环和壁炉挂饰共用同一套针叶
import * as THREE from '../vendor/three.bundle.js'
import { U, SCAN, rng, hash, glowSprite, canvasTex, smooth } from './core.js'

export const HUES = [
  { name: '香槟金', a: '#ffb84d', b: '#ffe2a8' },
  { name: '玫瑰酒红', a: '#ff3d5e', b: '#ffb48a' },
  { name: '冰川蓝', a: '#4fb4ff', b: '#e2f4ff' },
  { name: '极光翠', a: '#2dffa6', b: '#b6ffdc' },
  { name: '星云紫', a: '#a86bff', b: '#ffb3ea' },
  { name: '缤纷彩灯', a: '#ffb84d', b: '#ffffff', rainbow: true }
]
export const MODES = [['twinkle', '星星点点'], ['breath', '缓缓呼吸'], ['wave', '流光环绕'], ['steady', '静静长明']]

const PULSE = /* glsl */`
uniform float uTime,uForm,uH,uRain,uGain;uniform int uMode;uniform vec3 uA,uB;
float pulse(float ph,float h){
  if(uMode==0)return .35+.95*pow(.5+.5*sin(uTime*(1.1+ph*2.3)+ph*61.),2.2);
  if(uMode==1)return .3+.85*(.5+.5*sin(uTime*1.25));
  if(uMode==2)return .18+1.4*pow(.5+.5*sin(h*13.-uTime*2.6),4.);
  return .95;}
vec3 lampColor(float ph){
  if(uRain>.5){vec3 k=.5+.5*cos(6.283*(floor(ph*6.)/6.+vec3(0.,.33,.67)));return k*k*1.25+.05;}
  return mix(uA,uB,step(.62,fract(ph*7.3)));}
// 成形动画：粒子先在冰面上旋成星云，再盘旋升起落到枝头
vec3 form(vec3 p,float rnd,out float k){
  float h=clamp(p.y/uH,0.,1.);
  k=smoothstep(0.,1.,clamp((uForm*1.55-h*.62-rnd*.3)/.6,0.,1.));
  if(k>=1.)return p;
  float a=atan(p.z,p.x)+(1.-k)*(3.5+rnd*4.)+uTime*.25*(1.-k);
  float r=mix((.35+fract(rnd*17.)*.85)*uH*.62,length(p.xz),k);
  float y=mix(uH*(.02+.05*fract(rnd*31.)),p.y,k*k)+sin(k*3.14159)*uH*.12*fract(rnd*7.);
  return vec3(cos(a)*r,y,sin(a)*r);}
`

function sharedUniforms(H) {
  return { uTime: U.time, uForm: { value: 1 }, uH: { value: H }, uRain: { value: 0 }, uMode: { value: 0 }, uGain: { value: 1 }, uPx: U.pixel, uA: { value: new THREE.Color(HUES[0].a) }, uB: { value: new THREE.Color(HUES[0].b) } }
}
// 一枝云杉：主梗带侧枝，针叶有粗细明暗。R 明暗，G 积霜，A 形状
let twigTexture = null
function twigTex() {
  if (twigTexture) return twigTexture
  const S = 1024, r = rng(29), c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.lineCap = 'round'
  const shoot = (x, y, a, len, thick, needle) => {
    const n = Math.round(len / 3), at = t => [x + Math.cos(a) * len * t, y + Math.sin(a) * len * t + t * t * len * 0.05]
    g.strokeStyle = 'rgb(70,0,0)'; g.lineWidth = thick; g.beginPath(); g.moveTo(x, y); g.lineTo(...at(1)); g.stroke()
    for (let layer = 0; layer < 3; layer++) for (let i = 0; i < n; i++) {
      const t = (i + r()) / n, [px, py] = at(t), s = r() < 0.5 ? -1 : 1, b = a + s * ((layer === 2 ? 0.25 : 0.55) + r() * 0.45), l = needle * (1.08 - t * 0.45) * (0.75 + r() * 0.4), v = [55, 105, 165][layer] + r() * 70, q = r() < 0.2 ? 120 + r() * 135 : 0
      g.strokeStyle = `rgb(${v | 0},${q | 0},0)`; g.lineWidth = 2.2 + r() * 1.5; g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + Math.cos(b) * l * 0.55, py + Math.sin(b) * l * 0.55, px + Math.cos(b - s * 0.22) * l, py + Math.sin(b - s * 0.22) * l); g.stroke()
    }
  }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const y = 950 - i * 92 - r() * 45, l = (1 - i / 10.5) * 450 * (0.7 + r() * 0.42); shoot(S / 2, y, -Math.PI / 2 + s * (0.62 + r() * 0.4), l, 6, 40) }
  shoot(S / 2, 1016, -Math.PI / 2, 950, 11, 44)
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.premultiplyAlpha = false
  return twigTexture = t
}
function sprigMaterial(uni) {
  return new THREE.ShaderMaterial({
    uniforms: { ...uni, uTwig: { value: twigTex() } }, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: `attribute vec3 ctr,col;attribute vec3 dat;varying vec3 vC,vG;varying vec2 vUv;varying float vF;${PULSE}
    void main(){float k;vec3 c=form(ctr,dat.x,k),o=position-ctr;vUv=uv;
      float r=length(ctr.xz);c.xz+=vec2(sin(uTime*.9+ctr.y*1.7+dat.x*2.),cos(uTime*.7+ctr.y*1.3))*.006*r;
      o.y+=sin(uTime*1.1+dat.x*40.)*.02*uv.y*length(o);
      float ph=floor(dat.x*40.)/40.;
      vC=col*(1.+(1.-k)*2.5);vG=lampColor(ph)*dat.y*pulse(ph,ctr.y/uH)*uGain*k;vF=dat.z;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(c+o*mix(.3,1.,k),1.);}`,
    fragmentShader: `uniform sampler2D uTwig;varying vec3 vC,vG;varying vec2 vUv;varying float vF;
    void main(){vec4 t=texture2D(uTwig,vUv);vec2 d=fwidth(vUv)*1024.;
      float a=t.a*(1.+.28*max(0.,log2(max(d.x,d.y)))),w=max(fwidth(a),.001);a=clamp((a-.42)/w+.5,0.,1.);if(a<.4)discard;
      vec3 c=vC*(.06+1.75*t.r*t.r)*(.3+.85*vUv.y);c+=(vec3(.17,.21,.28)+vG*.35)*t.g*t.g*vF*(.4+1.3*vUv.y);
      c+=vG*(.1+t.r*.75);gl_FragColor=vec4(c,a);}`
  })
}
function lampMaterial(uni) {
  return new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 dat;uniform float uPx;varying vec3 vC;${PULSE}
    void main(){float k;vec3 p=form(position,dat.x,k);float h=position.y/uH;
      float u=pulse(dat.x,h);vec3 c=dat.z>.5?vec3(.75,.95,1.)*(.3+1.3*pow(.5+.5*sin(uTime*(1.5+dat.x*3.)+dat.x*90.),6.)):lampColor(dat.x);
      vC=c*u*uGain*mix(1.4,2.1,step(dat.y,.09));
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;
      gl_PointSize=clamp(dat.y*(.75+.4*u)*uPx/-m.z,1.2,90.);}`,
    fragmentShader: `varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;
      float a=pow(max(1.-d,0.),2.4)*.55+smoothstep(.34,.16,d);gl_FragColor=vec4(mix(vC,vec3(1.6),smoothstep(.26,.05,d)*.55)*a,1.);}`
  })
}

const vA = new THREE.Vector3(), vS = new THREE.Vector3(), vN = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0)
class Builder {
  constructor(seed) { this.r = rng(seed); this.pos = []; this.ctr = []; this.uv = []; this.col = []; this.dat = []; this.lp = []; this.ld = [] }
  // 一片沿主梗对折的枝叶，两侧微微下垂；roll 为绕主梗的转角
  sprig(x, y, z, dx, dy, dz, len, wid, roll, bright, glow, frost) {
    vA.set(dx, dy, dz).normalize(); vS.crossVectors(vA, UP); if (vS.lengthSq() < 1e-4) vS.set(1, 0, 0); vS.normalize(); vN.crossVectors(vS, vA)
    const c = Math.cos(roll), s = Math.sin(roll), sx = vS.x * c + vN.x * s, sy = vS.y * c + vN.y * s, sz = vS.z * c + vN.z * s, nx = vN.x * c - vS.x * s, ny = vN.y * c - vS.y * s, nz = vN.z * c - vS.z * s
    const rnd = this.r(), j = (0.75 + this.r() * 0.5) * (0.8 + 0.3 * Math.abs(ny)), warm = this.r() * 0.02, col = [(0.012 + (0.055 + warm) * bright) * j, (0.026 + 0.125 * bright) * j, (0.016 + 0.05 * bright) * j]
    for (const t of [0, 1]) for (const q of [-1, 0, 1]) {
      const w = wid * 0.5 * q, d = -wid * 0.2 * Math.abs(q) - len * 0.06 * t
      this.pos.push(x + vA.x * len * t + sx * w + nx * d, y + vA.y * len * t + sy * w + ny * d, z + vA.z * len * t + sz * w + nz * d)
      this.ctr.push(x, y, z); this.uv.push(0.5 + q * 0.5, t); this.col.push(...col); this.dat.push(rnd, glow, frost)
    }
  }
  lamp(x, y, z, size, sparkle = 0) { this.lp.push(x, y, z); this.ld.push(this.r(), size, sparkle) }
  // 打乱顺序，之后只画前面一部分也能均匀变稀
  shuffle(A, parts) {
    const r = rng(17), idx = Array.from({ length: A }, (_, i) => i); for (let i = A - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]] }
    return parts.map(([a, k]) => { const o = new Float32Array(a.length); idx.forEach((s, i) => { for (let q = 0; q < k; q++) o[i * k + q] = a[s * k + q] }); return o })
  }
  build(uni) {
    const n = this.pos.length / 18; [this.pos, this.ctr, this.uv, this.col, this.dat] = this.shuffle(n, [[this.pos, 18], [this.ctr, 18], [this.uv, 12], [this.col, 18], [this.dat, 18]])
    const g = new THREE.BufferGeometry(), l = new THREE.BufferGeometry(), G = new THREE.Group(), I = new Uint32Array(n * 12)
    for (let i = 0; i < n; i++) I.set([0, 1, 3, 1, 4, 3, 1, 2, 4, 2, 5, 4].map(k => k + i * 6), i * 12)
    for (const [k, a, d] of [['position', this.pos, 3], ['ctr', this.ctr, 3], ['uv', this.uv, 2], ['col', this.col, 3], ['dat', this.dat, 3]]) g.setAttribute(k, new THREE.BufferAttribute(a, d))
    g.setIndex(new THREE.BufferAttribute(I, 1))
    l.setAttribute('position', new THREE.Float32BufferAttribute(this.lp, 3))
    l.setAttribute('dat', new THREE.Float32BufferAttribute(this.ld, 3))
    const a = new THREE.Mesh(g, sprigMaterial(uni)), b = new THREE.Points(l, lampMaterial(uni))
    a.frustumCulled = b.frustumCulled = false
    b.renderOrder = 3
    G.add(a, b); G.setDensity = k => g.setDrawRange(0, Math.round(n * k) * 12)
    return G
  }
}

function starGeometry() {
  // 立体八芒星，长短芒交替
  const P = [], C = 16, pts = []
  for (let i = 0; i < C; i++) {
    const a = i / C * Math.PI * 2 + Math.PI / 2
    const r = i % 2 ? 0.2 : (i % 4 === 0 ? 1 : 0.52)
    pts.push([Math.cos(a) * r * (i % 8 === 4 ? 0.8 : 1), Math.sin(a) * r])
  }
  for (let i = 0; i < C; i++) {
    const [x, y] = pts[i], [u, v] = pts[(i + 1) % C]
    P.push(0, 0, 0.2, x, y, 0, u, v, 0, 0, 0, -0.2, u, v, 0, x, y, 0)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals()
  return g
}
export const flareTex = canvasTex(256, 256, (g, w) => {
  const c = w / 2
  g.globalCompositeOperation = 'lighter'
  const rg = g.createRadialGradient(c, c, 0, c, c, c); rg.addColorStop(0, 'rgba(255,255,255,.85)'); rg.addColorStop(0.14, 'rgba(255,255,255,.28)'); rg.addColorStop(0.5, 'rgba(255,255,255,.05)'); rg.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = rg; g.fillRect(0, 0, w, w)
  for (let i = 0; i < 8; i++) {
    g.save(); g.translate(c, c); g.rotate(i * Math.PI / 4)
    const L = i % 2 ? c * 0.5 : c, lg = g.createLinearGradient(0, 0, L, 0)
    lg.addColorStop(0, 'rgba(255,255,255,.8)'); lg.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = lg; g.beginPath(); g.moveTo(0, -3); g.lineTo(L, 0); g.lineTo(0, 3); g.fill(); g.restore()
  }
})

export function createStar(size) {
  const g = new THREE.Group()
  const m = new THREE.Mesh(starGeometry(), new THREE.MeshStandardMaterial({ color: 0xffc15a, emissive: 0xff9a2a, emissiveIntensity: 1.7, metalness: 0.7, roughness: 0.25 }))
  m.scale.setScalar(size)
  const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, color: new THREE.Color(1.5, 0.95, 0.42), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }))
  f.scale.setScalar(size * 5.5); f.renderOrder = 4
  g.add(m, f)
  g.tick = t => { m.rotation.y = t * 0.5; f.scale.setScalar(size * (5.4 + Math.sin(t * 1.7) * 0.5)); f.material.rotation = Math.sin(t * 0.21) * 0.1 }
  g.flare = f
  return g
}

const radiusAt = (h, R) => R * Math.pow(1 - h, 0.86) * (0.9 + 0.1 * Math.cos(h * 58)) + 0.05 * R * (1 - h)

export function createTree({ H = 15, R = 5, density = 1, seed = 3, env = null, baubles = 130, dust = 1500 }) {
  const uni = sharedUniforms(H), B = new Builder(seed), r = B.r, S = H / 15
  const turns = 8.5, G = h => Math.pow(h, 0.82)
  const glowAt = (h, az, k) => {
    const ph = turns * G(h) - az / 6.2832, d = Math.abs(ph - Math.round(ph))
    return Math.exp(-(d * d) * 62) * smooth(0.55, 1, k)
  }
  const nb = Math.round(330 * Math.sqrt(density)), per = density / Math.sqrt(density)
  for (let i = 0; i < nb; i++) {
    const t = (i + r()) / nb, h = 0.045 + 0.945 * (1 - Math.pow(1 - t, 0.62)), az = i * 2.39996 + r() * 0.35
    const L = radiusAt(h, R) * (0.84 + r() * 0.26), y0 = h * H + L * 0.1
    const ca = Math.cos(az), sa = Math.sin(az)
    const at = s => [ca * L * s, y0 + L * (0.1 * s - 0.42 * s * s + 0.16 * s * s * s * s), sa * L * s]
    const nt = Math.max(6, Math.round((8 + 13 * L / R) * per))
    for (let j = 0; j < nt; j++) {
      const s = 0.16 + 0.84 * Math.pow((j + r()) / nt, 0.72), side = j % 2 ? 1 : -1
      const [bx, by, bz] = at(s), tl = Math.min(L * 0.42 * (1.12 - s * 0.72), 1.25 * S) * (0.7 + r() * 0.5)
      const ta = az + side * (0.55 + r() * 0.4), dx = Math.cos(ta), dz = Math.sin(ta), dr = -0.18 - r() * 0.22
      const q = Math.hypot(bx, bz) / Math.max(L, 0.01), hh = by / H, br = Math.pow(Math.min(q + 0.12, 1.1), 2.2) * (0.5 + r() * 0.65)
      B.sprig(bx, by, bz, dx, dr + 0.12, dz, tl * 1.15, tl * 0.92, (r() - 0.5) * 1.9, br, glowAt(hh, Math.atan2(bz, bx), q) * (0.2 + r() * 0.35), r() < 0.45 ? 0.25 + r() * 0.75 : 0)
    }
    // 枝梢
    const [ex, ey, ez] = at(0.82), el = Math.max(L * 0.3, 0.16 * S)
    for (const o of [-0.5, 0.5]) B.sprig(ex, ey, ez, ca, -0.05, sa, el, el * 0.85, o + (r() - 0.5) * 0.4, 0.75 + r() * 0.4, 0.05, 0.4 + r() * 0.6)
  }
  // 灯带：密集小灯串 + 大灯泡
  const nl = Math.round(1800 * Math.max(density, 0.25))
  for (let i = 0; i < nl; i++) {
    const h = Math.pow((i + 0.5) / nl, 1.35) * 0.955 + 0.012, a = turns * G(h) * 6.2832
    const rr = radiusAt(h, R) * (0.99 + 0.05 * Math.sin(a * 3)) + (r() - 0.5) * 0.12 * S
    B.lamp(Math.cos(a) * rr, h * H + 0.02 * H * (1 - h) - Math.abs(Math.sin(a * 2.5)) * 0.18 * S + (r() - 0.5) * 0.08 * S, Math.sin(a) * rr, (i % 9 === 0 ? 0.2 : 0.06) * Math.max(S, 0.3))
  }
  for (let i = 0; i < 1700 * density; i++) {
    const h = 1 - Math.pow(1 - r(), 0.6), a = r() * 6.283, rr = radiusAt(h, R) * (0.8 + r() * 0.28)
    B.lamp(Math.cos(a) * rr, h * H * 0.97 + 0.1, Math.sin(a) * rr, (0.035 + r() * 0.05) * Math.max(S, 0.35), r() < 0.6 ? 1 : 0)
  }
  const root = new THREE.Group()
  const parts = B.build(uni); root.add(parts)
  // 树芯挡住背面，避免穿透发灰
  const core = new THREE.Mesh(new THREE.ConeGeometry(R * 0.55, H * 0.86, 28, 1, true).translate(0, H * 0.5, 0), new THREE.MeshBasicMaterial({ color: 0x03120f, fog: false }))
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * S, 0.3 * S, H * 0.16, 12).translate(0, H * 0.06, 0), new THREE.MeshStandardMaterial({ color: 0x9a8f86, roughness: 0.95, map: SCAN.bark, normalMap: SCAN.barkN }))
  root.add(core, trunk)

  const cols = ['#c3122c', '#d98c22', '#8fc4d4', '#e8c46c', '#c3122c', '#dff2f7', '#0e6a58']
  const mat = new THREE.MeshStandardMaterial({ metalness: 0.92, roughness: 0.13, envMap: env, envMapIntensity: 1.5 })
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 22, 14), mat, baubles), o = new THREE.Object3D(), c = new THREE.Color(), bd = []
  for (let i = 0; i < baubles; i++) {
    const h = 0.03 + 0.9 * (1 - Math.pow(1 - (i + r()) / baubles, 0.6)), a = i * 2.39996 * 1.7 + r(), rr = radiusAt(h, R) * 0.985
    bd.push([Math.cos(a) * rr, h * H - 0.1 * S, Math.sin(a) * rr, (0.13 + r() * 0.1) * S * (1.12 - h * 0.4), r()])
    bm.setColorAt(i, c.set(cols[Math.floor(r() * cols.length)]))
  }
  bm.frustumCulled = false
  root.add(bm)
  let lastForm = -1
  const placeBaubles = f => {
    if (f === lastForm) return
    lastForm = f
    for (let i = 0; i < baubles; i++) {
      const [x, y, z, s, q] = bd[i], k = smooth(0.62 + 0.25 * y / H + q * 0.05, 0.78 + 0.25 * y / H, f)
      o.position.set(x, y, z); o.scale.setScalar(Math.max(0.0001, s * k)); o.updateMatrix(); bm.setMatrixAt(i, o.matrix)
    }
    bm.instanceMatrix.needsUpdate = true
  }

  const star = createStar(0.92 * Math.max(S, 0.24) * (S < 0.5 ? 0.8 : 1))
  star.position.y = H * 1.005 + 0.35 * S
  root.add(star)

  // 环绕上升的金粉
  if (dust) {
    const p = new Float32Array(dust * 3), d = new Float32Array(dust * 3)
    for (let i = 0; i < dust; i++) d.set([r(), r(), r()], i * 3)
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('dat', new THREE.BufferAttribute(d, 3))
    const m = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: { ...uni, uR: { value: R } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 dat;uniform float uPx,uR;varying vec3 vC;${PULSE}
      void main(){float l=fract(dat.x+uTime*(.012+dat.y*.02));
        float strand=floor(dat.z*3.)/3.;
        float a=l*15.+strand*6.283+(dat.y-.5)*.9;float rr=uR*(1.-l*.93)*(1.12+.35*dat.y*dat.y)+sin(uTime*.4+dat.x*40.)*.05*uR;
        vec3 p=vec3(cos(a)*rr,l*uH*1.04,sin(a)*rr);
        float tw=pow(.5+.5*sin(uTime*(1.+dat.y*3.)+dat.x*77.),3.);
        vC=mix(uB,vec3(.75,.92,1.),step(.7,dat.y))*(.2+2.6*tw)*sin(l*3.1416)*smoothstep(.75,1.,uForm);
        vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp((.03+.06*dat.z*dat.z)*max(uH/15.,.3)*uPx/-m.z,1.,24.);}`,
      fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*pow(max(1.-d,0.),2.),1.);}'
    }))
    m.frustumCulled = false; m.renderOrder = 3
    root.add(m)
  }

  // 心愿彩球
  const wishes = new THREE.Group(); root.add(wishes)
  function label(o2) {
    const t = canvasTex(512, 128, (g, w, h) => {
      g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.9)'; g.shadowBlur = 12
      g.fillStyle = '#fff3d6'; g.font = '40px "XiaoWei","Songti SC",serif'; g.fillText(o2.text.slice(0, 12) + (o2.text.length > 12 ? '…' : ''), w / 2, 54)
      g.fillStyle = 'rgba(255,226,170,.8)'; g.font = '25px "XiaoWei","Songti SC",serif'; g.fillText(o2.authorName || '', w / 2, 96)
    })
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false }))
    s.scale.set(2.3, 0.575, 1); return s
  }
  const wishGeo = new THREE.SphereGeometry(0.2, 32, 24)
  function setWishes(list, withLabels) {
    for (const c2 of wishes.children) c2.traverse(n => { if (n.isSprite && n.userData.own) { n.material.map.dispose(); n.material.dispose() } })
    wishes.clear()
    list.forEach((w, i) => {
      const hh = hash(w.id || w.text), h = withLabels ? 0.07 + (hh % 1000) / 1000 * 0.3 : 0.1 + (hh % 1000) / 1000 * 0.6
      const a = (i * 2.39996 + (hh >>> 12) % 100 / 160) + 0.2, rr = radiusAt(h, R) * 1.05, g = new THREE.Group()
      g.position.set(Math.cos(a) * rr, h * H, Math.sin(a) * rr)
      const ball = new THREE.Mesh(wishGeo, new THREE.MeshStandardMaterial({ color: w.color, emissive: w.color, emissiveIntensity: 0.55, metalness: 0.35, roughness: 0.08, envMap: env, envMapIntensity: 1.6 }))
      ball.scale.setScalar(Math.max(S, 0.32))
      g.add(ball, glowSprite(w.color, 1.5 * Math.max(S, 0.25), 0.7))
      if (withLabels) { const s = label(w); s.userData.own = true; s.position.set(Math.cos(a) * 0.5, 0.62, Math.sin(a) * 0.5); s.renderOrder = 6; g.add(s); g.userData.label = s }
      wishes.add(g)
    })
  }

  const api = {
    setDensity: parts.setDensity, group: root, star, wishes, H, R, uni, setWishes,
    setForm(f) { uni.uForm.value = f; placeBaubles(f); core.visible = f > 0.93; trunk.visible = f > 0.6; const s = smooth(0.94, 1.04, f); star.visible = s > 0.01; star.scale.setScalar(Math.max(s, 0.001)); wishes.visible = f > 0.95 },
    setLights(hue, mode) {
      const q = HUES[hue] || HUES[0]
      uni.uA.value.set(q.a); uni.uB.value.set(q.b); uni.uRain.value = q.rainbow ? 1 : 0
      uni.uMode.value = Math.max(0, MODES.findIndex(m => m[0] === mode))
    },
    level(t) { const m = uni.uMode.value; return m === 1 ? 0.45 + 0.7 * (0.5 + 0.5 * Math.sin(t * 1.25)) : m === 0 ? 0.92 + 0.06 * Math.sin(t * 3.1) : 1 },
    tick(t) { star.tick(t) }
  }
  api.setForm(1)
  return api
}

// 沿曲线生长的松枝，做花环、壁炉挂饰、门廊装饰
export function createGarland(curve, { thick = 0.16, needles = 2600, lamps = 40, seed = 9, sprigs = 0 } = {}) {
  const uni = sharedUniforms(100), B = new Builder(seed), r = B.r, p = new THREE.Vector3(), d = new THREE.Vector3()
  const tan = new THREE.Vector3(), count = Math.round(needles / 11)
  for (let i = 0; i < count; i++) {
    const t = r(); curve.getPointAt(t, p); curve.getTangentAt(t, tan).multiplyScalar(r() < 0.5 ? -0.75 : 0.75)
    d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); const len = thick * (1.25 + r() * 0.7)
    B.sprig(p.x + d.x * thick * 0.15, p.y + d.y * thick * 0.15, p.z + d.z * thick * 0.15, d.x + tan.x, d.y + tan.y, d.z + tan.z, len, len * 0.85, r() * 6.28, 0.3 + r() * 0.6, Math.max(0, r() - 0.75) * 0.8, r() < 0.3 ? r() * 0.8 : 0)
  }
  for (let i = 0; i < lamps; i++) {
    curve.getPointAt((i + 0.5) / lamps, p); d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
    B.lamp(p.x + d.x * thick, p.y + d.y * thick, p.z + d.z * thick, 0.06 + r() * 0.03)
  }
  const g = B.build(uni)
  if (sprigs) {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(thick * 0.17, 14, 10), new THREE.MeshStandardMaterial({ color: 0xb00f22, roughness: 0.22, emissive: 0x300004 }), sprigs), o = new THREE.Object3D()
    for (let i = 0; i < sprigs; i++) { curve.getPointAt(r(), p); d.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); o.position.copy(p).addScaledVector(d, thick * 0.9); o.updateMatrix(); m.setMatrixAt(i, o.matrix) }
    g.add(m)
  }
  g.setLights = (hue, mode) => { const q = HUES[hue] || HUES[0]; uni.uA.value.set(q.a); uni.uB.value.set(q.b); uni.uRain.value = q.rainbow ? 1 : 0; uni.uMode.value = Math.max(0, MODES.findIndex(m => m[0] === mode)) }
  return g
}
