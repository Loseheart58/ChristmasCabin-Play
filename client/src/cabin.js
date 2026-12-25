// 雪松小屋：原木墙、积雪屋顶、门廊，以及壁炉、沙发、书架等室内陈设
import * as THREE from '../vendor/three.bundle.js'
import { U, NOISE, SCAN, rng, glowSprite, canvasTex, TEX, damp, mergeStatic, matte, aged, noise2, clamp, weld } from './core.js'
import { HOUSE as H, LAMPS, groundHeight } from './land.js'
import { createDecor } from './decor.js'
import { loadProps, createProps } from './props.js'
import { LIT } from './light.js'
import { createGarland, createStar } from './tree.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)

export function loadMaterials(env) {
  const L = new THREE.TextureLoader()
  const tex = (n, srgb, rx = 1, ry = 1) => {
    const t = L.load(`textures/${n}.jpg`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  const inner = o => new THREE.MeshStandardMaterial({ envMap: env.room, envMapIntensity: 0.62, ...o })
  const cloth = (color, o = {}) => aged(new THREE.MeshPhysicalMaterial({ color, roughness: 0.94, sheen: 0.28, sheenRoughness: 0.42, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), 0.4), envMap: env.room, envMapIntensity: 0.5, normalMap: weave, normalScale: new THREE.Vector2(0.55, 0.55), ...o }), 3.4, 0.55, 0.2)
  const weave = canvasTex(128, 128, (g, w) => {
    const d = g.createImageData(w, w)
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, a = Math.sin(x * Math.PI / 4), b = Math.sin(y * Math.PI / 4), k = ((x >> 3) + (y >> 3)) & 1
      d.data[i] = 128 + (k ? a * 50 : 0) + (Math.random() - 0.5) * 30; d.data[i + 1] = 128 + (k ? 0 : b * 50) + (Math.random() - 0.5) * 30; d.data[i + 2] = 235; d.data[i + 3] = 255
    }
    g.putImageData(d, 0, 0)
  }, false)
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping; weave.repeat.set(9, 9)
  const fleece = tex('fleece', true, 1.6, 1.6)
  const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b)
  const wood = { map: tex('timber', true), normalMap: tex('timber_nor', false), normalScale: new THREE.Vector2(1, 1) }, stone = { map: tex('stone', true, 0.52, 0.52), normalMap: tex('stone_nor', false, 0.52, 0.52), normalScale: new THREE.Vector2(1.5, 1.5) }
  const m = {
    logOut: matte([0.03, 0.055, 0.12], { ...wood, color: rgb(0.95, 0.74, 0.56), vertexColors: true }),
    chinkOut: matte([0.03, 0.055, 0.12], { color: 0x8f877b, vertexColors: true, normalMap: wood.normalMap }), chinkIn: matte([0.2, 0.125, 0.075], { color: 0xa8977c, vertexColors: true, normalMap: wood.normalMap }),
    logIn: matte([0.2, 0.125, 0.075], { ...wood, color: rgb(1.8, 1.36, 0.94), vertexColors: true }),
    beam: inner({ ...wood, color: rgb(0.86, 0.64, 0.46), roughness: 0.72 }),
    beamOut: matte([0.03, 0.055, 0.12], { ...wood, color: rgb(0.62, 0.5, 0.4) }),
    wood: inner({ ...wood, normalScale: new THREE.Vector2(0.6, 0.6), color: rgb(1.0, 0.7, 0.45), roughness: 0.5 }),
    floor: inner({ map: tex('planks', true, 4.75, 4.2), normalMap: tex('planks_nor', false, 4.75, 4.2), normalScale: new THREE.Vector2(0.8, 0.8), color: rgb(1.35, 1.1, 0.86), roughness: 0.5, envMapIntensity: 0.75 }),
    deck: matte([0.03, 0.055, 0.12], { map: tex('planks', true, 1.15, 4.4), normalMap: tex('planks_nor', false, 1.15, 4.4), color: rgb(1, 0.86, 0.72) }),
    ceil: matte([0.17, 0.085, 0.045], { map: tex('boards', true, 5.4, 2.8), normalMap: tex('boards_nor', false, 5.4, 2.8), color: rgb(1.7, 1.32, 0.98), side: THREE.DoubleSide }),
    brick: matte([0.17, 0.085, 0.045], { ...stone, color: rgb(0.92, 0.82, 0.7) }),
    brickOut: matte([0.03, 0.055, 0.12], { ...stone, color: rgb(0.72, 0.72, 0.74) }),
    bark: matte([0.1, 0.09, 0.08], { map: SCAN.bark, normalMap: SCAN.barkN, color: 0xcabfb2, vertexColors: true }),
    cut: matte([0.07, 0.065, 0.06], { map: ringTex(), color: 0x8a7358 }),
    oldWood: matte([0.1, 0.09, 0.08], { ...wood, color: rgb(1, 0.82, 0.64) }),
    plaid: cloth('#ffffff', { map: plaidTex(), side: THREE.DoubleSide }),
    sootStone: matte([0.17, 0.085, 0.045], { ...stone, color: rgb(0.2, 0.165, 0.14) }),
    soot: new THREE.MeshStandardMaterial({ color: 0x120c0a, roughness: 1 }),
    brass: inner({ color: 0xd9a550, metalness: 1, roughness: 0.24, envMapIntensity: 1.2 }),
    iron: inner({ color: 0x1b1a1c, metalness: 0.8, roughness: 0.45 }),
    porcelain: inner({ color: 0xfaf4e8, roughness: 0.18 }),
    green: cloth('#16291f'), wine: cloth('#4a1319'), cream: cloth('#d8cab2', { map: fleece, normalMap: tex('fleece_nor', false, 1.6, 1.6), normalScale: new THREE.Vector2(1.2, 1.2) }), gold: cloth('#7d5a2c'),
    inner, cloth, tex
  }
  return m
}

// 一根真的原木：两头粗细不同，略弯，有树节和削痕，每根深浅不一
export function trunk(len, radius, r = Math.random, tone = 0.3, seg = 14) {
  const g = new THREE.CylinderGeometry(radius, radius, len, seg, Math.max(2, Math.ceil(len / 0.28)), false), p = g.attributes.position, uv = g.attributes.uv, n = p.count, col = new Float32Array(n * 3)
  const off = r() * 9, roll = r(), taper = (r() - 0.5) * 0.1, bend = (r() - 0.5) * 0.018, ph = r() * 6.28, c = 1 - tone * 0.5 + (r() - 0.5) * tone * 1.6, warm = 1 + (r() - 0.5) * 0.16, knots = Array.from({ length: Math.ceil(len * 0.7) }, () => [(r() - 0.5) * len, r() * 6.28, 0.4 + r() * 0.6])
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x); let k = 1 + taper * y / len + (noise2(y * 1.7 + off, Math.cos(a) * 1.3 + 4) - 0.5) * 0.11 + (noise2(y * 6 + off, Math.cos(a + 1) * 2.2 + 9) - 0.5) * 0.05
    for (const [ky, ka, s] of knots) { const da = Math.atan2(Math.sin(a - ka), Math.cos(a - ka)); k += 0.07 * s * Math.exp(-((y - ky) ** 2) * 160 - da * da * 9) }
    p.setX(i, x * k + Math.sin(y * 1.1 + ph) * bend); p.setZ(i, z * k + Math.cos(y * 0.9 + ph) * bend)
    const v = c * (0.9 + 0.2 * noise2(y * 2 + off, a)); col.set([v * warm, v, v / warm], i * 3)
    uv.setXY(i, uv.getY(i) * len * 0.5 + off, uv.getX(i) * radius * 3.2 + roll)
  }
  g.computeVertexNormals(); const N = g.attributes.normal, S = seg + 1, rows = Math.round((n - (seg * 2 + 2) * 2 + 0) / S)
  for (let j = 0; j < rows; j++) { const a = j * S, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l) }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g
}

// 逐根原木砌墙，遇到门窗断开。axis：墙沿哪个轴延伸
function logWall({ axis, at, a, b, y0, eave, ridge, holes, radius, gable, seed, tone = 0.3, chink = 0 }) {
  at += chink
  const geos = [], r = rng(seed), step = 0.3
  const top = gable ? ridge - 0.12 : eave
  for (let y = y0 + step / 2; y < top; y += step) {
    let lo = a, hi = b
    if (y > eave - 0.05 && gable) { const k = 1 - (y + 0.1 - eave) / (ridge - eave), mid = (a + b) / 2, half = (b - a) / 2; lo = mid - half * k - 0.32; hi = mid + half * k + 0.32 }
    if (hi - lo < 0.3) continue
    let segs = [[lo, hi]]
    for (const h of holes) if (y + step * 0.42 > h.y0 && y - step * 0.42 < h.y1) segs = segs.flatMap(([p, q]) => h.b <= p || h.a >= q ? [[p, q]] : [[p, h.a], [h.b, q]].filter(([m, n]) => n - m > 0.04))
    for (const [p, q] of segs) {
      const g = trunk(q - p, radius * (0.95 + r() * 0.1), r, tone)
      if (axis === 'x') g.rotateZ(Math.PI / 2).translate((p + q) / 2, y, at); else g.rotateX(Math.PI / 2).translate(at, y, (p + q) / 2)
      geos.push(g)
    }
  }
  return THREE.mergeGeometries(geos)
}

// 年轮截面
const ringTex = () => canvasTex(256, 256, (g, w) => { const q = rng(8); g.fillStyle = '#c79c66'; g.fillRect(0, 0, w, w); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(92,54,24,${0.2 + q() * 0.4})`; g.lineWidth = 1 + q() * 2.4; g.beginPath(); for (let a = 0; a <= 64; a++) { const t = a / 64 * 6.2832, R = (i + 1) * 4.9 * (1 + 0.05 * Math.sin(t * 3 + i * 0.1) + 0.02 * Math.sin(t * 9)); g.lineTo(w / 2 + Math.cos(t) * R, w / 2 + Math.sin(t) * R) } g.stroke() } g.strokeStyle = 'rgba(50,28,12,.6)'; for (let i = 0; i < 7; i++) { const t = q() * 6.28; g.lineWidth = 1 + q() * 1.5; g.beginPath(); g.moveTo(w / 2, w / 2); g.lineTo(w / 2 + Math.cos(t) * 120 * q(), w / 2 + Math.sin(t) * 120 * q()); g.stroke() } })
// 羊毛格纹毯
const plaidTex = () => canvasTex(512, 512, (g, w) => { g.fillStyle = '#5c1318'; g.fillRect(0, 0, w, w); const bars = [[0, 90, '#12221c'], [110, 14, '#b99a5e'], [180, 60, '#2a0c10'], [300, 90, '#12221c'], [410, 10, '#d8c8a4'], [440, 10, '#d8c8a4']]; for (const [x, k, c] of bars) { g.globalAlpha = 0.62; g.fillStyle = c; g.fillRect(x, 0, k, w); g.fillRect(0, x, w, k) } g.globalAlpha = 1; for (let i = 0; i < 60000; i++) { g.fillStyle = `rgba(${Math.random() < 0.55 ? '0,0,0' : '255,235,210'},.1)`; g.fillRect(Math.random() * w, Math.random() * w, 1.4, 5) } })

function add(parent, geo, mat, x = 0, y = 0, z = 0, o = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z)
  if (o.r) m.rotation.set(...o.r)
  if (o.s) m.scale.set(...o.s)
  m.castShadow = o.cast !== false; m.receiveShadow = true
  parent.add(m); return m
}
// 长边方向与木纹一致的方料
function plank(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position, long = w >= h && w >= d ? 'X' : h >= d ? 'Y' : 'Z'
  const L = Math.max(w, h, d)
  for (let i = 0; i < uv.count; i++) {
    const v = p['get' + long](i), rest = (long === 'X' ? p.getY(i) + p.getZ(i) : long === 'Y' ? p.getX(i) + p.getZ(i) : p.getX(i) + p.getY(i))
    uv.setXY(i, v * 0.4 + L * 0.13, rest * 0.9 + L * 0.31)
  }
  return g
}
const RB = (w, h, d, r = 0.06, s = 4) => new THREE.RoundedBoxGeometry(w, h, d, s, r)
// 按真实尺寸铺砖，一块贴图对应一米
function bricks(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal
  for (let i = 0; i < uv.count; i++) uv.setXY(i, Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i), Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i))
  return g
}
const lathe = (pts, n = 48) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n)

const shadowMat = new THREE.MeshBasicMaterial({ map: TEX.soft, color: 0x000000, transparent: true, opacity: 0.55, depthWrite: false, fog: false })
export function contactShadow(parent, x, z, w, d, y = H.floor + 0.006, k = 0.55) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), k === 0.55 ? shadowMat : Object.assign(shadowMat.clone(), { opacity: k })); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; parent.add(m); return m
}

function rugTexture() {
  return canvasTex(1024, 680, (g, w, h) => {
    g.fillStyle = '#341014'; g.fillRect(0, 0, w, h)
    const frame = (i, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.strokeRect(i, i, w - 2 * i, h - 2 * i) }
    frame(22, '#a08a63', 10); frame(44, '#17261f', 22); frame(66, '#a08a63', 5); frame(140, '#a08a63', 5)
    const flake = (x, y, s, c) => { g.save(); g.translate(x, y); g.strokeStyle = c; g.lineWidth = s * 0.09; for (let i = 0; i < 8; i++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -s); g.moveTo(0, -s * 0.55); g.lineTo(-s * 0.26, -s * 0.85); g.moveTo(0, -s * 0.55); g.lineTo(s * 0.26, -s * 0.85); g.stroke() } g.restore() }
    for (let x = 103; x < w - 60; x += 74.3) { flake(x, 103, 25, '#a08a63'); flake(x, h - 103, 25, '#a08a63') }
    for (let y = 177; y < h - 130; y += 65) { flake(103, y, 25, '#a08a63'); flake(w - 103, y, 25, '#a08a63') }
    flake(w / 2, h / 2, 170, '#a8926a'); flake(w / 2, h / 2, 96, '#6a2226'); flake(260, h / 2, 82, '#a08a63'); flake(w - 260, h / 2, 82, '#a08a63')
    for (let i = 0; i < 90; i++) { const x = Math.random() * w, y = Math.random() * h, q = 40 + Math.random() * 130, rg = g.createRadialGradient(x, y, 0, x, y, q); rg.addColorStop(0, `rgba(${i % 2 ? '20,10,8' : '150,120,95'},.13)`); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - q, y - q, q * 2, q * 2) }
    for (let i = 0; i < 90000; i++) { g.fillStyle = `rgba(${Math.random() < 0.6 ? '0,0,0' : '220,195,165'},.16)`; g.fillRect(Math.random() * w, Math.random() * h, 1.5, 4) }
  })
}

const FIRE_FS = /* glsl */`varying vec2 vUv;uniform float uTime,uLit,uSeed;${NOISE}
void main(){vec2 p=vUv;p.x=(p.x-.5)*2.;float t=uTime*1.35+uSeed*9.;
  float w=fbm(vec2(p.x*2.2+uSeed*5.,p.y*1.8-t))*1.1+fbm(vec2(p.x*5.,p.y*4.-t*2.1))*.45;
  float shape=1.-abs(p.x+(w-.75)*.35*p.y)*1.25-p.y*1.12*(1.05-.35*fbm(vec2(p.x*3.+uSeed*8.,t*.4)));
  float f=smoothstep(.02,.72,shape*.95+w*.42-.22)*smoothstep(0.,.05,p.y)*smoothstep(1.,.72,abs(p.x));
  f*=smoothstep(1.,.75,p.y);
  vec3 c=mix(vec3(.75,.06,.005),vec3(1.6,.42,.05),smoothstep(.1,.5,f));c=mix(c,vec3(2.4,1.35,.5),smoothstep(.5,.95,f));
  gl_FragColor=vec4(c*f*.85*uLit,1.);}`

// 冰棱：一圈圈冻出来的细长冰柱，根部粗、尖端微弯
function icicle() {
  const g = new THREE.LatheGeometry(Array.from({ length: 12 }, (_, i) => { const k = i / 11; return new THREE.Vector2(0.032 * Math.pow(1 - k, 0.75) * (1 + 0.13 * Math.sin(k * 26) + 0.09 * Math.sin(k * 11 + 1)) + 0.0004, -k) }), 7), p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const k = -p.getY(i); p.setX(i, p.getX(i) + Math.sin(k * 5) * 0.006 + k * k * 0.012) }
  g.computeVertexNormals(); return g
}

export function createCabin({ M, snow, env, models, tree }) {
  const prop = createProps(models.props, env)
  const bakeLights = [], root = new THREE.Group(), solids = [], ticks = [], r = rng(21)
  const solid = (x0, x1, z0, z1, h = 1) => solids.push({ x0, x1, z0, z1, h })
  const F = H.floor, mid = 0
  const winF = [{ a: -3.15, b: -1.55, y0: F + 0.85, y1: F + 2.25 }, { a: 1.55, b: 3.15, y0: F + 0.85, y1: F + 2.25 }]
  const door = { a: -0.72, b: 0.72, y0: F, y1: F + 2.32 }
  const winS = [{ a: 20.6, b: 22.4, y0: F + 0.85, y1: F + 2.25 }, { a: 24.3, b: 26.1, y0: F + 0.85, y1: F + 2.25 }]
  const common = { eave: H.eave, ridge: H.ridge }
  // 外层、内层原木分开，两边各用自己的环境光
  const wall = (o, dir, seed) => {
    const g1 = logWall({ ...common, ...o, y0: 0.15, radius: 0.19, seed }), g2 = logWall({ ...common, ...o, at: o.at + dir * 0.2, y0: F, radius: 0.165, seed: seed + 5 })
    add(root, g1, M.logOut); add(root, g2, M.logIn, 0, 0, 0, { cast: false })
    // 原木之间填的麻灰
    add(root, logWall({ ...common, ...o, y0: 0.3, radius: 0.045, seed: seed + 9, tone: 0.1, chink: 0.112 * -dir }), M.chinkOut, 0, 0, 0, { cast: false }); add(root, logWall({ ...common, ...o, at: o.at + dir * 0.2, y0: F + 0.15, radius: 0.04, seed: seed + 13, tone: 0.1, chink: 0.085 * dir }), M.chinkIn, 0, 0, 0, { cast: false })
  }
  wall({ axis: 'z', at: H.x0, a: H.z0, b: H.z1, holes: [...winF, door], gable: true }, 1, 1)
  wall({ axis: 'z', at: H.x1, a: H.z0, b: H.z1, holes: [], gable: true }, -1, 2)
  wall({ axis: 'x', at: H.z0, a: H.x0 - 0.45, b: H.x1 + 0.45, holes: winS, gable: false }, 1, 3)
  wall({ axis: 'x', at: H.z1, a: H.x0 - 0.45, b: H.x1 + 0.45, holes: winS, gable: false }, -1, 4)
  // 角上出头的端木
  for (const x of [H.x0, H.x1]) for (const z of [H.z0, H.z1]) for (let y = 0.3; y < H.eave; y += 0.3) add(root, trunk(0.84 + r() * 0.16, 0.18 + r() * 0.012, r), M.logOut, x, y, z + Math.sign(z) * 0.1, { r: [Math.PI / 2, 0, 0] })

  // 地板与门廊
  const fl = add(root, new THREE.PlaneGeometry(H.x1 - H.x0, H.z1 - H.z0), M.floor, (H.x0 + H.x1) / 2, F, 0, { r: [-Math.PI / 2, 0, 0], cast: false }); fl.receiveShadow = true
  add(root, new THREE.BoxGeometry(H.x0 - H.porch, 0.24, 8.8), M.deck, (H.x0 + H.porch) / 2 - 0.02, F - 0.121, 0)
  add(root, plank(0.44, 0.3, 2.6), M.deck, H.porch - 0.22, 0.24, 0)

  // 屋顶：内侧木板 + 厚雪
  const roofL = H.x1 - H.porch + 1.5, rx = (H.x1 + 0.6 + H.porch - 0.9) / 2, slopeH = H.ridge - H.eave, half = H.z1, ang = Math.atan2(slopeH, half), sl = Math.hypot(slopeH, half) + 0.95
  for (const s of [-1, 1]) {
    const g = new THREE.Group(); g.position.set(rx, H.ridge + 0.1, 0); g.rotation.x = s * ang; root.add(g)
    add(g, new THREE.PlaneGeometry(H.x1 - H.x0, sl), M.ceil, (H.x0 + H.x1) / 2 - rx, -0.1, s * sl / 2, { r: [-Math.PI / 2, 0, 0], cast: false })
    add(g, plank(roofL, 0.12, sl), M.beamOut, 0, 0, s * sl / 2)
    const sg = new THREE.BoxGeometry(roofL + 0.24, 0.42, sl + 0.22, 70, 3, 34), p = sg.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ex = Math.max(0, Math.abs(x) - roofL / 2 + 0.28) / 0.4, ez = Math.max(0, s * z - sl / 2 + 0.3) / 0.41
      const e = Math.min(1, ex * ex + ez * ez), top = y > -0.2 ? 1 : 0, sag = (noise2(x * 1.6 + 9, s * 4) - 0.4) * 0.3 + (noise2(x * 5.2, s * 3 + 7) - 0.5) * 0.1
      const n = Math.sin(x * 1.7 + z * 2.1) * 0.03 + Math.sin(x * 0.6 - z * 1.1) * 0.05 + Math.sin(x * 4.1) * Math.sin(z * 3.3) * 0.018
      p.setY(i, y * (1 - e * 0.5) + top * n * (y + 0.21) * 2 + top * (noise2(x * 2.7, z * 2.7) - 0.5) * 0.09 - e * 0.05 - (top ? 0 : ez * Math.max(0, sag) * 0.55)); p.setZ(i, z + s * sag * 0.55 * ez); if (ex > 0) p.setX(i, x + Math.sign(x) * (noise2(z * 2.4 + 3, s) - 0.5) * 0.14 * ex)
    }
    sg.computeVertexNormals()
    add(g, sg, snow, 0, 0.24, s * (sl / 2 + 0.02))
    // 冰棱
    const n = 74, ice = new THREE.InstancedMesh(icicle(), new THREE.MeshStandardMaterial({ color: 0x9fb9cf, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.55, envMap: env.bokeh, envMapIntensity: 1.1 }), n), o = new THREE.Object3D()
    const ey = H.ridge + 0.1 - Math.sin(ang) * sl, ez = s * Math.cos(ang) * sl
    for (let i = 0; i < n; i++) { o.position.set(rx - roofL / 2 + roofL * (i + r()) / n, ey + 0.06, ez + s * 0.05); o.scale.set(0.7 + r(), 0.1 + Math.pow(r(), 2.4) * 0.62, 0.7 + r()); o.updateMatrix(); ice.setMatrixAt(i, o.matrix) }
    root.add(ice)
  }
  // 屋檐与山墙的灯串
  const ez = Math.cos(ang) * sl + 0.03, ey = H.ridge + 0.1 - Math.sin(ang) * sl - 0.02, fx = H.porch - 0.95
  const str = pts => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1)
  const eaves = createGarland(str([V(fx, H.ridge + 0.05, 0), V(fx, (H.ridge + ey) / 2 + 0.02, ez / 2), V(fx, ey, ez), V(H.x1 + 0.5, ey, ez)]), { thick: 0.045, needles: 0, lamps: 92, seed: 31 })
  const eaves2 = createGarland(str([V(fx, H.ridge + 0.05, 0), V(fx, (H.ridge + ey) / 2 + 0.02, -ez / 2), V(fx, ey, -ez), V(H.x1 + 0.5, ey, -ez)]), { thick: 0.045, needles: 0, lamps: 92, seed: 32 })
  root.add(eaves, eaves2)

  // 门廊立柱、横梁、栏杆与松枝
  for (const z of [-4.2, -1.45, 1.45, 4.2]) { add(root, trunk(3.05, 0.145, r), M.logOut, H.porch + 0.15, F + 1.5, z); solid(H.porch, H.porch + 0.3, z - 0.15, z + 0.15, 3) }
  add(root, trunk(9.2, 0.15, r), M.logOut, H.porch + 0.15, F + 3.0, 0, { r: [Math.PI / 2, 0, 0] })
  for (const s of [-1, 1]) {
    const c = s * 2.82
    add(root, plank(0.12, 0.09, 2.6), M.beamOut, H.porch + 0.15, F + 0.95, c); add(root, plank(0.08, 0.07, 2.6), M.beamOut, H.porch + 0.15, F + 0.2, c)
    add(root, RB(0.17, 0.07, 2.58, 0.03), snow, H.porch + 0.15, F + 1.03, c)
    for (let i = 0; i < 9; i++) add(root, new THREE.CylinderGeometry(0.028, 0.028, 0.75, 8), M.beamOut, H.porch + 0.15, F + 0.57, c - 1.15 + i * 0.29)
    solid(H.porch, H.porch + 0.3, c - 1.35, c + 1.35, 1)
    const sag = createGarland(str([V(H.porch + 0.05, F + 2.98, s * 4.2), V(H.porch, F + 2.6, s * 2.82), V(H.porch + 0.05, F + 2.98, s * 1.45)]), { thick: 0.14, needles: 1300, lamps: 26, seed: 40 + s, sprigs: 12 })
    root.add(sag); eaves['g' + s] = sag
  }
  const mids = createGarland(str([V(H.porch + 0.05, F + 2.98, -1.45), V(H.porch, F + 2.7, 0), V(H.porch + 0.05, F + 2.98, 1.45)]), { thick: 0.14, needles: 1300, lamps: 26, seed: 44, sprigs: 12 }); root.add(mids)

  // 窗
  const frost = canvasTex(256, 256, (g, w) => {
    const rr = rng(4), gr = g.createRadialGradient(w / 2, w * 0.42, w * 0.2, w / 2, w / 2, w * 0.74); gr.addColorStop(0, 'rgba(255,255,255,.03)'); gr.addColorStop(1, 'rgba(225,240,255,.8)'); g.fillStyle = gr; g.fillRect(0, 0, w, w)
    g.strokeStyle = 'rgba(235,246,255,.35)'; g.lineWidth = 0.8
    for (let i = 0; i < 240; i++) { let a = rr() * 6.28, x = w / 2 + Math.cos(a) * w * 0.7, y = w / 2 + Math.sin(a) * w * 0.7; a += Math.PI + (rr() - 0.5); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 8; k++) { a += (rr() - 0.5) * 0.6; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y) } g.stroke() }
  })
  const glass = new THREE.MeshStandardMaterial({ color: 0x89a5c4, map: frost, transparent: true, opacity: 0.5, roughness: 0.1, emissive: 0xff9a48, emissiveMap: frost, emissiveIntensity: 0.55, depthWrite: false, side: THREE.DoubleSide, envMap: env.night })
  const winGlow = new THREE.MeshBasicMaterial({ map: TEX.glow, color: new THREE.Color(1, 0.5, 0.18).multiplyScalar(0.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
  const curtainMat = M.cloth('#43161a', { side: THREE.DoubleSide })
  function makeWindow(axis, at, w, inDir) {
    const g = new THREE.Group(), cw = w.b - w.a, ch = w.y1 - w.y0
    const c = (w.a + w.b) / 2, cy = (w.y0 + w.y1) / 2
    if (axis === 'z') { g.position.set(at, cy, c); g.rotation.y = inDir * Math.PI / 2 } else { g.position.set(c, cy, at); g.rotation.y = inDir > 0 ? 0 : Math.PI }
    // 局部 +z 朝室内
    for (const [bw, bh, x, y] of [[cw + 0.2, 0.1, 0, ch / 2], [cw + 0.2, 0.1, 0, -ch / 2], [0.1, ch, cw / 2, 0], [0.1, ch, -cw / 2, 0]]) add(g, plank(bw, bh, 0.5), M.beam, x, y, 0.06)
    for (const x of [-cw / 6, cw / 6]) add(g, plank(0.04, ch, 0.05), M.beam, x, 0, 0)
    add(g, plank(cw, 0.04, 0.05), M.beam, 0, 0.02, 0)
    add(g, new THREE.PlaneGeometry(cw, ch), glass, 0, 0, -0.03, { cast: false })
    add(g, plank(cw + 0.36, 0.07, 0.3), M.beam, 0, -ch / 2 - 0.05, 0.36)
    add(g, RB(cw + 0.22, 0.1, 0.24, 0.045), snow, 0, -ch / 2 + 0.07, -0.24)
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(cw * 2.6, ch * 2.6), winGlow); gl.position.z = -0.32; gl.rotation.y = Math.PI; gl.renderOrder = 2; g.add(gl)
    // 窗帘
    add(g, new THREE.CylinderGeometry(0.025, 0.025, cw + 1.1, 10), M.brass, 0, ch / 2 + 0.24, 0.48, { r: [0, 0, Math.PI / 2] })
    for (const s of [-1, 1]) {
      const cg = new THREE.PlaneGeometry(0.62, ch + 0.72, 40, 14), p = cg.attributes.position
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = (p.getY(i) / (ch + 0.72)) + 0.5, tie = 1 - 0.42 * Math.exp(-Math.pow((v - 0.36) * 5, 2)); p.setX(i, x * tie + s * (1 - tie) * 0.2); p.setZ(i, Math.sin(x * 42) * 0.045 * (0.6 + 0.4 * tie)) }
      cg.computeVertexNormals()
      add(g, cg, curtainMat, s * (cw / 2 + 0.16), -0.12, 0.5)
      add(g, new THREE.TorusGeometry(0.17, 0.022, 8, 24), M.brass, s * (cw / 2 + 0.27), -0.36, 0.5, { r: [Math.PI / 2, 0, 0], s: [1, 0.55, 1] })
    }
    root.add(g)
  }
  winF.forEach(w => makeWindow('z', H.x0, w, 1)); winS.forEach(w => { makeWindow('x', H.z0, w, 1); makeWindow('x', H.z1, w, -1) })

  // 门：走近自动推开
  const dw = door.b - door.a, dh = door.y1 - door.y0
  for (const s of [-1, 1]) add(root, plank(0.5, dh + 0.1, 0.13), M.beam, H.x0 + 0.08, F + dh / 2, s * (dw / 2 + 0.03))
  add(root, plank(0.5, 0.14, dw + 0.34), M.beam, H.x0 + 0.08, F + dh + 0.04, 0)
  const hinge = new THREE.Group(); hinge.position.set(H.x0 - 0.02, F, -dw / 2 + 0.05); root.add(hinge)
  for (let i = 0; i < 5; i++) add(hinge, plank(0.07, dh - 0.06, 0.262), M.wood, 0, dh / 2, 0.14 + i * 0.268)
  for (const y of [0.4, 1.9]) add(hinge, plank(0.1, 0.1, 1.2), M.iron, 0, y, 0.66)
  add(hinge, new THREE.SphereGeometry(0.045, 16, 12), M.brass, -0.09, 1.02, 1.18)
  const ring = (R, c, n = 120) => { const pts = []; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.2832; pts.push(V(c[0], c[1] + Math.cos(a) * R, c[2] + Math.sin(a) * R)) } return new THREE.CatmullRomCurve3(pts, true) }
  const wreath = createGarland(ring(0.27, [0, 0, 0]), { thick: 0.1, needles: 1700, lamps: 22, seed: 51, sprigs: 16 }); wreath.position.set(-0.1, 1.62, 0.66); hinge.add(wreath)
  const bow = (mat, s) => {
    const g = new THREE.Group()
    for (const k of [-1, 1]) { const t = add(g, new THREE.TorusGeometry(0.09, 0.032, 10, 24), mat, 0, 0, k * 0.09, { r: [0, Math.PI / 2, 0], s: [1.2, 0.72, 0.9] }); t.rotation.x = k * 0.3; add(g, RB(0.012, 0.24, 0.055, 0.005, 2), mat, 0, -0.13, k * 0.05, { r: [k * -0.28, 0, 0] }) }
    add(g, new THREE.SphereGeometry(0.035, 14, 10), mat); g.scale.setScalar(s); return g
  }
  const wb = bow(M.wine, 1); wb.position.set(-0.19, 1.36, 0.66); hinge.add(wb)
  let doorA = 0

  // 椽子与横梁
  for (const x of [20.7, 23.7]) {
    add(root, plank(0.2, 0.24, 8.2), M.beam, x, H.eave + 0.05, 0)
    add(root, plank(0.16, slopeH - 0.2, 0.16), M.beam, x, H.eave + slopeH / 2, 0)
    for (const s of [-1, 1]) add(root, plank(0.16, 0.2, sl - 0.9), M.beam, x, H.eave + slopeH / 2 - 0.08, s * half / 2, { r: [s * ang, 0, 0] })
  }
  add(root, plank(H.x1 - H.x0, 0.24, 0.2), M.beam, (H.x0 + H.x1) / 2, H.ridge - 0.2, 0)

  // 壁炉
  const fxp = H.x1 - 0.55
  for (const s of [-1, 1]) add(root, bricks(0.85, 1.25, 0.5), M.brick, fxp, F + 0.625, s * 0.98)
  add(root, bricks(0.85, 0.35, 2.46), M.brick, fxp, F + 1.42, 0)
  add(root, bricks(0.62, H.ridge - F - 1.7, 1.75), M.brick, fxp + 0.1, F + 1.6 + (H.ridge - F - 1.7) / 2, 0)
  add(root, bricks(0.05, 1.3, 1.5), M.sootStone, fxp + 0.12, F + 0.62, 0)
  add(root, RB(1.25, 0.1, 2.9, 0.03), M.inner({ color: 0x57524e, roughness: 0.75 }), fxp - 0.3, F + 0.05, 0)
  add(root, plank(0.62, 0.15, 2.95), M.wood, fxp - 0.2, F + 1.68, 0)
  add(root, bricks(1.3, H.ridge + 1.3, 1.7), M.brickOut, H.x1 + 0.62, (H.ridge + 1.3) / 2 - 0.1, 0); add(root, RB(1.5, 0.3, 1.95, 0.12), snow, H.x1 + 0.62, H.ridge + 1.28, 0)
  solid(H.x1 - 1.45, H.x1, -1.4, 1.4, 5)
  for (let i = 0; i < 5; i++) { const g = trunk(0.95, 0.08, r); add(root, g, M.logOut, fxp + [0.12, -0.1, 0.02, 0.1, -0.06][i], F + 0.19 + (i > 1 ? (i > 3 ? 0.27 : 0.13) : 0), [0.02, 0, 0.05, -0.04, 0][i], { r: [Math.PI / 2, 0, [0.1, -0.12, 0.25, -0.2, 0.05][i]] }) }
  const embers = add(root, new THREE.SphereGeometry(0.45, 24, 8), new THREE.MeshStandardMaterial({ color: 0x110502, emissive: 0xff3c08, emissiveIntensity: 1.6 }), fxp, F + 0.07, 0, { s: [0.7, 0.16, 1.15], cast: false })
  const uLit = { value: 1 }, flames = []
  const fireMat = (seed, lit = uLit) => new THREE.ShaderMaterial({ uniforms: { uTime: U.time, uLit: lit, uSeed: { value: seed } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: FIRE_FS })
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry([1.35, 1.1, 1.2, 0.8][i], [1.0, 1.12, 0.8, 0.95][i]).translate(0, 0.5, 0), fireMat(i * 1.37 + 0.2))
    m.position.set(fxp + [-0.12, 0.05, -0.2, 0.12][i], F + 0.14, [0, 0.08, -0.06, 0.1][i]); m.rotation.y = -Math.PI / 2 + [0, 0.35, -0.3, 0.1][i]; m.renderOrder = 3; root.add(m); flames.push(m)
  }
  // 炉火照向屋内，家具的影子会随火苗晃动
  const fireLight = new THREE.SpotLight(0xff8a40, 13, 13, 1.36, 0.5, 1.7); fireLight.position.set(H.x1 - 1.35, F + 0.55, 0); fireLight.target.position.set(H.x0, F + 0.9, 0); fireLight.castShadow = true; fireLight.shadow.mapSize.set(768, 768); fireLight.shadow.bias = -0.002; fireLight.shadow.normalBias = 0.04; fireLight.shadow.radius = 6; fireLight.shadow.camera.near = 0.15; fireLight.shadow.autoUpdate = false; root.add(fireLight, fireLight.target)
  // 壁炉挂饰
  const mx = fxp - 0.5
  const mantle = createGarland(str([V(mx, F + 1.35, -1.52), V(mx, F + 1.76, -1.42), V(mx, F + 1.62, -0.7), V(mx, F + 1.76, 0), V(mx, F + 1.62, 0.7), V(mx, F + 1.76, 1.42), V(mx, F + 1.35, 1.52)]), { thick: 0.12, needles: 2600, lamps: 60, seed: 61, sprigs: 26 }); root.add(mantle)
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Shape(); s.moveTo(-0.075, 0); s.lineTo(0.075, 0); s.lineTo(0.08, -0.26); s.quadraticCurveTo(0.1, -0.31, 0.19, -0.34); s.quadraticCurveTo(0.25, -0.4, 0.17, -0.45); s.lineTo(-0.01, -0.46); s.quadraticCurveTo(-0.085, -0.45, -0.08, -0.32); s.closePath()
    const g = new THREE.Group(); g.position.set(mx - 0.04, F + 1.55, -0.86 + i * 0.57); g.rotation.y = -Math.PI / 2
    add(g, new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.022, bevelSegments: 4 }), i % 2 ? M.green : M.wine)
    add(g, new THREE.CapsuleGeometry(0.055, 0.13, 6, 14), M.cream, 0, -0.01, 0.02, { r: [0, 0, Math.PI / 2] })
    root.add(g)
  }
  const wr2 = createGarland(ring(0.42, [0, 0, 0]), { thick: 0.13, needles: 3000, lamps: 44, seed: 71, sprigs: 26 }); wr2.position.set(fxp - 0.32, F + 2.5, 0); root.add(wr2)
  const b2 = bow(M.wine, 1.4); b2.position.set(fxp - 0.46, F + 2.1, 0); root.add(b2)

  // 地毯、沙发、扶手椅
  const cx = 25.0, flamesAt = []
  const rug = add(root, RB(3.9, 0.024, 2.6, 0.01, 2), [M.wine, M.wine, null, M.wine, M.wine, M.wine].map(m => m || M.inner({ map: rugTexture(), roughness: 1, envMapIntensity: 0.4 })), cx - 0.1, F + 0.013, 0, { cast: false }); rug.receiveShadow = true
  // 软包：边角圆润，表面有坐过的起伏和鼓胀，不是光滑的方块
  let softN = 0
  const soft = (w, h, d, r, puff = 0.02) => {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(6, Math.round(w * 16)), Math.max(5, Math.round(h * 16)), Math.max(5, Math.round(d * 16))), p = g.attributes.position, uv = g.attributes.uv, k = ++softN * 7.3, v = new THREE.Vector3(), q = new THREE.Vector3(); r = Math.min(r, w / 2, h / 2, d / 2)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); q.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r)); const n = v.clone().sub(q); if (n.lengthSq() < 1e-9) n.set(0, 1, 0); n.normalize()
      const bulge = puff * (1 - (2 * v.x / w) ** 4) * (1 - (2 * v.z / d) ** 4) * (1 - (2 * v.y / h) ** 4 * 0.2), wr = (noise2(v.x * 9 + k, v.z * 9 + v.y * 7) - 0.5) * 0.022 + (noise2(v.x * 24 + k, v.z * 21 + v.y * 23) - 0.5) * 0.008
      v.copy(q).addScaledVector(n, r + bulge + wr); p.setXYZ(i, v.x, v.y, v.z)
    }
    const m = weld(g); m.computeVertexNormals(); const mp = m.attributes.position, muv = new Float32Array(mp.count * 2); for (let i = 0; i < mp.count; i++) { muv[i * 2] = mp.getX(i) * 1.3 + mp.getZ(i); muv[i * 2 + 1] = mp.getY(i) * 1.3 + mp.getZ(i) * 0.4 } m.setAttribute('uv', new THREE.BufferAttribute(muv, 2)); return m
  }
  prop(root, 'sofa_03', cx, F, 1.98, Math.PI, 0.82); solid(cx - 1.15, cx + 1.15, 1.55, 2.4, 0.9); contactShadow(root, cx, 1.95, 2.9, 1.7)
  prop(root, 'ArmChair_01', cx - 1.75, F, -1.75, 0.55, 1.02, { tint: [0.62, 0.42, 0.3] }); solid(cx - 2.25, cx - 1.25, -2.2, -1.3, 0.9); contactShadow(root, cx - 1.75, -1.75, 1.7, 1.5)
  prop(root, 'Ottoman_01', 24.55, F, -1.3, 0.5, 0.72); solids.push({ c: true, x: 24.55, z: -1.3, r: 0.3, h: 0.45 }); contactShadow(root, 24.55, -1.3, 1.1, 0.95)
  // 窗边的摇椅，搭着格纹毯
  { const x = 20.35, z = -2.75, ry = 0.95; prop(root, 'Rockingchair_01', x, F - 0.1, z, ry, 1.05); solids.push({ c: true, x, z, r: 0.42, h: 0.9 }); contactShadow(root, x, z, 1.3, 1.3)
    const g = new THREE.Group(); g.position.set(x, F, z); g.rotation.y = ry; root.add(g); add(g, soft(0.44, 0.07, 0.42, 0.03, 0.02), M.plaid, 0, 0.47, 0.02) }
  // 边几、煤油灯和一筐毛线
  { const x = 23.48, z = 2.1; prop(root, 'side_table_01', x, F, z, 0, 0.98, { tint: [0.36, 0.29, 0.22] }); solid(x - 0.3, x + 0.3, z - 0.25, z + 0.25, 0.6); contactShadow(root, x, z, 1, 0.9); prop(root, 'vintage_oil_lamp', x - 0.05, F + 0.54, z, 0.4, 0.72); flamesAt.push([x - 0.05, F + 0.92, z]); bakeLights.push([1, 1, [x - 0.05, F + 0.94, z], 1.5, 0.08]) }
  { const x = 22.95, z = 1.45; prop(root, 'wicker_basket_01', x, F, z, 0.5, 1.05); solids.push({ c: true, x, z, r: 0.22, h: 0.3 }); contactShadow(root, x, z, 0.8, 0.7)
    ;[[M.wine, 0, 0], [M.cream, 0.13, 0.05], [M.green, -0.12, 0.06], [M.gold, 0.02, -0.1]].forEach(([m, a, b], i) => { const y = F + 0.13 + (i % 2) * 0.03; add(root, new THREE.SphereGeometry(0.075, 18, 14), m, x + a, y, z + b); for (let k = 0; k < 5; k++) add(root, new THREE.TorusGeometry(0.073, 0.005, 5, 24), m, x + a, y, z + b, { r: [k * 0.7 + i, k * 1.1, 0], cast: false }) }) }
  // 落地钟、墙上的画
  prop(root, 'vintage_grandfather_clock_01', 23.3, F, 3.6, Math.PI, 1.02); solid(22.95, 23.65, 3.35, 4, 2.2); contactShadow(root, 23.3, 3.6, 1.1, 0.9)
  prop(root, 'fancy_picture_frame_02', 19.72, F + 1.72, -3.79, 0, 0.82); prop(root, 'fancy_picture_frame_01', 27.2, F + 2.05, 3.79, Math.PI, 1.3)
  // 搭在沙发上的针织毯
  { const g = new THREE.PlaneGeometry(0.62, 1.5, 12, 40), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i) + 0.75; let y, z; if (v < 0.55) { y = 1.06 - (0.55 - v) * 0.6; z = 0.57 + (0.55 - v) * 0.04 } else if (v < 0.75) { const a = (v - 0.55) / 0.2 * Math.PI; y = 1.06 + Math.sin(a) * 0.05; z = 0.57 - (1 - Math.cos(a)) * 0.17 } else { y = 1.06 - (v - 0.75) * 0.96; z = 0.23 - (v - 0.75) * 0.3 } p.setXYZ(i, x, y + Math.sin(x * 23) * 0.006, z + Math.sin(x * 23 + 1) * 0.012) } g.computeVertexNormals(); add(root, g, M.cloth('#cdbb9c', { side: THREE.DoubleSide, map: M.cream.map, normalMap: M.cream.normalMap }), cx - 0.62, F - 0.1, 1.83) }

  // 茶几、热可可
  const tb = new THREE.Group(); tb.position.set(cx - 0.1, F, 0.05); root.add(tb)
  add(tb, lathe([[0, 0.44], [0.5, 0.44], [0.53, 0.42], [0.53, 0.395], [0.49, 0.38], [0, 0.38]], 64), M.wood); add(tb, lathe([[0.03, 0.38], [0.08, 0.34], [0.05, 0.25], [0.09, 0.14], [0.06, 0.08], [0.3, 0.02], [0.3, 0]], 40), M.wood)
  solid(cx - 0.6, cx + 0.4, -0.45, 0.55, 0.45); contactShadow(root, cx - 0.1, 0.05, 1.7, 1.7)
  prop(root, 'teapot', cx - 0.1 + 0.35 * 0.95, F + 0.44, -0.24 - 0.06 * 0.95, 0, 0.95); prop(root, 'teacup', cx + 0.17 - 0.14, F + 0.44, -0.1 - 0.05, 0, 0.9); prop(root, 'teacup', cx - 0.13 - 0.14, F + 0.44, 0.33, 0, 0.9)

  // 书架与书
  const place = (name, x, y, z, ry, s) => { const g = models[name].clone(true); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); root.add(g); return g }
  place('shelf', 21.0, F, H.z1 - 0.52, Math.PI, 1.18); solid(20.15, 21.85, 3.3, 4.2, 2.4); contactShadow(root, 21, 3.65, 2.3, 1.1)
  { // 向下探测每层隔板，把书摆上去
    const sh = root.children.findLast(o => o.position.x === 21.0 && o.position.z === H.z1 - 0.52); sh.updateMatrixWorld(true)
    const ray = new THREE.Raycaster(V(21, F + 2.6, H.z1 - 0.52), V(0, -1, 0)), ys = [...new Set(ray.intersectObject(sh, true).filter(h => h.face.normal.y > 0.7).map(h => +h.point.y.toFixed(2)))].sort((p, q) => p - q)
    const n = 150, bk = new THREE.InstancedMesh(RB(1, 1, 1, 0.06, 1), M.inner({ roughness: 0.62 }), n), o = new THREE.Object3D(), c = new THREE.Color(); let i = 0
    const pal = ['#5b1420', '#16352c', '#1c2b4a', '#6d4a1f', '#c8b48c', '#3a2030', '#7a2b1c', '#20383c']
    ys.forEach((y, k) => { if (k === ys.length - 1 && y > F + 2.2) return; let x = 21 - 0.66; if (k === 2) { prop(root, 'book_encyclopedia_set_01', 21.6, y + 0.002, H.z1 - 0.62, Math.PI, 1); x = 21 - 0.66; } while (x < (k === 2 ? 21.02 : 21.62) && i < n) { if (r() < 0.05) { x += 0.12; continue } const w = 0.025 + r() * 0.035, hh = 0.19 + r() * 0.09, lean = r() < 0.08 ? 0.14 : 0; o.position.set(x + w / 2, y + hh / 2 + 0.004, H.z1 - 0.62 + r() * 0.03); o.rotation.z = lean; o.scale.set(w, hh, 0.17); o.updateMatrix(); bk.setMatrixAt(i, o.matrix); bk.setColorAt(i++, c.set(pal[Math.floor(r() * 8)])); x += w + 0.003 + lean * 0.25 } })
    bk.count = i; bk.castShadow = bk.receiveShadow = true; root.add(bk)
  }
  // 留声机小桌
  const gp = new THREE.Group(); gp.position.set(27.35, F, 2.75); root.add(gp); solid(27.0, 28.2, 2.4, 3.9, 0.8); contactShadow(root, 27.35, 2.75, 1.1, 1.1)
  add(gp, RB(0.66, 0.05, 0.66, 0.02), M.wood, 0, 0.66, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) add(gp, lathe([[0.02, 0], [0.035, 0.1], [0.02, 0.2], [0.03, 0.5], [0.02, 0.64]], 12), M.wood, a * 0.26, 0, b * 0.26)
  add(gp, RB(0.44, 0.17, 0.44, 0.025), M.wood, 0, 0.77, 0); add(gp, new THREE.CylinderGeometry(0.19, 0.19, 0.015, 48), M.brass, 0, 0.862, 0)
  const disc = add(gp, new THREE.CylinderGeometry(0.18, 0.18, 0.012, 48), M.inner({ color: 0x0a0a0c, roughness: 0.28 }), 0, 0.875, 0); add(disc, new THREE.CylinderGeometry(0.06, 0.06, 0.014, 24), M.wine, 0, 0.001, 0); add(disc, new THREE.BoxGeometry(0.05, 0.016, 0.02), M.cream, 0.03, 0, 0)
  { // 铜喇叭花
    const pr = []; for (let i = 0; i <= 26; i++) { const t = i / 26; pr.push([0.018 + 0.3 * Math.pow(t, 3.1), t * 0.62]) }
    const g = lathe(pr, 64), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), t = p.getY(i) / 0.62, k = 1 + 0.07 * Math.pow(t, 4) * Math.cos(a * 9); p.setX(i, x * k); p.setZ(i, z * k) } g.computeVertexNormals()
    const hm = M.brass.clone(); hm.side = THREE.DoubleSide; add(gp, g, hm, 0.1, 0.98, 0.14, { r: [-0.75, 0, 0.6] }); add(gp, new THREE.TorusGeometry(0.1, 0.016, 10, 24, 2.4), M.brass, 0.14, 0.93, 0.08, { r: [0, 0.8, 0.3] })
  }
  // 穿衣镜：真实反射，换装时能看见自己
  const mi = new THREE.Group(); mi.position.set(21.0, F, H.z0 + 0.5); mi.rotation.y = 0.12; mi.position.x = 23.35; root.add(mi); solid(22.8, 23.9, -4.2, -3.5, 2)
  {
    const glassGeo = new THREE.CircleGeometry(1, 64); glassGeo.scale(0.44, 0.93, 1)
    const gl = new THREE.Reflector(glassGeo, { textureWidth: 480, textureHeight: 960, clipBias: 0.002, multisample: 0, color: 0xc9d2da })
    gl.material.fragmentShader = 'uniform vec3 color;uniform sampler2D tDiffuse;varying vec4 vUv;void main(){gl_FragColor=vec4(min(texture2DProj(tDiffuse,vUv).rgb,vec3(3.))*color,1.);}'
    gl.position.set(0, 1.14, 0.03); gl.rotation.x = -0.05; mi.add(gl)
    const fr = add(mi, new THREE.TorusGeometry(1, 0.05, 12, 80), M.brass, 0, 1.14, 0, { r: [-0.05, 0, 0], s: [0.45, 0.95, 0.7] }); fr.castShadow = false
    for (const k of [-1, 1]) add(mi, plank(0.05, 1.25, 0.05), M.wood, k * 0.54, 0.62, 0)
    add(mi, plank(1.16, 0.06, 0.4), M.wood, 0, 0.05, 0)
  }
  // 烛台、台灯
  place('candle', fxp - 0.2, F + 1.755, -0.62, -Math.PI / 2, 0.62)
  const candle = (x, y, z, s = 1) => { add(root, lathe([[0, 0], [0.04 * s, 0], [0.042 * s, 0.1 * s], [0.036 * s, 0.16 * s], [0, 0.155 * s]], 20), M.inner({ color: 0xf3e4c6, roughness: 0.5, emissive: 0xff8a38, emissiveIntensity: 0.35 }), x, y, z); flamesAt.push([x, y + 0.19 * s, z]) }
  candle(fxp - 0.2, F + 1.755, 0.42, 1.2); candle(fxp - 0.13, F + 1.755, 0.56, 0.8); candle(fxp - 0.25, F + 1.755, 0.63, 0.6); candle(cx - 0.36, F + 0.44, -0.18, 0.9)
  prop(root, 'mantel_clock_01', fxp - 0.2, F + 1.755, 0.02, -Math.PI / 2, 1.25); prop(root, 'Lantern_01', fxp - 0.18, F + 1.755, 1.02, 0.6, 1.1); flamesAt.push([fxp - 0.18, F + 1.86, 1.02])
  prop(root, 'brass_pot_01', fxp - 0.62, F + 0.1, 1.12, 0.4, 0.9)

  // 吊灯：铸铁环 + 暖灯
  const ch = new THREE.Group(); ch.position.set(23.7, F + 2.75, 0); root.add(ch)
  add(ch, new THREE.TorusGeometry(0.62, 0.03, 10, 64), M.iron, 0, 0, 0, { r: [Math.PI / 2, 0, 0], cast: false }); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, g = new THREE.CylinderGeometry(0.01, 0.01, 1.05, 6); add(ch, g, M.iron, Math.cos(a) * 0.31, 0.42, Math.sin(a) * 0.31, { r: [Math.sin(a) * -0.63, 0, Math.cos(a) * 0.63], cast: false }) }
  const bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.55, 0.7) })
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832, x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62; add(ch, new THREE.CylinderGeometry(0.022, 0.026, 0.12, 12), M.porcelain, x, 0.07, z, { cast: false }); add(ch, new THREE.SphereGeometry(0.03, 12, 10), bulb, x, 0.16, z, { s: [1, 1.5, 1], cast: false }); const s = glowSprite('#ffab52', 0.5, 0.42); s.position.set(x, 0.17, z); ch.add(s) }
  const chg = createGarland(new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => V(Math.cos(i / 16 * 6.283) * 0.6, -0.04, Math.sin(i / 16 * 6.283) * 0.6)), true), { thick: 0.09, needles: 1500, lamps: 20, seed: 81, sprigs: 14 }); ch.add(chg)
  const lamp = new THREE.SpotLight(0xffd9ae, 46, 12, 1.25, 0.75, 1.6); lamp.position.set(23.9, H.ridge - 0.9, 0.2); lamp.target.position.set(24.2, 0, 0); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.03; lamp.shadow.radius = 4; lamp.shadow.camera.near = 0.4; root.add(lamp, lamp.target)
  bakeLights.push([1, 0, lamp.position.toArray(), 46 * 0.8, 0.05, 12, 1.6, Math.cos(1.25), [0.05, -1, 0]])
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; bakeLights.push([1, 1, [23.7 + Math.cos(a) * 0.62, F + 2.93, Math.sin(a) * 0.62], 1.5, 0.05]) }

  bakeLights.push([0, 0, fireLight.position.toArray(), 13, 0.2, 13, 1.7, Math.cos(1.36), [-1, 0.04, 0]], [0, 1, [fxp - 0.1, F + 0.45, 0], 5, 0.28], [1, 1, [26.9, F + 1.5, -2.75], 1.6, 0.8])
  // 室内圣诞树
  tree.group.position.set(26.9, F, -2.75); root.add(tree.group); solids.push({ c: true, x: 26.9, z: -2.75, r: 0.75, h: 3 }); contactShadow(root, 26.9, -2.75, 2.6, 2.6)

  // 门口挂灯与信箱
  const porchLamps = []
  for (const z of [-1.05, 1.05]) { place('lantern', H.x0 - 0.45, F + 1.62, z, 0.6, 0.85); const s = glowSprite('#ff9a3c', 1.3, 0.75); s.position.set(H.x0 - 0.45, F + 1.78, z); root.add(s); porchLamps.push(s); flamesAt.push([H.x0 - 0.45, F + 1.77, z]); add(root, plank(0.4, 0.05, 0.05), M.iron, H.x0 - 0.3, F + 2.0, z) }
  const porchLight = new THREE.PointLight(0xff9c48, 14, 15, 1.7); porchLight.position.set(H.x0 - 1.2, F + 2.3, 0); root.add(porchLight)
  bakeLights.push([3, 0, porchLight.position.toArray(), 14, 0.1, 15, 1.7]); for (const z of [-1.05, 1.05]) bakeLights.push([3, 1, [H.x0 - 0.5, F + 1.78, z], 1.6, 0.06])
  const mail = new THREE.Group(), mx0 = 15.3, mz0 = 3.9; mail.position.set(mx0, groundHeight(mx0, mz0), mz0); mail.rotation.y = -Math.PI / 2 - 0.5; root.add(mail); solids.push({ c: true, x: mx0, z: mz0, r: 0.3, h: 1.3 })
  { const red = aged(new THREE.MeshStandardMaterial({ color: 0x5e1014, roughness: 0.5, metalness: 0.1, envMap: env.night, envMapIntensity: 1.2 }), 5, 0.5, 0.35), gold = new THREE.MeshStandardMaterial({ color: 0xd9a550, metalness: 1, roughness: 0.25, envMap: env.bokeh })
    add(mail, lathe([[0.27, -0.2], [0.27, 0.1], [0.23, 0.13], [0.22, 1.1], [0.27, 1.12], [0.28, 1.2], [0.22, 1.28], [0.1, 1.34], [0, 1.35]], 48), red); add(mail, RB(0.26, 0.035, 0.05, 0.012, 2), M.soot, 0, 0.98, 0.21); add(mail, RB(0.3, 0.09, 0.03, 0.012, 2), gold, 0, 0.98, 0.205); add(mail, RB(0.2, 0.3, 0.02, 0.01, 2), red, 0, 0.6, 0.22)
    add(mail, new THREE.SphereGeometry(0.29, 32, 12, 0, 6.2832, 0, 1.4), snow, 0, 1.2, 0, { s: [1, 0.62, 1] }); const st = createStar(0.1); st.position.set(0, 0.62, 0.25); mail.add(st); ticks.push(t => st.tick(t))
    const gs = glowSprite('#ffb45c', 2.2, 0.28); gs.position.set(0, 1, 0.4); mail.add(gs) }

  // 通往湖边的小路灯
    for (const [x, z] of LAMPS) {
    const y = groundHeight(x, z); add(root, new THREE.CylinderGeometry(0.035, 0.045, 1.25, 10), M.iron, x, y + 0.5, z); add(root, new THREE.SphereGeometry(0.24, 20, 10), snow, x, y - 0.02, z, { s: [1, 0.5, 1] }); place('lantern', x, y + 1.12, z, x, 0.9)
    const s = glowSprite('#ff9d40', 1.9, 0.8); s.position.set(x, y + 1.3, z); root.add(s); flamesAt.push([x, y + 1.27, z])
    solids.push({ c: true, x, z, r: 0.18, h: 1.3 })
  }

  const extra = []
  createDecor({ prop, flamesAt, fireMat, M, snow, env, root, solid, solids, bakeLights, ticks, garlands: extra, add, plank, RB, lathe, trunk, candle, soft })
  // 火苗合成一个点集
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(flamesAt.flat(), 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.time, uPx: U.pixel }, vertexShader: 'uniform float uTime,uPx;varying float vF;void main(){vF=.8+.2*sin(uTime*9.+position.x*40.)*sin(uTime*5.3+position.z*30.);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=.42*vF*uPx/-m.z;}', fragmentShader: 'varying float vF;void main(){vec2 p=(gl_PointCoord-.5)*2.;float d=length(p);float f=smoothstep(.16,.05,length(p*vec2(2.1,1.)+vec2(0.,p.y*.3)));gl_FragColor=vec4(vec3(1.,.42,.12)*pow(max(1.-d,0.),2.6)*.6*vF+vec3(2.4,1.6,.75)*f,1.);}' })); m.renderOrder = 3; root.add(m) }

  for (const [x, y, z] of flamesAt) bakeLights.push([1, 1, [x, y, z], 0.35, 0.03])
  // 墙体碰撞
  const W = 0.5
  for (const x of [H.x0, H.x1]) for (const z of [H.z0, H.z1]) solid(x - 0.2, x + 0.2, Math.min(z, z * 1.135), Math.max(z, z * 1.135), 3) // 墙角出头的原木
  solid(H.x0 - 0.2, H.x0 + W, H.z0 - 0.2, door.a + 0.04, 6); solid(H.x0 - 0.2, H.x0 + W, door.b - 0.04, H.z1 + 0.2, 6); solid(H.x1 - W, H.x1 + 1.3, H.z0 - 0.2, H.z1 + 0.2, 6); solid(H.x0 - 0.5, H.x1 + 0.4, H.z0 - 0.2, H.z0 + W, 6); solid(H.x0 - 0.5, H.x1 + 0.4, H.z1 - W, H.z1 + 0.2, 6)

  // 屋里的陈设放到 1 层：湖面倒影照不到，不用画第二遍。随后把静止的网格合并
  root.updateMatrixWorld(true)
  const box = new THREE.Box3(), inner = new THREE.Box3(V(H.x0 - 0.05, H.floor - 0.03, H.z0 + 0.08), V(H.x1 - 0.1, H.ridge, H.z1 - 0.08))
  const markIn = o => { if (o.isLight || !o.visible) return; if (o.children.length === 0 && (o.geometry || o.isSprite) && inner.containsBox(box.setFromObject(o))) o.layers.set(1); o.children.forEach(markIn) }
  markIn(root); tree.group.traverse(o => o.layers.set(1)); [mantle, wr2, chg].forEach(g => g.traverse(o => o.layers.set(1)))
  mergeStatic(hinge); mergeStatic(root, o => o === hinge || o === disc || o === tree.group || !!o.tick)

  const furniture = root.children.filter(o => { let n = 0, only = true; o.traverse(q => { if (q.isMesh || q.isPoints || q.isSprite) { n++; if (q.layers.mask !== 2) only = false } }); return n && only })
  const garlands = [eaves, eaves2, eaves['g-1'], eaves.g1, mids, wreath, mantle, wr2, chg, ...extra]
  let lit = 1, target = 1, power = 1, outdoor = 1
  return {
    bakeLights, fireLight, root, solids, disc, mail, chimney: V(H.x1 + 0.62, H.ridge + 1.5, 0), fire: V(fxp, F + 0.5, 0), lamp,
    surfaces: [{ x: cx - 0.1, z: 0.05, r: 0.48, y: F + 0.442 }, { x0: fxp - 0.48, x1: fxp + 0.1, z0: -1.4, z1: 1.4, y: F + 1.758 }],
    // 门板随开合转动，人要绕开
    doorLeaf() { const a = doorA * -1.85; return doorA < 0.08 ? [] : [0.3, 0.6, 0.9, 1.2].map(k => ({ x: H.x0 - 0.02 + Math.sin(a) * k, z: -dw / 2 + 0.05 + Math.cos(a) * k, r: 0.07 })) },
    // 站远了透过窗户看不清屋里，家具整批不画
    setFurniture(on) { for (const o of furniture) o.visible = on },
    setOutdoor(k) { outdoor = k > 0.02 ? k : 0 },
    setFire(on, p) { target = on ? 1 : 0; power = p },
    setLights(h, m) { garlands.forEach(g => g.setLights(h, m)) },
    tick(t, dt, pl, playing) {
      const d = Math.hypot(pl.x - H.x0, pl.z), open = d < 3.4 ? 1 : 0
      doorA = damp(doorA, open, 6, dt); hinge.rotation.y = doorA * -1.85
      lit = damp(lit, target * power, 2.2, dt); uLit.value = lit
      const fl2 = 0.82 + 0.12 * Math.sin(t * 9.7) * Math.sin(t * 6.1) + 0.08 * Math.sin(t * 17.3)
      fireLight.intensity = 12 * fl2 * lit; fireLight.position.z = Math.sin(t * 7.1) * 0.05; fireLight.position.y = F + 0.55 + Math.sin(t * 5.3) * 0.03; LIT.uBkFire.value.setRGB(1, 0.4, 0.13).multiplyScalar(fl2 * lit)
      embers.material.emissiveIntensity = 0.15 + lit * (1.3 + 0.3 * Math.sin(t * 2.3))
      if (playing) disc.rotation.y = -t * 3.4
      const q = 0.93 + 0.07 * Math.sin(t * 8.1) * Math.sin(t * 5.7); porchLamps.forEach(s => s.scale.setScalar(1.3 * q)); porchLight.intensity = 13 * q * outdoor
      ticks.forEach(f => f(t))
    }
  }
}

export async function loadModels(onProgress) {
  const L = new THREE.GLTFLoader(), out = {}
  const files = { lantern: 'wooden_lantern_01', shelf: 'wooden_bookshelf_worn', candle: 'brass_candleholders' }
  const props = loadProps().catch(e => { console.warn('摆件没有载入', e); return { list: {}, tex: {} } })
  await Promise.all(Object.entries(files).map(async ([k, f]) => {
    // 摆件只是点缀，取不到时留空，不挡住进屋
    const g = await L.loadAsync(`models/${f}.gltf`).then(r => r.scene, e => { console.warn('摆件没有载入', f, e); return new THREE.Group() })
    g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.material.envMapIntensity = 0.8 } })
    if (k === 'candle') { // 原模型一组三个，只留带烛火的那只大烛台
      const keep = g.getObjectByName('brass_candleholder_01') || g.children[0] || g; keep.position.set(0, 0, 0); const n = new THREE.Group(); n.add(keep); out[k] = n
    } else out[k] = g
    onProgress?.()
  }))
  out.props = await props
  return out
}
