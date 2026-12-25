// 全局共享的时间、光照 uniform、噪声函数与画质档位
import * as THREE from '../vendor/three.bundle.js'

export const U = {
  time: { value: 0 },
  treeColor: { value: new THREE.Color(1, 0.72, 0.36) }, // 树灯当前主色，雪地和冰面都会被它照亮
  treeGlow: { value: 0 }, // 0–1，树成形后亮起
  aurora: { value: 0.7 },
  inside: { value: 0 }, // 0 室外，1 室内
  player: { value: new THREE.Vector3() },
  lantern: { value: new THREE.Color(1, 0.6, 0.25) },
  pixel: { value: 1 } // 点精灵的像素换算：画布高度 / (2·tan(fov/2))
}

export const isTouch = matchMedia('(pointer:coarse)').matches

// 画质阶梯，全部可以在运行中切换。px：场景渲染像素上限（百万），输出时再放大到 out；倒影按每秒次数更新，和帧率无关
export const LEVELS = [
  { px: 0.8, out: 1.8, reflect: 0.29, mist: 4, ao: 0, hz: 30, forest: 0.45, needles: 0.5, snow: 0.35, bloom: 4 },
  { px: 1.0, out: 2.1, reflect: 0.32, mist: 4, ao: 4, hz: 30, forest: 0.6, needles: 0.65, snow: 0.5, bloom: 4 },
  { px: 1.4, out: 2.6, reflect: 0.35, mist: 5, ao: 5, hz: 30, forest: 0.8, needles: 0.8, snow: 0.65, bloom: 4 },
  { px: 2.0, out: 3.4, reflect: 0.4, mist: 6, hz: 60, ao: 7, forest: 1, needles: 1, snow: 1, bloom: 5 },
  { px: 3.2, out: 4.4, reflect: 0.5, mist: 7, ao: 8, hz: 60, forest: 1, needles: 1, snow: 1, bloom: 5 }
]
// 从省到贵的调节阶梯：[档位, 尺寸比例]。各个预设只限定能升到哪里，跟不上目标帧率时都会往下走
export const STEPS = [[0, 0.8], [0, 0.9], [0, 1], [1, 0.86], [1, 1], [2, 0.88], [2, 1], [3, 1], [4, 1]]
export const PRESETS = { high: 8, mid: 6, low: 2 }
export const PACES = [60, 120]

// 按显卡名字猜起步档位，之后由实测帧率修正
export function gpuInfo(gl) {
  let name = ''
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '') } catch {}
  const software = /swiftshader|basic render|llvmpipe|softpipe|software/i.test(name)
  const strong = /rtx|gtx 1[06-9]|rx ?[5-9]\d{3}|apple m\d|arc.*a\d{3}/i.test(name), weak = /intel|uhd|iris|vega|radeon\(tm\) graphics|radeon graphics|adreno|mali|powervr/i.test(name)
  return { name, software, step: software ? 0 : isTouch ? 3 : strong ? 8 : weak ? 4 : 6 }
}

// 可复现的随机数：每次进来树和森林长得一样
export function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619)
  return h >>> 0
}

const fract = v => v - Math.floor(v)
const h2 = (x, y) => fract(Math.sin(x * 127.1 + y * 311.7) * 43758.5453)
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y)
  let fx = x - xi, fy = y - yi
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
  const a = h2(xi, yi), b = h2(xi + 1, yi), c = h2(xi, yi + 1), d = h2(xi + 1, yi + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
export function fbm(x, y, o = 4) {
  let s = 0, a = 0.5
  for (let i = 0; i < o; i++) { s += a * noise2(x, y); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.5 }
  return s
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))

export const NOISE = /* glsl */`
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+vec2(7.1,3.7);a*=.5;}return s;}
`

// 预先算好的可平铺噪声：RG 雪面坡度，B 分形噪声，A 冰裂纹。着色器里取一次贴图，代替几十次噪声运算
export const NOISE_CELLS = 14
let noiseTexture = null
export function noiseTex() {
  if (noiseTexture) return noiseTexture
  const S = 512, C = NOISE_CELLS, r = rng(91), tables = new Map()
  const vnT = (x, y, period, k) => {
    let t = tables.get(k); if (!t) { t = Float32Array.from({ length: period * period }, r); tables.set(k, t) }
    const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    const x0 = xi % period, x1 = (xi + 1) % period, y0 = yi % period * period, y1 = (yi + 1) % period * period
    const a = t[y0 + x0], b = t[y0 + x1], c = t[y1 + x0], d = t[y1 + x1]
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }
  const F = new Float32Array(S * S), H = new Float32Array(S * S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S; let f = 0, a = 0.5
    for (let o = 0, p = C; o < 4; o++, p *= 2, a *= 0.5) f += a * vnT(u * p, v * p, p, o)
    F[y * S + x] = f; H[y * S + x] = f * 0.16 + vnT(u * 90, v * 90, 90, 'g') * 0.022
  }
  const K = 8, pts = Array.from({ length: K * K }, () => [r(), r()]), D = new Uint8Array(S * S * 4), texel = 8.23 / S, wrap = i => (i + S) % S
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, px = x / S * K, py = y / S * K, ix = Math.floor(px), iy = Math.floor(py); let a = 9, b = 9
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { const q = pts[(iy + oy + K) % K * K + (ix + ox + K) % K], dx = ix + ox + q[0] - px, dy = iy + oy + q[1] - py, d = dx * dx + dy * dy; if (d < a) { b = a; a = d } else if (d < b) b = d }
    D[i * 4] = clamp((H[i] - H[y * S + wrap(x + 1)]) / texel * 0.5 + 0.5, 0, 1) * 255
    D[i * 4 + 1] = clamp((H[i] - H[wrap(y + 1) * S + x]) / texel * 0.5 + 0.5, 0, 1) * 255
    D[i * 4 + 2] = F[i] * 255; D[i * 4 + 3] = clamp((Math.sqrt(b) - Math.sqrt(a)) * 4, 0, 1) * 255
  }
  const t = new THREE.DataTexture(D, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true
  return noiseTexture = t
}

// 实景扫描贴图（来源与授权见 client/textures/LICENSE.txt）。天空和雪在搭场景前就要用到，所以先读好
export const SCAN = {}
export async function loadScans(aniso = 4) {
  const tl = new THREE.TextureLoader(), list = { sky: 'sky.jpg', snowN: 'snow_nor.jpg', snowH: 'snow_disp.jpg', bark: 'bark.jpg', barkN: 'bark_nor.jpg', fir: 'fir.webp' }
  await Promise.all(Object.entries(list).map(async ([k, f]) => { const t = await tl.loadAsync(new URL('../textures/' + f, import.meta.url).href); t.wrapS = THREE.RepeatWrapping; if (k !== 'sky') t.wrapT = THREE.RepeatWrapping; if (k === 'bark' || k === 'sky' || k === 'fir') t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = k === 'sky' ? 1 : aniso; SCAN[k] = t }))
}
// 实拍的冬日湖面天空，太阳的位置转到月亮上，按月夜曝光
export const SKY_PHOTO = `
uniform sampler2D uPhoto;
vec3 photoSky(vec3 d){
  float u=fract(.602-(atan(d.x,d.z)-atan(-.52,-.69))/6.28318),v=1.-acos(clamp(d.y,-1.,1.))/1.644;
  vec3 c=textureLod(uPhoto,vec2(u,clamp(v,.002,.998)),0.).rgb;c=c/max(1.-c,.09);
  float l=dot(c,vec3(.25,.55,.2));return vec3(l)*mix(vec3(.55,.72,1.),c/max(l,.01),.35);}`

// 大面积粗糙表面用朗伯光照，环境光折算成一个颜色。比完整的物理材质省一大半计算，粗糙表面几乎看不出差别
export function matte(ambient, o, extra) {
  const m = new THREE.MeshLambertMaterial(o), a = new THREE.Color(...ambient)
  m.onBeforeCompile = s => {
    s.uniforms.uAmb = { value: a }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uAmb;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uAmb;')
    extra?.(s)
  }
  m.customProgramCacheKey = () => 'matte' + (extra ? extra.name : '')
  return m
}

// 织物、皮革、漆面的使用痕迹：按物体坐标叠几层噪声（投影方向斜着穿过物体，任何一面都不会拉出条纹），让颜色和粗糙度不再均匀。amp 明暗起伏，nap 起毛方向的光泽变化
export function aged(m, scale = 3, amp = 0.5, nap = 0.25) {
  const prev = m.onBeforeCompile
  m.onBeforeCompile = (s, r) => {
    prev?.call(m, s, r); s.uniforms.uAgeN = { value: noiseTex() }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAge;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAge=position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAge;uniform sampler2D uAgeN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 ag=vAge*${scale.toFixed(2)};vec2 aq=vec2(ag.x-ag.z,ag.y-(ag.x+ag.z)*.5);float ageA=texture2D(uAgeN,aq*.12).b,ageB=texture2D(uAgeN,aq*.63+.37).b,ageC=texture2D(uAgeN,aq*3.1).b;
      diffuseColor.rgb*=max(.12,1.+${amp.toFixed(2)}*((ageA-.47)*3.2+(ageB-.47)*2.+(ageC-.47)*1.3));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+${nap.toFixed(2)}*((ageB-.47)*2.+(ageC-.47)*1.5),.05,1.);`)
  }
  const key = m.customProgramCacheKey?.bind(m) || (() => ''); m.customProgramCacheKey = () => key() + '|aged' + [scale, amp, nap]
  return m
}

// 合并重合的顶点，让棱边两侧共用法线
export function weld(g) {
  const p = g.attributes.position, seen = new Map(), out = [], index = [], src = g.index
  const id = i => { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 2000)).join(); if (!seen.has(k)) { seen.set(k, out.length / 3); out.push(p.getX(i), p.getY(i), p.getZ(i)) } return seen.get(k) }
  for (let i = 0; i < src.count; i++) index.push(id(src.getX(i)))
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3)).setIndex(index)
}

// 把不会动的网格按材质合并，几百次绘制变成几十次。skip 返回 true 的节点及其子树保持原样
export function mergeStatic(root, skip = () => false) {
  root.updateMatrixWorld(true)
  const inv = root.matrixWorld.clone().invert(), sets = new Map(), out = [], gone = []
  const walk = o => {
    if (!o.visible || o !== root && skip(o)) return
    if (o.isMesh && !o.isInstancedMesh && !o.isReflector && !o.isSkinnedMesh && !Array.isArray(o.material) && !o.material.transparent && !o.children.length) {
      const k = [o.material.uuid, o.castShadow, o.receiveShadow, o.layers.mask, o.renderOrder].join()
      if (!sets.has(k)) sets.set(k, []); sets.get(k).push(o)
    }
    o.children.forEach(walk)
  }
  walk(root)
  for (const list of sets.values()) {
    if (list.length < 2) continue
    const geos = list.map(o => {
      const src = o.geometry, g = new THREE.BufferGeometry(), n = src.attributes.position.count
      for (const [k, d] of [['position', 3], ['normal', 3], ['uv', 2], ...(list[0].material.vertexColors ? [['color', 3]] : [])]) {
        const a = src.attributes[k], q = new Float32Array(n * d)
        if (k === 'color') q.fill(1)
        if (a) for (let i = 0; i < n; i++) for (let j = 0; j < d; j++) q[i * d + j] = a.getComponent(i, j)
        g.setAttribute(k, new THREE.BufferAttribute(q, d))
      }
      g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i))
      return g.applyMatrix4(o.matrixWorld.clone().premultiply(inv))
    })
    const m = new THREE.Mesh(THREE.mergeGeometries(geos), list[0].material)
    m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow; m.layers.mask = list[0].layers.mask; m.renderOrder = list[0].renderOrder
    root.add(m); out.push(m); gone.push(...list)
  }
  gone.forEach(o => o.removeFromParent())
  return out
}

// 柔光圆点贴图，火花、光晕、烟都用它
function radial(stops, size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  stops.forEach(([o, a]) => r.addColorStop(o, `rgba(255,255,255,${a})`))
  g.fillStyle = r; g.fillRect(0, 0, size, size)
  return new THREE.CanvasTexture(c)
}
export const TEX = {
  glow: radial([[0, 1], [0.12, 0.55], [0.35, 0.16], [0.7, 0.03], [1, 0]]),
  soft: radial([[0, 0.9], [0.4, 0.5], [0.75, 0.12], [1, 0]])
}

export function glowSprite(color, size, intensity = 1) {
  const m = new THREE.SpriteMaterial({ map: TEX.glow, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
  m.color.set(color).multiplyScalar(intensity)
  const s = new THREE.Sprite(m)
  s.scale.setScalar(size)
  return s
}

export function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
