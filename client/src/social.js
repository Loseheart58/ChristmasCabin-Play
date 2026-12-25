// 好友之间的事：绕着圣诞树的照片、雪球、孔明灯、击掌、拥抱和牵手
import * as THREE from '../vendor/three.bundle.js'
import { U, TEX, canvasTex, clamp, smooth, damp } from './core.js'
import { HOUSE as H, groundHeight } from './land.js'
import { floorAt, insideHouse, roofY } from './player.js'

const TAU = Math.PI * 2, MAX_PHOTO = 24, BALLS = 24, LANTERNS = 12
const treeR = y => y < 15 ? 5.3 * Math.pow(1 - Math.max(0, y) / 15, 0.86) : 0
const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const ACTS = { highfive: '击掌', hug: '拥抱', hold: '牵手', lantern: '放孔明灯' }

export function createSocial({ scene, env, fx, audio, snow, camera }) {
  // —— 绕树的照片 ——
  const orbit = new THREE.Group(); scene.add(orbit)
  const goldM = new THREE.MeshStandardMaterial({ color: 0x9a7038, metalness: 0.9, roughness: 0.34, envMap: env.bokeh, envMapIntensity: 1.1 })
  const frames = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.035), goldM, MAX_PHOTO); frames.count = 0; frames.frustumCulled = false; orbit.add(frames)
  const loader = new THREE.TextureLoader(), planeG = new THREE.PlaneGeometry(1, 1), photos = new Map(), one = new THREE.Object3D(), ray = new THREE.Raycaster(), t3 = V(0, 0, 0)
  let order = []
  // 一条跟着照片盘旋的光带
  const DN = 900, dq = new Float32Array(DN * 3); for (let i = 0; i < DN * 3; i++) dq[i] = Math.random()
  const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dq, 3))
  const ribbonU = { uTime: U.time, uPx: U.pixel, uSpin: { value: 0 }, uTurn: { value: 1 }, uGlow: { value: 0 } }
  const ribbon = new THREE.Points(dg, new THREE.ShaderMaterial({ uniforms: ribbonU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float uTime,uPx,uSpin,uTurn,uGlow;varying vec3 vC;varying float vA;void main(){
      float k=fract(position.x+uTime*.006),a=k*uTurn*6.2832,y=2.05+k*uTurn*2.5,r=5.3*pow(1.-y/15.,.86)+1.05,w=position.y*position.y;
      a+=uSpin+(position.y-.5)*.08;vec3 p=vec3(cos(a)*r,y+(position.z-.5)*(.12+w*.9)+sin(a*3.+uTime*.6)*.08,sin(a)*r);
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float big=step(.96,fract(position.z*13.));gl_PointSize=clamp((.04+.05*position.z+.16*big)*uPx/-m.z,1.,26.);
      vA=uGlow*smoothstep(0.,.06,k)*smoothstep(1.,.86,k)*(.3+.7*pow(.5+.5*sin(uTime*(1.5+position.y*3.)+position.z*70.),2.));vC=mix(vec3(3.2,1.9,.7),vec3(2.4,2.5,2.8),step(.7,position.y));}`, fragmentShader: 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*5.)*(1.-smoothstep(.8,1.,d));gl_FragColor=vec4(vC*a*vA,1.);}' }))
  ribbon.frustumCulled = false; ribbon.renderOrder = 5; ribbon.visible = false; orbit.add(ribbon)

  function setPhotos(list) {
    const next = list.slice(0, MAX_PHOTO), ids = new Set(next.map(p => p.id))
    for (const [id, e] of photos) if (!ids.has(id)) { orbit.remove(e.m); e.m.material.map?.dispose(); e.m.material.dispose(); photos.delete(id) }
    for (const d of next) {
      const old = photos.get(d.id); if (old) { old.d = d; continue }
      const m = new THREE.Mesh(planeG, new THREE.MeshStandardMaterial({ color: 0x000000, roughness: 0.32, envMap: env.bokeh, envMapIntensity: 0.35, emissive: 0xffffff, emissiveIntensity: 1.45 })), e = { d, m, w: 0.98, h: 0.74, in: 0 }
      m.visible = false; orbit.add(m); photos.set(d.id, e); m.userData.id = d.id
      loader.load(d.imageData, t => { if (!photos.has(d.id)) return t.dispose(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const q = clamp(t.image.width / t.image.height, 0.6, 1.7), s = Math.sqrt(1.2 / q); e.w = s * q; e.h = s; m.material.map = m.material.emissiveMap = t; m.material.color.set(0x4a4a4a); m.material.needsUpdate = true; m.visible = true })
    }
    order = next.map(d => photos.get(d.id)); frames.count = order.length; ribbon.visible = order.length > 0
  }
  function tickPhotos(dt, on) {
    orbit.visible = on; if (!on || !order.length) return
    // 用时钟定角度，每位好友看到的位置一致
    const spin = Date.now() / 1000 % 5400 * TAU / 90, per = clamp(order.length, 4, 8), t = U.time.value
    ribbonU.uSpin.value = spin; ribbonU.uTurn.value = Math.max(1, order.length / per); ribbonU.uGlow.value = damp(ribbonU.uGlow.value, 1, 1, dt)
    order.forEach((e, i) => {
      if (e.m.visible) e.in = Math.min(1, e.in + dt / 1.6)
      const k = smooth(0, 1, e.in), a = spin + i / per * TAU, y = 2.85 + i / per * 2.5 + Math.sin(t * 0.7 + i * 1.7) * 0.07, r = treeR(y) + 1.05 + (1 - k) * 3
      one.position.set(Math.cos(a) * r, y, Math.sin(a) * r); one.rotation.set(-0.05 + Math.sin(t * 0.9 + i) * 0.03, Math.PI / 2 - a + Math.sin(t * 0.55 + i * 2.1) * 0.13, Math.sin(t * 0.8 + i * 1.3) * 0.035, 'YXZ')
      one.scale.set((e.w + 0.09) * k + 0.0001, (e.h + 0.09) * k + 0.0001, 1); one.updateMatrix(); frames.setMatrixAt(i, one.matrix)
      e.m.position.copy(one.position).add(t3.set(0, 0, 0.0195).applyEuler(one.rotation)); e.m.rotation.copy(one.rotation); e.m.scale.set(e.w * k + 0.0001, e.h * k + 0.0001, 1)
    })
    frames.instanceMatrix.needsUpdate = true
  }
  function pickPhoto(nx, ny) {
    if (!orbit.visible) return null
    orbit.updateMatrixWorld(); ray.setFromCamera({ x: nx, y: ny }, camera); const hit = ray.intersectObjects(order.map(e => e.m).filter(m => m.visible), false)[0]
    if (!hit || hit.distance > 22) return null
    // 被树挡住的不算点到
    const p = hit.point, a = camera.position; for (let k = 0.1; k < 0.97; k += 0.06) { const x = a.x + (p.x - a.x) * k, y = a.y + (p.y - a.y) * k, z = a.z + (p.z - a.z) * k; if (Math.hypot(x, z) < treeR(y) - 0.5) return null }
    return hit.object.userData.id
  }
  function heart(id) { const e = photos.get(id), p = e?.m.position; if (p) fx.burst([p.x, p.y + 0.5, p.z], { kind: 'heart', radius: 1, life: 2.4, size: 0.5, gravity: -0.15, c1: '#ff4a62', c2: '#ffc59a', face: Math.atan2(camera.position.x - p.x, camera.position.z - p.z) }) }

  // —— 雪球 ——
  const ballG = new THREE.IcosahedronGeometry(0.075, 3); { const p = ballG.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.09 * Math.sin(p.getX(i) * 71 + p.getY(i) * 53) * Math.cos(p.getZ(i) * 67); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } ballG.computeVertexNormals() }
  const ballM = new THREE.MeshStandardMaterial({ color: 0xe6edf7, roughness: 0.95, emissive: 0x39465c, emissiveIntensity: 0.35, envMap: env.night }), balls = Array.from({ length: BALLS }, () => { const m = new THREE.Mesh(ballG, ballM); m.visible = false; m.castShadow = false; scene.add(m); return { m, v: V(0, 0, 0), by: null, t: 0 } })
  let bi = 0
  function throwBall(from, vel, by = null) { const b = balls[bi]; bi = (bi + 1) % BALLS; b.m.position.set(...from); b.v.set(...vel); b.by = by; b.t = 0; b.m.visible = true }
  const splash = (p, r = 0.75) => fx.burst([p.x, p.y, p.z], { radius: r, life: 0.95, size: 0.42, gravity: 0.9, c1: '#a9c4e8', c2: '#ffffff' })
  function tickBalls(dt, people, onHit) {
    for (const b of balls) if (b.m.visible) {
      const p = b.m.position; b.t += dt; b.v.y -= 9.8 * dt; p.addScaledVector(b.v, dt); b.m.rotation.x += dt * 9; b.m.rotation.z += dt * 6
      const who = people.find(q => q.id !== b.by && Math.hypot(p.x - q.p.x, p.z - q.p.z) < 0.4 && p.y > q.p.y + 0.1 && p.y < q.p.y + 1.85)
      if (who) { splash(p, 1); b.m.visible = false; onHit(who, b); continue }
      if (Math.hypot(p.x, p.z) < treeR(p.y) - 0.35 && p.y > 0.6) { splash(p); fx.burst([p.x, p.y, p.z], { radius: 1.7, life: 2.6, size: 0.5, gravity: 0.7, c1: '#ffcf7a', c2: '#ffffff' }); b.m.visible = false; onHit(null, b, 'tree'); continue }
      const wall = p.x > H.x0 - 0.1 && p.x < H.x1 + 0.1 && Math.abs(p.z) < H.z1 + 0.1 && p.y < roofY(p.z)
      if (wall || p.y < floorAt(p.x, p.z) + 0.05 || b.t > 6) { splash(p, 0.55); b.m.visible = false; audio.step?.('snow') }
    }
  }

  // —— 孔明灯：棉纸灯身，心愿写在灯上 ——
  const lampG = new THREE.LatheGeometry([[0.17, 0], [0.2, 0.05], [0.255, 0.22], [0.29, 0.42], [0.285, 0.55], [0.235, 0.67], [0.13, 0.74], [0.001, 0.76]].map(p => new THREE.Vector2(...p)), 40)
  { const p = lampG.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.022 * Math.cos(a * 8) + 0.012 * Math.sin(a * 5 + y * 17); p.setXYZ(i, x * k, y, z * k) } }
  const ringG = new THREE.TorusGeometry(0.172, 0.006, 6, 32).rotateX(Math.PI / 2), ringM = new THREE.MeshStandardMaterial({ color: 0x3a2413, roughness: 0.8 }), lanterns = []
  function paper(text, name) {
    return canvasTex(1024, 512, (g, w, h) => {
      const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, '#fff0b8'); q.addColorStop(0.16, '#ffc566'); q.addColorStop(0.5, '#e8842e'); q.addColorStop(1, '#7d2c0d'); g.fillStyle = q; g.fillRect(0, 0, w, h)
      for (let i = 0; i < 2600; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '90,30,0' : '255,235,190'},.07)`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h, a = Math.random() * 7; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26); g.stroke() }
      g.fillStyle = 'rgba(80,26,4,.32)'; for (let i = 0; i < 8; i++) g.fillRect(i * w / 8, 0, 2, h)
      g.fillStyle = 'rgba(66,16,4,.86)'; g.textAlign = 'center'; const s = [...text.slice(0, 20)], per = 7, cols = Math.ceil(s.length / per)
      for (const cx of [w * 0.125, w * 0.375, w * 0.625, w * 0.875]) { g.font = '46px "XiaoWei","Songti SC",serif'; s.forEach((c, i) => { const col = Math.floor(i / per); g.fillText(c, cx + ((cols - 1) / 2 - col) * 54, 150 + (i % per) * 48) }); if (name) { g.font = '26px "XiaoWei","Songti SC",serif'; g.fillText(name, cx, 494) } }
    })
  }
  function makeLantern(text, name) {
    if (lanterns.length >= LANTERNS) dropLantern(lanterns[0])
    const g = new THREE.Group(), map = paper(text, name), m = new THREE.Mesh(lampG, new THREE.MeshBasicMaterial({ map, side: THREE.DoubleSide, color: new THREE.Color(1.15, 1.05, 0.95) })), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color: 0xff8a34, blending: THREE.AdditiveBlending, transparent: true, opacity: 0.42, depthWrite: false, fog: false })), flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.soft, color: new THREE.Color(3, 1.9, 0.8), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }))
    glow.position.y = 0.36; glow.scale.setScalar(2.2); flame.position.y = 0.05; flame.scale.set(0.15, 0.24, 1); g.add(m, new THREE.Mesh(ringG, ringM), glow, flame); scene.add(g)
    const l = { g, m, glow, flame, map, t: 0, free: false, k: 0, seed: Math.random() * 9, base: V(0, 0, 0) }; lanterns.push(l); return l
  }
  function dropLantern(l) { scene.remove(l.g); l.map.dispose(); l.m.material.dispose(); l.glow.material.dispose(); l.flame.material.dispose(); const i = lanterns.indexOf(l); if (i >= 0) lanterns.splice(i, 1) }
  function release(l) { l.free = true; l.t = 0; l.base.copy(l.g.position); far.u.uT0.value = U.time.value + 3; far.m.visible = true; far.end = U.time.value + 95; audio.playCue('star') }
  function tickLanterns(dt) {
    const t = U.time.value
    for (const l of [...lanterns]) {
      l.k = Math.min(1, l.k + dt / 0.9); l.g.scale.setScalar(1.12 * smooth(0, 1, l.k)); l.flame.scale.y = 0.22 + 0.05 * Math.sin(t * 13 + l.seed)
      const f = 0.94 + 0.06 * Math.sin(t * 7.3 + l.seed) * Math.sin(t * 4.1); l.m.material.color.setRGB(1.15 * f, 1.05 * f, 0.95 * f)
      if (!l.free) continue
      l.t += dt; const s = l.t, up = 0.62 * (s - 2 * (1 - Math.exp(-s / 2))) + Math.max(0, s - 14) * 0.25
      l.g.position.set(l.base.x + Math.sin(s * 0.21 + l.seed) * 0.05 * s * 0.5 - 0.0035 * s * s, l.base.y + up, l.base.z + Math.cos(s * 0.17 + l.seed) * 0.04 * s * 0.5 + 0.002 * s * s)
      l.g.rotation.set(Math.sin(s * 0.8 + l.seed) * 0.05, l.g.rotation.y + dt * 0.09, Math.cos(s * 0.7) * 0.05); if (s < 24 && Math.random() < dt * 9) fx.comet(l.g.position.x, l.g.position.y, l.g.position.z, 1, 0.2)
      if (s > 96) { l.g.scale.multiplyScalar(clamp((104 - s) / 8, 0.001, 1)); if (s > 104) dropLantern(l) }
    }
    if (far.m.visible && t > far.end) far.m.visible = false
  }
  // 远处的回应：林子那边也有灯升起来
  const far = (() => {
    const n = 54, q = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) q[i] = Math.random()
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(q, 3)); const u = { uTime: U.time, uPx: U.pixel, uT0: { value: -999 } }
    const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `uniform float uTime,uPx,uT0;varying float vA;void main(){float t=uTime-uT0-position.y*26.,a=position.x*6.2832,r=48.+position.z*46.;
        vec3 p=vec3(cos(a)*r+sin(uTime*.2+a*9.)*1.4,3.+max(t,0.)*(.55+.4*position.z),sin(a)*r);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(1.5*uPx/-m.z,4.,40.);
        vA=smoothstep(0.,4.,t)*(1.-smoothstep(52.,66.,t))*(.85+.15*sin(uTime*3.+a*20.));}`, fragmentShader: 'varying float vA;void main(){vec2 p=(gl_PointCoord-.5)*vec2(2.7,2.);float b=smoothstep(.34,.24,length(p*vec2(1.,.78)+vec2(0.,.02)));float g=exp(-dot(p,p)*7.)*.22;gl_FragColor=vec4((mix(vec3(.9,.28,.06),vec3(1.9,1.05,.38),smoothstep(-.3,.3,p.y))*b+vec3(1.,.42,.12)*g)*vA,1.);}' }))
    m.frustumCulled = false; m.renderOrder = 4; m.visible = false; scene.add(m); return { m, u, end: 0 }
  })()

  // —— 两个人的动作。a、b 是 { id, av, pos() , yaw }；自己那一方由 main 负责走到位 ——
  const acts = [], mid = V(0, 0, 0), dir = V(0, 0, 0)
  const LEN = { highfive: 1.5, hug: 3.4, lantern: 4.4, hold: Infinity }, GAP = { highfive: 0.92, hug: 0.5, lantern: 1.2, hold: 0.74 }
  function start(kind, a, b, opt = {}) {
    for (const x of [...acts]) if ([x.a, x.b].some(p => p && (p === a || p === b || p.id === a.id || p.id === b?.id))) stop(x)
    const act = { kind, a, b, t: 0, hit: false, k: 0, ...opt }; if (kind === 'lantern') act.lamp = makeLantern(opt.text || '岁岁平安', opt.sign); acts.push(act); return act
  }
  function stop(act) {
    const i = acts.indexOf(act); if (i < 0) return; acts.splice(i, 1)
    for (const p of [act.a, act.b]) if (p) { p.av.reach[0].k = p.av.reach[1].k = 0; p.av.setHug(0); p.av.setLampSide(1); p.av.showLamp(true) }
    if (act.lamp && !act.lamp.free) release(act.lamp); act.end?.()
  }
  const aim = (av, i, x, y, z, k) => { av.reach[i].p.set(x, y, z); av.reach[i].k = k }
  function tickActs(dt) {
    for (const act of [...acts]) {
      act.t += dt; const { a, b, t } = act, A = a.av, B = b?.av, pa = A.root.position, pb = B?.root.position
      if (b) { mid.addVectors(pa, pb).multiplyScalar(0.5); dir.subVectors(pb, pa).setY(0).normalize() } else { dir.set(Math.sin(A.root.rotation.y), 0, Math.cos(A.root.rotation.y)); mid.copy(pa).addScaledVector(dir, 0.46) }
      if (t > LEN[act.kind]) { stop(act); continue }
      if (act.kind === 'highfive') {
        const k = smooth(0.28, 0.55, t) * (1 - smooth(0.98, 1.4, t)), push = 0.2 * (1 - smooth(0.55, 0.7, t)), y = 1.52 - 0.12 * (1 - smooth(0.5, 0.7, t))
        aim(A, 0, mid.x - dir.x * push, mid.y + y, mid.z - dir.z * push, k); aim(B, 0, mid.x + dir.x * push, mid.y + y, mid.z + dir.z * push, k)
        if (t > 0.7 && !act.hit) { act.hit = true; fx.burst([mid.x, mid.y + 1.55, mid.z], { radius: 0.8, life: 1.1, size: 0.3, c1: '#ffc86a', c2: '#ffffff' }); fx.burst([mid.x, mid.y + 1.55, mid.z], { kind: 'star', radius: 0.42, life: 1.5, size: 0.26, gravity: 0.1, face: Math.atan2(camera.position.x - mid.x, camera.position.z - mid.z) }); audio.playCue('clap') }
      } else if (act.kind === 'hug') {
        const k = smooth(0.35, 0.95, t) * (1 - smooth(2.7, 3.3, t)); for (const [q, o, s] of [[A, B, 1], [B, A, -1]]) {
          const p = o.root.position, rx = dir.z * s, rz = -dir.x * s; q.setHug(k); q.showLamp(t > 3)
          aim(q, 0, p.x - rx * 0.2 + dir.x * s * 0.08, p.y + 1.28, p.z - rz * 0.2 + dir.z * s * 0.08, k); aim(q, 1, p.x + rx * 0.22 + dir.x * s * 0.06, p.y + 1.06, p.z + rz * 0.22 + dir.z * s * 0.06, k)
        }
        if (t > 0.95 && !act.hit) { act.hit = true; fx.burst([mid.x, mid.y + 2, mid.z], { kind: 'heart', radius: 0.75, life: 2.6, size: 0.42, gravity: -0.25, c1: '#ff4c5e', c2: '#ffc48c', face: Math.atan2(camera.position.x - mid.x, camera.position.z - mid.z) }); audio.playCue('star') }
        if (k > 0.4 && Math.random() < dt * 26) { const an = t * 3.4 + Math.random(); fx.comet(mid.x + Math.cos(an) * 0.75, mid.y + 0.3 + (t * 0.5) % 1.6, mid.z + Math.sin(an) * 0.75, 1, 0.08) }
      } else if (act.kind === 'hold') {
        act.k = damp(act.k, pa.distanceTo(pb) < 1.35 ? 1 : 0, 7, dt); B.setLampSide(0)
        const sway = Math.sin(A.step) * 0.05; aim(A, 0, mid.x, mid.y + 0.86 + sway * 0.4, mid.z, act.k); aim(B, 1, mid.x, mid.y + 0.86 + sway * 0.4, mid.z, act.k)
        if (Math.random() < dt * (2 + 9 * Math.min(1, act.moving || 0)) * act.k) fx.comet(mid.x, mid.y + 0.86, mid.z, 1, 0.1)
      } else if (act.kind === 'lantern') {
        const k = smooth(0.1, 0.7, t) * (1 - smooth(2.9, 3.6, t)), y = 1.02 + 0.32 * smooth(1.7, 2.8, t), rx = dir.z, rz = -dir.x, l = act.lamp
        if (!l.free) { l.g.position.set(mid.x, mid.y + y - 0.05, mid.z); l.g.rotation.y = Math.atan2(camera.position.x - mid.x, camera.position.z - mid.z) }
        for (const [q, s] of b ? [[A, 1], [B, -1]] : [[A, 1]]) { q.showLamp(t > 3.7); for (const i of [0, 1]) { const h = i ? 1 : -1; aim(q, i, mid.x + rx * h * s * 0.21 - dir.x * s * 0.13, mid.y + y + 0.02, mid.z + rz * h * s * 0.21 - dir.z * s * 0.13, k) } }
        if (t > 2.9 && !l.free) release(l)
      }
    }
  }
  return {
    setPhotos, pickPhoto, heart, throwBall, start, stop, acts, GAP, lanterns, photos,
    find: id => acts.find(x => x.a.id === id || x.b?.id === id),
    canThrow: (x, z) => !insideHouse(x, z),
    tick(dt, { people, onHit, showPhotos }) { tickPhotos(dt, showPhotos); tickBalls(dt, people, onHit); tickActs(dt); tickLanterns(dt) }
  }
}
