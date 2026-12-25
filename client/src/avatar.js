// 冬夜旅人：真人比例的头、脸和手，照片级的脸和衣服，针织围巾和提灯。腿脚用反向运动学踩实地面，不打滑
import * as THREE from '../vendor/three.bundle.js'
import { U, canvasTex, glowSprite, damp, clamp, smooth, TEX, noiseTex, noise2 } from './core.js'
import { floorAt } from './player.js'
import { loadHuman } from './human.js'
import { motionPack, samplePose } from './motion.js'

export const HATS = [['beanie', '羊毛针织帽'], ['santa', '酒红尖帽'], ['antlers', '细枝发冠'], ['earmuffs', '银质额环'], ['none', '不戴帽子']]
export const HAIRS = [['wavy', '女 · 长发'], ['bob', '女 · 短发'], ['fringe', '女 · 刘海'], ['tied', '女 · 盘发'], ['short', '男 · 寸头'], ['curls', '男 · 卷发'], ['dark', '男 · 黑发'], ['beard', '男 · 络腮胡']]
export const HAIR_COLORS = [['#3a241b', '天然'], ['#0f0d0e', '黑'], ['#5a3a22', '栗'], ['#8a6238', '金棕'], ['#6e6a66', '灰']]
export const DEFAULT_OUTFIT = { coat: '#a3182c', scarf: '#f3dec0', hat: 'beanie', hairStyle: 'wavy', hairColor: '#3a241b' }
// 用动作捕捉播放的动作
export const CLIPS = new Set(['dance', 'dance2', 'dance3', 'clap', 'cheer', 'laugh', 'wave', 'photo', 'talk', 'nod'])
const MEN = new Set(['short', 'curls', 'dark', 'beard']), WHO = new Set(HAIRS.map(q => q[0]))

// 每个人一套网格和贴图，用到谁才下载谁；同一个人的数据所有角色共用
const kit = { people: {}, wait: {} }, url = u => new URL('../' + u, import.meta.url).href
async function tex(u, srgb = true, repeat = false) {
  let t = await new THREE.TextureLoader().loadAsync(url(u))
  if (kit.half && t.image.width > 1024) { const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(t.image, 0, 0, 1024, 1024); t = new THREE.CanvasTexture(c) } // 手机上减半，省显存
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = kit.aniso; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t
}
function loadPerson(who) {
  return kit.wait[who] ??= (async () => {
    const M = 'models/man_' + who, human = await loadHuman(url(M + '.bin')), [body, bodyN, head, headN, mask, trim] = await Promise.all([tex(M + '_body.webp'), tex(M + '_body_n.webp', false), tex(M + '_head.webp'), tex(M + '_head_n.webp', false), tex(M + '_mask.webp', false), tex(M + '_trim.webp')])
    return kit.people[who] = { ...human, tex: { body, bodyN, head, headN, mask, trim } }
  })().catch(e => { delete kit.wait[who]; throw e })
}
export async function loadPeople(aniso = 4, half = false, first = 'wavy') {
  Object.assign(kit, { aniso, half }); const [tweed, rib] = await Promise.all([tex('textures/tweed.jpg', false, true), tex('textures/rib.jpg', false, true), loadPerson(WHO.has(first) ? first : 'wavy')]); Object.assign(kit, { tweed, rib })
}
loadPeople.more = who => Promise.all(who.map(loadPerson))

// 织物：粗花呢或罗纹针织。纹理同时控制颜色深浅和凹凸，朝上的面积一层薄雪
function cloth(map, env, repeat, bump, snow, contrast = '2.') {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, envMap: env, envMapIntensity: 1.3, side: THREE.DoubleSide }); m.defines = { USE_UV: '' }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uCloth: { value: map }, uFuzz: { value: noiseTex() }, uIn: U.inside })
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uCloth,uFuzz;uniform float uIn;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 cq=vUv*vec2(${repeat});float ct=texture2D(uCloth,cq).r;vec4 cw=texture2D(uFuzz,cq*.13),cf=texture2D(uFuzz,cq*.9);
      diffuseColor.rgb*=pow(ct*1.7,${contrast})*(.62+.8*cw.b)+.03;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);float h=ct*${bump}+cf.b*.0016,hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float d=dot(dx,r1);normal=normalize(abs(d)*normal-sign(d)*(hx*r1+hy*r2));}
      {float up=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz),sn=smoothstep(.62,.95,up+(cf.b-.5)*.5+(cw.b-.5)*.4)*${snow}*(1.-uIn);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.68,.76),sn);}`)
      // 布料边缘的细绒会兜住一圈光
      .replace('#include <opaque_fragment>', 'outgoingLight*=1.+.55*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'cloth' + repeat + bump + snow + contrast
  return m
}
// 发丝和眉毛的边缘按透明度随机取舍，时间累积后就是柔和的半透明，不用排序
const HAIR = `#ifdef USE_ALPHATEST
  if(diffuseColor.a<.12+.76*fract(52.9829*fract(dot(gl_FragCoord.xy+fract(uTime*7.31)*vec2(47.,17.),vec2(.06711056,.00583715)))))discard;
#endif`
const BUMP = h => `{vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);float h=${h},hx=dFdx(h),hy=dFdy(h);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float d=dot(dx,r1);normal=normalize(abs(d)*normal-sign(d)*(hx*r1+hy*r2));}`
// 照片贴图的衣服和头：外套和头发按遮罩染色，染色时保留原来的布纹和发丝明暗。u.tint 的第四位是染色强度
function photoMat(kind, env) {
  const head = kind === 'head', u = { uMask: { value: null }, uTint: { value: new THREE.Vector4(1, 1, 1, 0) }, uLum: { value: 0.1 }, uFuzz: { value: null } }
  const m = new THREE.MeshStandardMaterial({ roughness: head ? 0.5 : 0.86, envMap: env, envMapIntensity: head ? 1.35 : 1.15, side: head ? THREE.FrontSide : THREE.DoubleSide }); m.userData.u = u
  m.onBeforeCompile = s => {
    u.uFuzz.value = noiseTex(); Object.assign(s.uniforms, u, { uIn: U.inside })
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uMask,uFuzz;uniform vec4 uTint;uniform float uLum,uIn;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      vec4 mk=texture2D(uMask,vMapUv);float dy0=mk.${head ? 'g' : 'r'}*uTint.a,lm=dot(diffuseColor.rgb,vec3(.3,.55,.15))/uLum;
      diffuseColor.rgb=mix(diffuseColor.rgb,uTint.rgb*min(lm,2.6),dy0);vec4 po=texture2D(uFuzz,vMapUv*31.),pf=texture2D(uFuzz,vMapUv*7.);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (head ? `if(mk.b<.5&&mk.g<.4)${BUMP('po.b*.0005')}` : `${BUMP('po.b*.0009')}
      {float up=dot(normal,(viewMatrix*vec4(0.,1.,0.,0.)).xyz),sn=smoothstep(.72,.98,up+(po.b-.5)*.4+(pf.b-.5)*.4)*.4*(1.-uIn);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.68,.76),sn);}`))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (head ? 'roughnessFactor=mix(mix(.4+.24*pf.b+.12*po.b,.62,mk.g),.06,smoothstep(.4,.6,mk.b));' : 'roughnessFactor=mix(roughnessFactor,.95,mk.r)-.12*po.b;'))
      // 皮下散射：明暗交界处透出一点血色；布料边缘的细绒兜住一圈光
      .replace('#include <opaque_fragment>', (head ? `if(mk.b<.5&&mk.g<.4){float lu=dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.33))/max(dot(diffuseColor.rgb,vec3(.33)),.01);outgoingLight+=diffuseColor.rgb*vec3(.10,.022,.012)*smoothstep(0.,.12,lu)*(1.-smoothstep(.12,.6,lu));}` : 'outgoingLight*=1.+.4*pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.5);') + '\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'photo' + kind
  return m
}
const loop = (f, n = 20) => new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => new THREE.Vector3(...f(i / n * Math.PI * 2))), true)
// 沿闭合曲线扫出扁圆截面：围巾、帽檐、腰带
function sweep(f, w, h, n = 72, m = 14, folds = 0) {
  const P = [], T = [], I = [], a = new THREE.Vector3(), b = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), c = loop(f, 24), L = c.getLength()
  for (let i = 0; i <= n; i++) {
    c.getPointAt(i / n % 1, a); c.getTangentAt(i / n % 1, b); side.crossVectors(up, b).normalize()
    for (let j = 0; j <= m; j++) { const q = j / m * Math.PI * 2, k = 1 + folds * ((noise2(Math.cos(i / n * 6.283) * 3 + 9, Math.sin(i / n * 6.283) * 3 + j / m * 0 + Math.cos(q) * 2 + 5) - 0.5) * 2 + 0.35 * Math.sin(i / n * 44 + Math.cos(q) * 3)), cq = Math.cos(q), sq = Math.sin(q); P.push(a.x + side.x * cq * w * k, a.y + sq * h * k + folds * 0.012 * Math.sin(i / n * 25), a.z + side.z * cq * w * k); T.push(i / n * L, j / m * (w + h) * 3.1) }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * (m + 1) + j, q = p + m + 1; I.push(p, p + 1, q, q, p + 1, q + 1) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals()
  // 首尾相接处共用法线
  const N = g.attributes.normal; for (let j = 0; j <= m; j++) { const e = n * (m + 1) + j; a.fromBufferAttribute(N, j).add(b.fromBufferAttribute(N, e)).normalize(); N.setXYZ(j, a.x, a.y, a.z); N.setXYZ(e, a.x, a.y, a.z) }
  return g
}

const ribbed = g => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i), u.getX(i)); return g } // 罗纹改成竖向
const DOWN = new THREE.Vector3(0, -1, 0)

// 一只脚在步态周期里的位置：着地段匀速后移，正好抵消身体前进；离地段抬起前摆
function footCycle(p, stance, D, lift, out) {
  if (p < stance) {
    const u = p / stance, roll = clamp((u - 0.68) / 0.32, 0, 1)
    out.z = D * (0.5 - u) + roll * roll * 0.035; out.y = roll * roll * 0.075; out.pitch = roll * roll * 0.75 - 0.3 * clamp(1 - u / 0.14, 0, 1)
  } else {
    const u = (p - stance) / (1 - stance), e = u * u * (3 - 2 * u)
    out.z = D * (e - 0.5) + 0.035 * (1 - e); out.y = 0.075 * (1 - u) * (1 - u) + lift * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 1.3); out.pitch = 0.75 * Math.pow(1 - u, 1.5) + lift * 2.4 * Math.sin(Math.PI * u) * (1 - u) - 0.3 * u * u
  }
}
// 带惯性的跟随，会轻微过冲再稳住
class Spring {
  constructor(k, c) { this.k = k; this.c = c; this.x = 0; this.v = 0 }
  step(to, dt) { for (let n = Math.max(1, Math.ceil(dt / 0.017)), h = dt / n; n--;) { this.v += ((to - this.x) * this.k - this.v * this.c) * h; this.x += this.v * h } return this.x }
}

export function createAvatar({ env, envIn = env, lantern, outfit = DEFAULT_OUTFIT, name = '', local = false }) {
  const root = new THREE.Group(), pelvis = new THREE.Group(), spine = new THREE.Group(), chest = new THREE.Group(), body = new THREE.Group(), neck = new THREE.Group(), head = new THREE.Group()
  root.add(pelvis); pelvis.add(spine); spine.add(chest); chest.add(body); body.add(neck); neck.add(head) // body 的坐标就是直立姿势下的角色坐标
  const mk = (geo, mat, p, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; p.add(m); return m }
  const knit = cloth(kit.rib, env, '9.,9.', '.0024', '.3', '.9'), hatKnit = cloth(kit.rib, env, '9.,9.', '.0024', '.45', '.9'), felt = cloth(kit.tweed, env, '3.,3.', '.0012', '.5')
  const leather = new THREE.MeshStandardMaterial({ color: 0x1c120b, roughness: 0.5, envMap: env, envMapIntensity: 0.9 }), metal = new THREE.MeshStandardMaterial({ color: 0x8a6a3c, metalness: 1, roughness: 0.42, envMap: env, envMapIntensity: 1.2 }), silver = new THREE.MeshStandardMaterial({ color: 0xaeb4bc, metalness: 1, roughness: 0.28, envMap: env, envMapIntensity: 1.2 })
  const coat = photoMat('body', env), skin = photoMat('head', env), hair = new THREE.MeshStandardMaterial({ roughness: 0.6, alphaTest: 0.42, side: THREE.DoubleSide, envMap: env, envMapIntensity: 1.2 })
  // 帽子里的头发裁掉，不从帽子里穿出来
  const cut = { value: new THREE.Vector4(0, 1, 0, 99) }, squash = { c: { value: new THREE.Vector3() }, r: { value: new THREE.Vector3(1, 1, 1) }, n: { value: new THREE.Vector3() } }
  // 帽子压住头发：帽檐以上超出帽子的部分收进去
  const press = s => { s.uniforms.uCut = cut; s.uniforms.uHatC = squash.c; s.uniforms.uHatR = squash.r; s.uniforms.uNape = squash.n; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 uCut;uniform vec3 uHatC,uHatR,uNape;').replace('#include <begin_vertex>', '#include <begin_vertex>\n{vec3 hd=position-uHatC;float he=length(hd/uHatR),hk=smoothstep(uCut.w-.035,uCut.w+.012,dot(position,uCut.xyz));if(he>1.)transformed-=hd*(1.-1./he)*hk;\n// 后颈以下的长发掖进围巾\nif(position.z<uNape.z+.03&&position.y<uNape.y){transformed.y=uNape.y;transformed.xz=mix(transformed.xz,uNape.xz,.45);}}') }
  { const f = skin.onBeforeCompile; skin.onBeforeCompile = s => { f(s); press(s) } }
  hair.onBeforeCompile = s => { press(s); s.uniforms.uTint = skin.userData.u.uTint; s.uniforms.uLum = skin.userData.u.uLum; s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;uniform vec4 uCut,uTint;uniform float uTime,uLum;').replace('#include <alphatest_fragment>', HAIR).replace('#include <map_fragment>', 'if(dot(vRest,uCut.xyz)>uCut.w)discard;\n#include <map_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,uTint.rgb*min(dot(diffuseColor.rgb,vec3(.3,.55,.15))/uLum,2.6),uTint.a);') }
  const mats = [coat, knit, hatKnit, felt, leather, metal, silver, skin, hair]

  const legs = [-1, 1].map(s => { const thigh = new THREE.Group(), shin = new THREE.Group(), foot = new THREE.Group(), toe = new THREE.Group(); root.add(thigh, shin, foot); foot.add(toe); return { s, thigh, shin, foot, toe, hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), c: { y: 0, z: 0, pitch: 0 }, lift: 0 } })
  const arms = [-1, 1].map(s => { const clav = new THREE.Group(), up = new THREE.Group(), fore = new THREE.Group(), hand = new THREE.Group(), f1 = new THREE.Group(), f2 = new THREE.Group(), th1 = new THREE.Group(), th2 = new THREE.Group(); body.add(clav, up); up.add(fore); fore.add(hand); hand.add(f1, th1); f1.add(f2); th1.add(th2); return { s, clav, up, fore, hand, f1, f2, th1, th2, grip: 0.25 } })
  const eyeL = new THREE.Group(), eyeR = new THREE.Group(); head.add(eyeL, eyeR)

  // 身材数据，换人时更新
  let HIP = 0.85, THIGH = 0.4, SHIN = 0.38, ANKLE = 0.07, HX = 0.1, rings = [], who = '', person = null, UP_L = 0.24, FORE_L = 0.26
  const hats = {}, gear = new THREE.Group(), hatG = new THREE.Group(); body.add(gear); head.add(hatG)
  // 外套在某高度、某方向上的外沿，下摆和围巾不会越过它
  function coatR(y, x, z) {
    if (y < 0.7) return 0
    const n = rings.length, a = (Math.atan2(x, z) / Math.PI + 1) * 12 - 0.5, i = Math.floor(a), f = a - i, i0 = (i + 24) % 24 + 1, i1 = (i + 25) % 24 + 1
    let k = 0; while (k < n - 2 && rings[k + 1][0] > y) k++
    const A = rings[k], B = rings[k + 1], t = clamp((A[0] - y) / (A[0] - B[0]), 0, 1), r = (A[i0] * (1 - f) + A[i1] * f) * (1 - t) + (B[i0] * (1 - f) + B[i1] * f) * t
    return r * smooth(0.7, 0.78, y)
  }
  const up0 = [new THREE.Vector3(), new THREE.Vector3()]
  let meshes = [], morphs = [], want = null, bone = {}
  const saved = new Map()
  function dress(w) {
    if (w === who) return; who = w; person = kit.people[w]; const R = Object.fromEntries(person.bones.map((b, i) => [b, new THREE.Vector3(...person.rest[i])])), V = (a, b) => R[a].clone().sub(R[b])
    HIP = R.thighL.y; HX = R.thighL.x; THIGH = HIP - R.shinL.y; SHIN = R.shinL.y - R.footL.y; ANKLE = R.footL.y - person.floor; rings = person.rings; UP_L = R.upL.y - R.foreL.y; FORE_L = R.foreL.y - R.handL.y + 0.07
    pelvis.position.set(0, HIP, 0); spine.position.copy(R.spine).y -= HIP; chest.position.copy(V('chest', 'spine')); body.position.copy(R.chest).negate(); neck.position.copy(R.neck); head.position.copy(V('head', 'neck'))
    eyeL.position.copy(V('eyeL', 'head')); eyeR.position.copy(V('eyeR', 'head'))
    const G = { pelvis, spine, chest, neck, head, eyeL, eyeR }
    arms.forEach((a, i) => { const s = i ? 'L' : 'R'; a.clav.position.copy(R['clav' + s]); a.up.position.copy(R['up' + s]); a.fore.position.copy(V('fore' + s, 'up' + s)); a.hand.position.copy(V('hand' + s, 'fore' + s)); a.f1.position.copy(V('f1' + s, 'hand' + s)); a.f2.position.copy(V('f2' + s, 'f1' + s)); a.th1.position.copy(V('th1' + s, 'hand' + s)); a.th2.position.copy(V('th2' + s, 'th1' + s)); for (const k of ['clav', 'up', 'fore', 'hand', 'f1', 'f2', 'th1', 'th2']) G[k + s] = a[k] })
    arms.forEach((a, i) => up0[i].copy(a.up.position)); legs.forEach((l, i) => { const s = i ? 'L' : 'R'; l.toe.position.copy(V('toe' + s, 'foot' + s)); for (const k of ['thigh', 'shin', 'foot', 'toe']) G[k + s] = l[k] })
    // 控制组就是骨头：直立姿势下没有旋转，所以逆矩阵只有平移
    const sk = new THREE.Skeleton(person.bones.map(b => G[b]), person.bones.map(b => new THREE.Matrix4().makeTranslation(b === 'pelvis' ? 0 : -R[b].x, b === 'pelvis' ? -HIP : -R[b].y, b === 'pelvis' ? 0 : -R[b].z)))
    bone = G; saved.clear()
    for (const m of meshes) root.remove(m); meshes = []; morphs = []
    const put = (part, mat) => { const m = new THREE.SkinnedMesh(person.parts[part], mat); m.bind(sk, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.3); m.castShadow = true; m.receiveShadow = false; root.add(m); meshes.push(m); if (m.morphTargetInfluences) morphs.push([m.morphTargetInfluences, person.parts[part].userData.morphs]) }
    const T = person.tex; coat.map = T.body; coat.normalMap = T.bodyN; skin.map = T.head; skin.normalMap = T.headN; hair.map = T.trim; coat.userData.u.uMask.value = skin.userData.u.uMask.value = T.mask; coat.userData.u.uLum.value = person.lum[0]; skin.userData.u.uLum.value = person.lum[1]
    put('body', coat); put('head', skin); if (person.parts.trim) put('trim', hair)
    buildGear(R); warm = false; root.userData.skeleton = sk
  }

  // 围巾和帽子，按这个人的身材生成
  function buildGear(R) {
    for (const g of [gear, hatG]) while (g.children.length) { const c = g.children[0]; c.traverse(o => o.geometry?.dispose()); g.remove(c) }
    const n = R.neck, big = MEN.has(who) ? 1.08 : 1
    mk(sweep(a => [Math.sin(a) * 0.092 * big, n.y + 0.012 - 0.035 * Math.max(0, Math.cos(a)) - 0.004 * Math.sin(a), n.z + 0.012 + Math.cos(a) * 0.088 * big], 0.027, 0.045, 84, 16, 0.13), knit, gear)
    mk(sweep(a => [Math.sin(a) * 0.12 * big, n.y - 0.034 - 0.055 * Math.max(0, Math.cos(a)) + 0.012 * Math.sin(a), n.z + 0.018 + Math.cos(a) * 0.118 * big], 0.03, 0.044, 84, 16, 0.15), knit, gear)
    // 头顶尺寸：从皮肤网格量出头骨的中心和半径
    const P = person.parts.head.attributes.position, lo = new THREE.Vector3(9, 9, 9), hi = new THREE.Vector3(-9, -9, -9), y0 = R.eyeL.y + 0.035, v = new THREE.Vector3()
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); if (v.y > y0) { lo.min(v); hi.max(v) } }
    lo.z = hi.z - Math.min(hi.z - lo.z, 0.216); const c = lo.clone().add(hi).multiplyScalar(0.5).sub(R.head), rx = Math.min((hi.x - lo.x) / 2 + 0.008, 0.09), rz = Math.min((hi.z - lo.z) / 2 + 0.008, 0.109), top = Math.min(hi.y, R.eyeL.y + 0.135) - R.head.y, base = y0 - 0.004 - R.head.y
    hatG.userData.cut = [base + R.head.y + 0.004, c.z + R.head.z]; squash.n.value.set(n.x, n.y - 0.045, n.z); squash.c.value.set(c.x + R.head.x, base + R.head.y, c.z + R.head.z); squash.r.value.set(rx - 0.004, top - base + 0.012, rz - 0.004)
    const dome = (tall, slump, mat, g, puff = 0) => {
      const s = new THREE.SphereGeometry(1, 48, 22, 0, Math.PI * 2, 0, Math.PI / 2), p = s.attributes.position, uv = s.attributes.uv
      for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const b = 1 + puff * Math.sin(Math.min(1, y * 1.6) * Math.PI) + (noise2(x * 4 + 3, z * 4 + y * 5) - 0.5) * 0.07 * y, u = uv.getX(i), q = uv.getY(i); p.setXYZ(i, c.x + x * rx * b, base + y * (top - base + tall), c.z + z * rz * b - slump * y * y); uv.setXY(i, q * 0.3, u * 0.55) }
      s.computeVertexNormals(); const N = s.attributes.normal; for (let j = 0; j < 23; j++) { const a = j * 49; N.setXYZ(a + 48, N.getX(a), N.getY(a), N.getZ(a)) } return mk(s, mat, g)
    }
    const tilt = (g, a) => { g.rotation.x = a; g.position.set(0, base * (1 - Math.cos(a)) + c.z * Math.sin(a), -base * Math.sin(a) + c.z * (1 - Math.cos(a))) }
    const band = (h, w, mat, g, up = 0, gap = 0.004) => mk(ribbed(sweep(a => [c.x + Math.sin(a) * (rx + gap), base + up, c.z + Math.cos(a) * (rz + gap)], w, h, 72, 12)), mat, g)
    { const g = hats.beanie = new THREE.Group(); dome(0.034, 0.022, hatKnit, g, 0.09); band(0.023, 0.0045, hatKnit, g, 0.012, 0.0015); tilt(g, -0.2) }
    { const g = hats.santa = new THREE.Group(), curve = new THREE.CatmullRomCurve3([[0, base, 0], [0, top - 0.02, -0.005], [0.006, top + 0.1, -0.05], [0.03, top + 0.13, -0.13], [0.055, top + 0.05, -0.19]].map(q => new THREE.Vector3(c.x + q[0], q[1], c.z + q[2]))), t = new THREE.TubeGeometry(curve, 36, 1, 28), p = t.attributes.position, o = new THREE.Vector3()
      for (let i = 0; i <= 36; i++) { curve.getPointAt(i / 36, o); const f = i / 36, k = Math.pow(1 - f, 0.75) + 0.05; for (let j = 0; j <= 28; j++) { const e = i * 29 + j, w = 1 + (noise2(i * 0.35, j * 0.5) - 0.5) * 0.22; p.setXYZ(e, o.x + (p.getX(e) - o.x) * rx * 1.04 * k * w, o.y + (p.getY(e) - o.y) * rx * 0.9 * k * w, o.z + (p.getZ(e) - o.z) * rz * 1.04 * k * w) } }
      t.computeVertexNormals(); mk(t, felt, g); band(0.022, 0.013, knit, g, 0.008); tilt(g, -0.2) }
    { const g = hats.antlers = new THREE.Group(), limb = (q, r0, r1) => { const cv = new THREE.CatmullRomCurve3(q.map(e => new THREE.Vector3(...e))), t = new THREE.TubeGeometry(cv, 14, r0, 7), a = t.attributes.position; for (let i = 0; i <= 14; i++) { cv.getPointAt(i / 14, v); const k = 1 + (r1 / r0 - 1) * i / 14; for (let j = 0; j <= 7; j++) { const e = i * 8 + j; a.setXYZ(e, v.x + (a.getX(e) - v.x) * k, v.y + (a.getY(e) - v.y) * k, v.z + (a.getZ(e) - v.z) * k) } } mk(t, metal, g) }
      band(0.003, 0.003, metal, g, 0.026, -0.006); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = s * (0.35 + i * 0.42), x = Math.sin(a) * rx, z = Math.cos(a) * rz + c.z, l = 0.075 - Math.abs(i - 1) * 0.014; limb([[x, base + 0.02, z], [x * 1.12 + s * 0.006, base + 0.02 + l * 0.6, z + 0.004], [x * 1.1 + s * 0.016, base + 0.022 + l, z - 0.012]], 0.0032, 0.0008); limb([[x * 1.08, base + 0.02 + l * 0.42, z], [x * 1.2 + s * 0.01, base + 0.02 + l * 0.75, z + 0.012]], 0.0019, 0.0006) } tilt(g, -0.1) }
    { const g = hats.earmuffs = new THREE.Group(); band(0.005, 0.002, silver, g, 0.02, -0.007); const j = mk(new THREE.OctahedronGeometry(0.0085, 1), new THREE.MeshStandardMaterial({ color: 0x9cc4e8, roughness: 0.08, metalness: 0.2, envMap: env, envMapIntensity: 2.4 }), g, c.x, base + 0.02, c.z + rz - 0.003); j.scale.set(0.8, 1.25, 0.5); tilt(g, -0.16) }
    for (const k in hats) hatG.add(hats[k])
  }

  // 围巾垂在胸前的一段
  const N = 8, seg = 0.062, nodes = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), o: new THREE.Vector3() }))
  // 截面四条边各用一对顶点，棱角分明；厚约一厘米半
  const rg = new THREE.BufferGeometry(), rp = new Float32Array(N * 8 * 3)
  { const idx = [], uv = []; for (let i = 0; i < N; i++) { uv.push(i * seg, 0, i * seg, 0.13, i * seg, 0, i * seg, 0.02, i * seg, 0.13, i * seg, 0, i * seg, 0, i * seg, 0.02); if (i < N - 1) for (let e = 0; e < 8; e += 2) { const p = i * 8 + e; idx.push(p, p + 1, p + 8, p + 1, p + 9, p + 8) } else { const p = i * 8; idx.push(p, p + 1, p + 4, p, p + 4, p + 5) } } rg.setIndex(idx); rg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)) }
  rg.setAttribute('position', new THREE.BufferAttribute(rp, 3)); rg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N * 24), 3))
  const ribbon = new THREE.Mesh(rg, knit); ribbon.frustumCulled = false; ribbon.castShadow = true // 世界坐标，由外部加入场景
  const tail = new THREE.Group(); tail.add(ribbon)
  let warm = false

  // 手里的提灯
  const lamp = new THREE.Group(); arms[1].fore.add(lamp); let lampSide = 1, hug = 0
  const lm = lantern.clone(true); lm.scale.setScalar(0.62); lm.position.y = -0.245; lamp.add(lm)
  const lg = glowSprite('#ffa040', 0.5, 0.55); lg.position.y = -0.13; lamp.add(lg)
  let light = null
  if (local) { light = new THREE.PointLight(0xffb676, 1.8, 8, 1.6); root.add(light) }

  // 名牌
  let tag = null
  function setName(n, voice = false) {
    if (tag) { tag.material.map.dispose(); tag.material.dispose(); root.remove(tag); tag = null }
    if (!n) return
    const t = canvasTex(512, 96, (g, w, h) => { g.font = '42px "XiaoWei","Songti SC",serif'; g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 14; g.fillStyle = '#fff1d2'; g.fillText((voice ? '♪ ' : '') + n, w / 2, h / 2 + 14) })
    tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false })); tag.scale.set(1.3, 0.244, 1); tag.position.y = 2.05; tag.renderOrder = 7; root.add(tag)
  }
  setName(name)

  // 用户选的颜色压成染过的羊毛：降低饱和度和亮度
  const dye = (m, c, k, g) => { m.color.set(c); const q = m.color, l = q.r * 0.3 + q.g * 0.55 + q.b * 0.15; q.lerp(new THREE.Color(l, l, l), g).multiplyScalar(k) }
  function applyOutfit(o = {}) {
    const q = { ...DEFAULT_OUTFIT, ...o }, w = WHO.has(q.hairStyle) ? q.hairStyle : 'wavy'; want = q
    // 还没下载过的人先沿用现在的样子，下载好再换
    if (kit.people[w]) dress(w); else { loadPerson(w).then(() => { if (want === q) applyOutfit(q) }, () => {}); dress(who || Object.keys(kit.people)[0]) }
    const paint = (m, c, k, g, a) => { dye(m, c, k, g); m.userData.u.uTint.value.set(m.color.r, m.color.g, m.color.b, a); m.color.setRGB(1, 1, 1) }
    paint(coat, q.coat, 0.42, 0.3, 0.94); paint(skin, q.hairColor, 1.1, 0.1, q.hairColor === DEFAULT_OUTFIT.hairColor ? 0 : 0.85); dye(felt, q.coat, 0.55, 0.3); dye(knit, q.scarf, 0.62, 0.25); dye(hatKnit, q.scarf, 0.42, 0.45)
    for (const k in hats) hats[k].visible = k === q.hat
    const [y, z] = hatG.userData.cut, on = q.hat === 'beanie' || q.hat === 'santa'; cut.value.set(0, 1, on ? -0.14 : 0, on ? y - 0.14 * z : 99)
  }
  applyOutfit(outfit)
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.25), new THREE.MeshBasicMaterial({ map: TEX.soft, color: 0x000309, transparent: true, opacity: 0.6, depthWrite: false, fog: false })); blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; blob.renderOrder = 1; root.add(blob)

  let cycle = 0, sit = 0, blink = 2, glance = 1, joy = 0.3, emote = '', emoteT = 0, prevYaw = 0, air = 0, lastVy = 0, tuckK = 0, first = true
  const last = new THREE.Vector3(), carry = new THREE.Vector3(), vel = new THREE.Vector2(), lv = new THREE.Vector2(), pv = new THREE.Vector2(), acc = new THREE.Vector2()
  const pitchS = new Spring(95, 12), rollS = new Spring(95, 12), crouch = new Spring(190, 17), twist = new Spring(120, 13), penX = new Spring(42, 1.9), penZ = new Spring(42, 1.9), headY = new Spring(90, 14)
  const tmp = new THREE.Vector3(), w1 = new THREE.Vector3(), nrm = new THREE.Vector3(), dir = new THREE.Vector3(), pole = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), eu = new THREE.Euler(), lampPos = new THREE.Vector3(), local3 = new THREE.Vector3()
  const gz = new THREE.Vector2(), legR = legs.map(() => [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()])
  // 双手可以伸向世界里的某个点：击掌、牵手、拥抱、托灯。k 为 0 时回到平常的摆臂
  const reach = [0, 1].map(() => ({ p: new THREE.Vector3(), k: 0, e: [new THREE.Euler(), new THREE.Euler()], was: 0 })), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), hand3 = new THREE.Vector3(), elbow = new THREE.Vector3()
  function reachArm(a, r, s) {
    r.e[0].copy(a.up.rotation); r.e[1].copy(a.fore.rotation); r.was = r.k > 0.001; if (!r.was) return
    hand3.copy(r.p); body.worldToLocal(hand3).sub(a.up.position); let d = hand3.length(); const m = UP_L + FORE_L - 0.006; if (d > m) { hand3.multiplyScalar(m / d); d = m } if (d < 0.12) { hand3.multiplyScalar(0.12 / (d || 1)); d = 0.12 }
    dir.copy(hand3).normalize(); const q = (UP_L * UP_L - FORE_L * FORE_L + d * d) / (2 * d), h = Math.sqrt(Math.max(0, UP_L * UP_L - q * q)); pole.set(s * 0.75, -1, -0.25); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); elbow.copy(dir).multiplyScalar(q).addScaledVector(pole, h)
    qa.setFromUnitVectors(DOWN, w1.copy(elbow).normalize()); w1.subVectors(hand3, elbow).applyQuaternion(qb.copy(qa).invert()).normalize(); qb.setFromUnitVectors(DOWN, w1); a.up.quaternion.slerp(qa, r.k); a.fore.quaternion.slerp(qb, r.k)
  }

  // 身体在某高度、某方向上的外沿，下摆和围巾不会越过它。坐标为角色局部
  function hull(x, y, z, extra) {
    const d = Math.hypot(x, z) || 1e-4, nx = x / d, nz = z / d; let r = coatR(y, x, z)
    for (const L of legR) for (let k = 0; k < 2; k++) { const a = L[k], b = L[k + 1]; if (y > a.y + 0.05 || y < b.y - 0.15) continue; const t = clamp((a.y - y) / Math.max(a.y - b.y, 0.001), 0, 1), w = k ? 0.072 - 0.012 * t : 0.094 - 0.022 * t, cx = a.x + (b.x - a.x) * t, cz = a.z + (b.z - a.z) * t, q = nx * cz - nz * cx, h = w * w - q * q; if (h > 0) r = Math.max(r, cx * nx + cz * nz + Math.sqrt(h)) }
    return (r + extra) / d
  }

  // 动作捕捉叠在程序动作上：站着时是自然的重心变化，做动作时接管全身。脚仍用反向运动学踩住地面
  const idlePose = {}, clipPose = {}, ankleM = new THREE.Vector3(), kneeM = new THREE.Vector3(), hipM = new THREE.Vector3()
  let kIdle = 0, clipName = '', clipT = 0, kClip = 0, lookIn = 9, hover = 0, idleT = Math.random() * 9
  const undo = () => { for (const [g, q] of saved) if (q.on) { g.quaternion.copy(q); q.on = false } }
  function layer(P, pack, k, armFree) {
    if (k < 0.002) return; const leg = THIGH + SHIN, N = pack.bones.length
    hipM.copy(pelvis.position); pelvis.position.lerp(tmp.set(P.o[0] * leg, HIP + P.o[1] * leg, P.o[2] * leg), k)
    for (let i = 0; i < N; i++) {
      const n = pack.bones[i], g = bone[n], s = n.endsWith('L') ? 1 : n.endsWith('R') ? 0 : -1; if (s >= 0 && !armFree[s] && /^(up|fore|hand|f1|f2|th1|th2|clav)/.test(n) || /^(thigh|shin)/.test(n)) continue
      let q = saved.get(g); if (!q) saved.set(g, q = new THREE.Quaternion()); if (!q.on) { q.copy(g.quaternion); q.on = true }
      g.quaternion.slerp(q1.fromArray(P.q, i * 4), n === 'neck' || n === 'head' ? k * P.head : k)
    }
    legs.forEach((L, i) => {
      const S = i ? 'L' : 'R', at = b => q2.fromArray(P.q, pack.bones.indexOf(b + S) * 4), px = P.o[0] * leg, py = HIP + P.o[1] * leg, pz = P.o[2] * leg
      ankleM.set(L.s * HX, 0, 0).applyQuaternion(q2.fromArray(P.q, 0)); ankleM.x += px; ankleM.y += py; ankleM.z += pz
      kneeM.copy(DOWN).multiplyScalar(THIGH).applyQuaternion(at('thigh')).add(ankleM); ankleM.copy(DOWN).multiplyScalar(SHIN).applyQuaternion(at('shin')).add(kneeM); ankleM.y += L.lift; kneeM.y += L.lift * 0.5
      L.ankle.lerp(ankleM, k); L.knee.lerp(kneeM, k); L.hip.set(L.s * HX, 0, 0).applyQuaternion(pelvis.quaternion).add(pelvis.position)
      dir.subVectors(L.ankle, L.hip); let d = dir.length(); const max = leg - 0.003; if (d > max) { L.ankle.copy(L.hip).addScaledVector(dir, max / d); d = max }
      dir.normalize(); const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a)); pole.subVectors(L.knee, L.hip); pole.addScaledVector(dir, -pole.dot(dir)); if (pole.lengthSq() < 1e-7) pole.set(0, 0, 1); pole.normalize(); L.knee.copy(L.hip).addScaledVector(dir, a).addScaledVector(pole, h)
      L.thigh.position.copy(L.hip); L.thigh.quaternion.setFromUnitVectors(DOWN, w1.subVectors(L.knee, L.hip).normalize()); L.shin.position.copy(L.knee); L.shin.quaternion.setFromUnitVectors(DOWN, w1.subVectors(L.ankle, L.knee).normalize()); L.foot.position.copy(L.ankle)
    })
  }
  function perform(dt, t, em, still, busy) {
    const pack = motionPack(MEN.has(who) ? 'm' : 'f'); if (!pack) { hover = damp(hover, 0, 6, dt); return }
    let next = CLIPS.has(em) ? em : ''
    if (!next && still > 0.95 && !em && busy < 0.01 && (lookIn -= dt) < 0) { next = 'look'; if (clipName === 'look' && clipT > pack.clips.look.len - 0.5) { lookIn = 9 + Math.random() * 16; next = '' } }
    if (next !== clipName && kClip < 0.04) { clipName = next; clipT = 0; kClip = 0 }
    const c = pack.clips[clipName], on = c && next === clipName && (c.loop || clipT < c.len - 0.35); clipT += dt
    kClip = damp(kClip, on ? still : 0, on ? 6 : 8, dt); if (!on && kClip < 0.03) kClip = 0
    const act = CLIPS.has(clipName) ? kClip : 0; hover = damp(hover, lamp.visible && on && CLIPS.has(clipName) && still > 0.5 ? 1 : 0, 5, dt)
    kIdle = damp(kIdle, em && !CLIPS.has(em) ? 0 : still * (1 - busy), 6, dt); idleT += dt
    const held = !lamp.visible || hover > 0.3 ? 1 : 0, free = [lampSide === 0 ? held : 1, lampSide === 1 ? held : 1]
    samplePose(pack, 'idle', idleT, idlePose).head = 0.5; layer(idlePose, pack, kIdle * (1 - act), free)
    if (c && kClip > 0) { samplePose(pack, clipName, c.loop ? t : clipT, clipPose).head = 1; layer(clipPose, pack, kClip, clipName === 'look' ? free : [1, 1]) }
    // 锁骨转动时上臂跟着走
    const K = Math.max(kIdle, kClip); arms.forEach((a, i) => { const s = i ? 'L' : 'R', q = saved.get(a.clav); if (!up0[i].lengthSq()) return; a.up.position.copy(up0[i]); if (q?.on) { w1.subVectors(up0[i], a.clav.position).applyQuaternion(a.clav.quaternion).add(a.clav.position); a.up.position.lerp(w1, K) } })
  }

  return {
    root, tail, applyOutfit, setName, lampPos,
    getNameSprite: () => tag,
    triggerEmote(n, d = 1.8) { emote = n; emoteT = d },
    reach,
    setLampSide(i) { if (i === lampSide) return; lampSide = i; arms[i].fore.add(lamp) },
    showLamp(v) { lamp.visible = v },
    setHug(k) { hug = k },
    get step() { return cycle * Math.PI * 2 },
    // vy、airborne 用于跳跃；tuck 表示前方贴着东西，把提灯收回身侧
    update(dt, { state = 'idle', lookPitch = 0, lookYaw = 0, emote: remoteEmote = '', vy = 0, airborne = false, tuck = 0 } = {}) {
      dt = Math.max(dt, 0.001); undo()
      if (!local && state !== 'sit') airborne = root.position.y - floorAt(root.position.x, root.position.z) > 0.12
      const near = U.inside.value > 0.5 ? envIn : env; if (coat.envMap !== near) for (const m of mats) { m.userData.k ??= m.envMapIntensity; m.envMap = near; m.envMapIntensity = m.userData.k * (near === envIn && envIn !== env ? 0.45 : 1) }
      const t = U.time.value, yaw = root.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw)
      if (first || last.distanceTo(root.position) > 1.2) { last.copy(root.position); carry.set(0, 0, 0); vel.set(0, 0); pv.set(0, 0); prevYaw = yaw; first = false; warm = false }
      // 用实际位移推算速度，自己和联机好友走同一套动作
      carry.subVectors(root.position, last)
      vel.x = damp(vel.x, (root.position.x - last.x) / dt, local ? 22 : 9, dt); vel.y = damp(vel.y, (root.position.z - last.z) / dt, local ? 22 : 9, dt); last.copy(root.position)
      const speed = state === 'sit' ? 0 : vel.length(), fwd = vel.x * sy + vel.y * cy, side = vel.x * cy - vel.y * sy
      lv.set(side, fwd); acc.x = damp(acc.x, clamp((side - pv.x) / dt, -14, 14), 14, dt); acc.y = damp(acc.y, clamp((fwd - pv.y) / dt, -14, 14), 14, dt); pv.copy(lv)
      let dyaw = yaw - prevYaw; prevYaw = yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); const turn = clamp(dyaw / dt, -7, 7)
      sit = damp(sit, state === 'sit' ? 1 : 0, 6, dt); air = damp(air, airborne ? 1 : 0, airborne ? 12 : 20, dt); tuckK = damp(tuckK, tuck, 9, dt)
      if (emoteT > 0) emoteT -= dt; else emote = ''
      const em = emote || remoteEmote, breath = Math.sin(t * 1.7)

      // 步态：步幅随速度变长，脚的后移速度等于身体速度
      lamp.position.set(0, -(FORE_L - 0.07 + 0.085), 0); const move = smooth(0.12, 0.8, speed) * (1 - air), run = smooth(2.3, 3.9, speed), len = 0.5 + 0.4 * speed, stance = 0.58 - 0.23 * run, D = Math.min(len * stance, 0.84)
      cycle += dt * speed / len * (airborne ? 0.25 : 1)
      const p = cycle - Math.floor(cycle), c0 = Math.cos(p * Math.PI * 2), mid = Math.cos((p - stance / 2) * Math.PI * 4), sideC = Math.cos((p - stance / 2) * Math.PI * 2)
      if (lastVy < -1 && !airborne && vy === 0) crouch.v += Math.min(5, -lastVy) * 0.95; if (vy > 3 && lastVy <= 0.01) crouch.v -= 1.3; lastVy = vy
      const squat = clamp(crouch.step(0, dt), -0.06, 0.24)
      const bob = move * (mid * (0.02 - 0.058 * run) - 0.028 - 0.03 * run)
      const idle = (1 - move) * (1 - sit), shift = Math.sin(t * 0.55) * smooth(0.2, 0.8, Math.abs(Math.sin(t * 0.275)))
      pelvis.position.set(-sideC * 0.026 * move * (1 - run * 0.6) + shift * 0.022 * idle, HIP + bob - squat - 0.012 * idle + breath * 0.003 * idle - sit * (HIP - 0.61), -sit * 0.02 - squat * 0.25)
      const lean = pitchS.step(clamp(acc.y * 0.02, -0.2, 0.2) + move * (0.035 + run * 0.15) - sit * 0.05 + squat * 1.1, dt), roll = rollS.step(clamp(-turn * speed * 0.017 - acc.x * 0.008, -0.24, 0.24), dt), tw = twist.step(-c0 * (0.1 + run * 0.1) * move + clamp(turn * 0.025, -0.15, 0.15), dt)
      const hipYaw = c0 * 0.12 * move
      let bend = lean + hug * 0.07; if (em === 'hit') bend -= 0.26 * Math.sin(clamp(emoteT / 0.6, 0, 1) * Math.PI); if (em === 'bow') bend += 0.62 * Math.sin(clamp(emoteT / 1.8, 0, 1) * Math.PI)
      // 骨盆、腰、胸依次转动：胯跟着腿，肩往反方向
      pelvis.rotation.set(bend * 0.5, hipYaw * 0.8, roll * 0.6 - sideC * 0.03 * move - shift * 0.03 * idle, 'YXZ')
      spine.rotation.set(bend * 0.28 + breath * 0.004 * idle, (tw - hipYaw * 0.8) * 0.45, roll * 0.2 + sideC * 0.018 * move + shift * 0.022 * idle); chest.rotation.set(bend * 0.22 - breath * 0.012 * idle, (tw - hipYaw * 0.8) * 0.55, roll * 0.2 + sideC * 0.014 * move + shift * 0.012 * idle)

      // 双腿
      const vx = speed > 0.05 ? side / speed : 0, vz = speed > 0.05 ? fwd / speed : 1
      legs.forEach((L, i) => {
        footCycle((p + i * 0.5) % 1, stance, D, 0.055 + run * 0.17, L.c)
        const m = move, rx = L.s * (HX * 0.98 - (0.028 + run * 0.02) * move), hx = Math.cos(hipYaw) * L.s * HX, hz = -Math.sin(hipYaw) * L.s * HX
        L.hip.set(hx + pelvis.position.x, pelvis.position.y, hz + pelvis.position.z)
        let fx = rx + vx * L.c.z * m, fz = vz * L.c.z * m + (1 - m) * L.s * 0.025 - 0.015, fy = L.c.y * m, fp = L.c.pitch * m
        // 腾空时一前一后收腿
        fy += air * (0.17 + L.s * 0.05); fz += air * L.s * 0.15; fp += air * 0.5
        fx += sit * (L.s * 0.02); fz += sit * (0.47 - fz); fy += sit * 0.07; fp += sit * 0.3
        if (sit < 0.5 && air < 0.3) { const gx = root.position.x + fx * cy + fz * sy, gz = root.position.z - fx * sy + fz * cy; L.lift = damp(L.lift, clamp(floorAt(gx, gz) - root.position.y, -0.22, 0.22), 18, dt) } else L.lift = damp(L.lift, 0, 10, dt)
        L.ankle.set(fx, ANKLE + fy + L.lift, fz)
        dir.subVectors(L.ankle, L.hip); let d = dir.length(); const max = THIGH + SHIN - 0.004; if (d > max) { L.ankle.copy(L.hip).addScaledVector(dir, max / d); d = max }
        dir.normalize(); const a = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d), h = Math.sqrt(Math.max(0, THIGH * THIGH - a * a))
        pole.set(L.s * 0.12, sit * 0.6, 1); pole.addScaledVector(dir, -pole.dot(dir)).normalize(); L.knee.copy(L.hip).addScaledVector(dir, a).addScaledVector(pole, h)
        L.thigh.position.copy(L.hip); L.thigh.quaternion.setFromUnitVectors(DOWN, w1.subVectors(L.knee, L.hip).normalize())
        L.shin.position.copy(L.knee); L.shin.quaternion.setFromUnitVectors(DOWN, w1.subVectors(L.ankle, L.knee).normalize())
        L.foot.position.copy(L.ankle); L.foot.rotation.set(fp, L.s * 0.1 * (1 - run), 0, 'YXZ'); L.toe.rotation.x = -clamp(fp, 0, 0.6) * 0.8 * (1 - air)
      })

      // 双臂与腿反向摆动，跑起来手肘收紧
      const swing = c0 * move * (0.42 + run * 0.35), [A, B] = lampSide ? arms : [arms[1], arms[0]], ms = lampSide ? 1 : -1; arms.forEach((a, i) => { if (reach[i].was) { a.up.rotation.copy(reach[i].e[0]); a.fore.rotation.copy(reach[i].e[1]) } })
      let lx = swing - 0.04 + breath * 0.012 * idle, lz = -0.2 - run * 0.05, le = -0.26 - move * 0.12 - run * 1.05 + Math.min(0, swing) * 0.5, lfz = 0
      if (air > 0.2) { lx -= 0.5 * air; lz -= 0.55 * air }
      if (sit > 0.3) { lx = -0.3; le = -0.64; lz = -0.02 }
      if (em === 'throw') { const q = clamp(1 - emoteT / 0.55, 0, 1); lx = q < 0.35 ? -2.7 : -0.9; lz = -0.3; le = q < 0.35 ? -1.4 : -0.15 } else if (em === 'magic_cast') { lx = -1.5; lz = -0.35; le = -0.45 + Math.sin(t * 6) * 0.12 } else if (em === 'bow') { lx = -0.6; lz = 0.12; le = -1.5 }
      const ease = (o, k, v, s2 = 13) => { o.rotation[k] = damp(o.rotation[k], v, s2, dt) }
      ease(A.up, 'x', lx, 16); ease(A.up, 'z', lz * ms); ease(A.fore, 'x', le); ease(A.fore, 'z', lfz, 18)
      const cast = em === 'magic_cast' ? 1 : 0
      ease(B.up, 'x', (-0.4 - swing * 0.22 - run * 0.08) * (1 - tuckK) + 0.12 * tuckK - cast * 0.75 - sit * 0.1, 14); ease(B.up, 'z', (0.24 + air * 0.35 - tuckK * 0.06) * ms); ease(B.fore, 'x', -1.12 + tuckK * 0.62 + cast * 0.5 - run * 0.12)
      if (reach[0].k > 0 || reach[1].k > 0 || reach[0].was || reach[1].was) { root.updateMatrixWorld(true); arms.forEach((a, i) => reachArm(a, reach[i], i ? 1 : -1)) }
      // 手：提灯的一侧握拳，另一侧自然微曲；抬手时锁骨跟着起
      arms.forEach((a, i) => {
        const holds = i === lampSide && lamp.visible && hover < 0.5, open = !holds && (em === 'magic_cast' || reach[i].k > 0.4); a.grip = damp(a.grip, holds ? 1.35 : open ? 0.04 : 0.32 + run * 0.6, 12, dt)
        a.f1.rotation.z = -a.s * a.grip * 0.95; a.f2.rotation.z = -a.s * a.grip * 1.15; a.th1.rotation.set(-0.18 * a.grip, 0, -a.s * a.grip * 0.25); a.th2.rotation.z = -a.s * a.grip * 0.55
        a.hand.rotation.set(holds ? 0.25 : -0.06, 0, open ? 0 : -a.s * 0.05); a.clav.rotation.z = a.s * 0.12 * smooth(0.5, 2, Math.abs(a.up.rotation.x) + Math.abs(a.up.rotation.z))
      })

      // 头：先看向转弯的方向，抵消身体的起伏
      { const hr = eu; hr.set(-lookPitch * 0.3 - bend * 0.75 + breath * 0.01 + Math.sin(t * 0.43) * 0.03 * idle, clamp(headY.step(clamp(lookYaw * 0.7 + turn * 0.09, -0.85, 0.85), dt) - tw + Math.sin(t * 0.37) * Math.sin(t * 0.23) * 0.3 * idle, -1, 1), -roll * 0.6 + Math.sin(t * 0.6) * 0.02 + hug * 0.3); hr.x += hug * 0.12; neck.rotation.set(hr.x * 0.4, hr.y * 0.4, hr.z * 0.4); head.rotation.set(hr.x * 0.6, hr.y * 0.6, hr.z * 0.6) }
      // 眨眼、视线和表情
      blink -= dt; if (blink < 0) blink = 2 + Math.random() * 4; const bl = blink < 0.16 ? Math.sin(blink / 0.16 * Math.PI) : 0
      glance -= dt; if (glance < 0) { glance = 0.7 + Math.random() * 2.4; gz.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.12) }
      for (const e of [eyeL, eyeR]) { e.rotation.y = damp(e.rotation.y, gz.x + clamp(lookYaw * 0.3, -0.25, 0.25), 26, dt); e.rotation.x = damp(e.rotation.x, gz.y - lookPitch * 0.15, 26, dt) }
      joy = damp(joy, em || hug > 0.2 || reach[0].k > 0.3 || reach[1].k > 0.3 ? 0.9 : 0.16, 5, dt)
      for (const [w, names] of morphs) names.forEach((k, i) => { w[i] = k === 'blink' ? bl : joy })

      perform(dt, t, em, (1 - move) * (1 - sit) * (1 - air), Math.max(reach[0].k, reach[1].k, hug))

      // 提灯像钟摆，跟着步伐和急停晃
      penX.step(clamp(acc.y * 0.035, -0.5, 0.5) + mid * 0.05 * move + Math.sin(t * 1.3) * 0.02, dt); penZ.step(clamp(-acc.x * 0.03 - turn * 0.05, -0.45, 0.45) + sideC * 0.06 * move, dt)
      root.updateMatrixWorld(true); B.fore.getWorldQuaternion(q1).invert(); q2.setFromEuler(eu.set(clamp(penX.x, -0.7, 0.7), yaw, clamp(penZ.x, -0.6, 0.6), 'YXZ')); lamp.quaternion.copy(q1).multiply(q2)
      // 腾不出手时，提灯自己浮在身旁
      if (hover > 0.01) { const e = hover * hover * (3 - 2 * hover); w1.set((lampSide ? 0.62 : -0.62), 1.32 + Math.sin(t * 1.6) * 0.05, 0.12).applyMatrix4(root.matrixWorld); B.fore.worldToLocal(w1); lamp.position.lerp(w1, e) }
      lamp.updateMatrixWorld(true)
      const fk = 0.88 + 0.12 * Math.sin(t * 8.7) * Math.sin(t * 5.1); lg.scale.setScalar(0.72 * fk)
      lamp.getWorldPosition(lampPos); lampPos.y -= 0.12
      if (light) { light.position.copy(root.worldToLocal(tmp.copy(lampPos))); light.position.z += 0.3; light.position.y += 0.1; light.intensity = 0.8 * fk * (1 - 0.62 * U.inside.value) }

      // 下摆和围巾要避开的双腿位置
      legs.forEach((L, i) => [L.hip, L.knee, L.ankle].forEach((v, k) => { legR[i][k].copy(v); legR[i][k].y += HIP - pelvis.position.y }))

      // 围巾：搭在胸前的短链
      const anchor = local3.set(0.062, neck.position.y - 0.058, neck.position.z + 0.128).applyMatrix4(body.matrixWorld)
      if (!warm) nodes.forEach((n, i) => { n.p.set(anchor.x, anchor.y - i * seg, anchor.z); n.o.copy(n.p) }); warm = true
      nodes[0].p.copy(anchor)
      const sdt = Math.min(dt, 0.033), f = sdt * sdt
      for (let i = 1; i < N; i++) { const n = nodes[i]; tmp.copy(n.p); n.p.x += (n.p.x - n.o.x) * 0.92 + Math.sin(t * 1.9 + i * 0.5) * 0.5 * f; n.p.y += (n.p.y - n.o.y) * 0.92 - 8 * f; n.p.z += (n.p.z - n.o.z) * 0.92 + Math.cos(t * 1.6 + i * 0.5) * 0.5 * f; n.o.copy(tmp) }
      for (let k = 0; k < 6; k++) for (let i = 1; i < N; i++) {
        const a = nodes[i - 1].p, b = nodes[i].p; w1.subVectors(b, a); const d = w1.length() || 1e-4, q = (d - seg) / d
        if (i === 1) b.addScaledVector(w1, -q); else { a.addScaledVector(w1, q * 0.5); b.addScaledVector(w1, -q * 0.5) }
        const dx = b.x - root.position.x, dz = b.z - root.position.z; let x = dx * cy - dz * sy, z = Math.max(0.05, dx * sy + dz * cy); const h = hull(x, b.y - root.position.y - pelvis.position.y + HIP, z, 0.036); if (h > 1 || k === 5 && h > 0.9) { x *= h; z *= h }
        b.x = root.position.x + x * cy + z * sy; b.z = root.position.z - x * sy + z * cy
      }
      const na = rg.attributes.normal.array
      for (let i = 0; i < N; i++) { const a = nodes[Math.max(0, i - 1)].p, b = nodes[Math.min(N - 1, i + 1)].p, p2 = nodes[i].p, w = 0.062; w1.subVectors(b, a).normalize(); const sx = cy, sz = -sy; nrm.set(sx, 0, sz).cross(w1).normalize(); const n2 = nrm, h = 0.014, X = p2.x, Y = p2.y, Z = p2.z, ax = X - sx * w, az = Z - sz * w, bx = X + sx * w, bz = Z + sz * w, ex = n2.x * h, ey = n2.y * h, ez = n2.z * h
        rp.set([ax + ex, Y + ey, az + ez, bx + ex, Y + ey, bz + ez, bx + ex, Y + ey, bz + ez, bx, Y, bz, bx, Y, bz, ax, Y, az, ax, Y, az, ax + ex, Y + ey, az + ez], i * 24)
        na.set([n2.x, n2.y, n2.z, n2.x, n2.y, n2.z, sx, 0, sz, sx, 0, sz, -n2.x, -n2.y, -n2.z, -n2.x, -n2.y, -n2.z, -sx, 0, -sz, -sx, 0, -sz], i * 24) }
      rg.attributes.position.needsUpdate = true; rg.attributes.normal.needsUpdate = true
    },
    dispose() { root.removeFromParent(); tail.removeFromParent() }
  }
}
