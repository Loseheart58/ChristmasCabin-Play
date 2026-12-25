// 小屋内外的陈设：灯串、篱笆、柴堆、长椅、雪橇、窗台蜡烛、挂架……都是静止物件，和小屋一起合并、一起烘焙光照
import * as THREE from '../vendor/three.bundle.js'
import { rng, glowSprite, noise2, U, SCAN, weld } from './core.js'
import { snowy } from './props.js'
import { HOUSE as H, groundHeight, PATH } from './land.js'
import { createGarland, createTree } from './tree.js'

// 篝火的位置
export const FIRE_PIT = [13.7, -4.6]
const V = (x, y, z) => new THREE.Vector3(x, y, z)
const curve = pts => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5)

export function createDecor({ prop, flamesAt, fireMat, M, snow, env, root, solid, solids, bakeLights, ticks, garlands, add, plank, RB, lathe, trunk, candle, soft }) {
  const r = rng(404), F = H.floor, gy = groundHeight
  const strings = []
  // 圆灯泡的灯串：一条细线，每隔一段垂下一颗暖光灯泡
  const bulbPos = []
  function bulbs(a, b, sag, n, cable = true) {
    const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(V(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t)) }
    const c = curve(pts); if (cable) add(root, new THREE.TubeGeometry(c, 24, 0.006, 4), M.iron, 0, 0, 0, { cast: false })
    for (let i = 0; i < n; i++) { const p = c.getPointAt((i + 0.5) / n); bulbPos.push([p.x, p.y - 0.055, p.z]) }
  }

  // —— 门前小路：木桩撑起的灯串 ——
  const posts = [[12.9, -2.7], [12.9, 2.75], [16.0, -4.75], [16.0, 4.8]].map(([x, z]) => {
    const y = gy(x, z), h = 2.55; const m = add(root, trunk(h + 0.4, 0.055, r), M.logOut, x, y + h / 2 - 0.2, z); m.rotation.z = (r() - 0.5) * 0.05
    add(root, new THREE.SphereGeometry(0.075, 12, 8), snow, x, y + h, z, { s: [1, 0.6, 1] }); add(root, new THREE.SphereGeometry(0.22, 16, 8), snow, x, y - 0.02, z, { s: [1, 0.45, 1] }); solids.push({ c: true, x, z, r: 0.12, h: 2 }); return V(x, y + h - 0.06, z)
  })
  const eaveL = V(H.porch + 0.02, F + 2.98, -4.2), eaveR = V(H.porch + 0.02, F + 2.98, 4.2)
  bulbs(posts[0], posts[1], 0.42, 13); bulbs(posts[0], posts[2], 0.3, 8); bulbs(posts[1], posts[3], 0.3, 8); bulbs(posts[2], eaveL, 0.16, 5); bulbs(posts[3], eaveR, 0.16, 5); bulbs(posts[2], V(H.porch, F + 2.98, 0), 0.38, 11); bulbs(posts[3], V(H.porch, F + 2.98, 0), 0.38, 11)

  // —— 原木篱笆，横杆上压着雪 ——
  const fence = (pts) => { for (let i = 0; i < pts.length - 1; i++) {
    const [x0, z0] = pts[i], [x1, z1] = pts[i + 1], L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(x1 - x0, z1 - z0), y0 = gy(x0, z0), y1 = gy(x1, z1), tilt = Math.atan2(y1 - y0, L)
    for (const [x, z, y] of i ? [[x1, z1, y1]] : [[x0, z0, y0], [x1, z1, y1]]) { add(root, trunk(1.25, 0.07, r), M.logOut, x, y + 0.42, z, { r: [(r() - 0.5) * 0.1, r() * 6, (r() - 0.5) * 0.1] }); add(root, new THREE.SphereGeometry(0.1, 12, 8), snow, x, y + 1.04, z, { s: [1, 0.62, 1] }) }
    for (const h of [0.42, 0.82]) { const g = trunk(L + 0.3, 0.045, r); g.rotateX(Math.PI / 2); add(root, g, M.logOut, (x0 + x1) / 2, (y0 + y1) / 2 + h + (r() - 0.5) * 0.06, (z0 + z1) / 2, { r: [-tilt, a, 0] }) }
    { const n = Math.round(L / 0.12), g = new THREE.CapsuleGeometry(0.045, L * 0.94, 5, 10), p = g.attributes.position; g.rotateX(Math.PI / 2); for (let k = 0; k < p.count; k++) p.setY(k, p.getY(k) * (0.75 + 0.6 * noise2(p.getZ(k) * 4 + i * 9, 2))); g.computeVertexNormals(); add(root, g, snow, (x0 + x1) / 2, (y0 + y1) / 2 + 0.885, (z0 + z1) / 2, { r: [-tilt, a, 0] }) }
    const n = Math.max(1, Math.round(L / 0.6)); for (let k = 0; k <= n; k++) solids.push({ c: true, x: x0 + (x1 - x0) * k / n, z: z0 + (z1 - z0) * k / n, r: 0.22, h: 0.95 })
    const gl = createGarland(curve([V(x0, y0 + 0.98, z0), V((x0 + x1) / 2, (y0 + y1) / 2 + 0.74, (z0 + z1) / 2), V(x1, y1 + 0.98, z1)]), { thick: 0.05, needles: 0, lamps: 13, seed: 200 + i + Math.round(z0) }); root.add(gl); strings.push(gl)
  } }
  fence([[14.4, -7.6], [16.5, -7.9], [18.7, -7.7], [20.9, -7.9]]); fence([[14.6, 7.7], [16.7, 8.0], [18.9, 7.8]])

  // —— 柴堆 ——
  const pile = (x, y, z, n, rows, ry, len = 0.42) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry; root.add(g)
    for (let j = 0; j < rows; j++) for (let i = 0; i < n - (j % 2); i++) { const R = 0.062 + r() * 0.02, t = trunk(len * (0.92 + r() * 0.14), R, r, 0.35, 10); t.rotateX(Math.PI / 2); add(g, t, M.bark, (i + (j % 2) * 0.5 - n / 2 + 0.5) * 0.145, 0.07 + j * 0.122, (r() - 0.5) * 0.05)
      for (const s of [-1, 1]) add(g, new THREE.CircleGeometry(R * 0.93, 12), M.cut, (i + (j % 2) * 0.5 - n / 2 + 0.5) * 0.145, 0.07 + j * 0.122, s * len * 0.545, { r: [0, s > 0 ? 0 : Math.PI, r() * 6], cast: false }) }
    return g }
  pile(H.x0 - 0.45, F, -3.45, 9, 6, Math.PI / 2, 0.44); solid(H.x0 - 0.75, H.x0 - 0.15, -4.15, -2.75, 0.8)
  { const g = pile(17.6, gy(17.6, -5.1) - 0.05, -5.12, 14, 8, 0, 0.5); solid(16.5, 18.7, -5.45, -4.8, 1); add(g, RB(2.1, 0.13, 0.6, 0.06), snow, 0, 1.05, 0) }

  // —— 门廊长椅、毯子和靴子 ——
  { const g = new THREE.Group(); g.position.set(H.x0 - 0.52, F, 3.0); g.rotation.y = -Math.PI / 2; root.add(g); solid(H.x0 - 0.85, H.x0 - 0.2, 2.25, 3.75, 0.9)
    for (const z of [-0.13, 0.02, 0.17]) add(g, plank(1.4, 0.045, 0.13), M.oldWood, 0, 0.45, z); for (const y of [0.66, 0.84]) add(g, plank(1.4, 0.12, 0.035), M.oldWood, 0, y, -0.22, { r: [-0.12, 0, 0] })
    for (const x of [-0.6, 0.6]) { add(g, plank(0.07, 0.45, 0.07), M.oldWood, x, 0.22, 0.16); add(g, plank(0.07, 0.95, 0.07), M.oldWood, x, 0.47, -0.2, { r: [-0.06, 0, 0] }); add(g, plank(0.06, 0.045, 0.46), M.oldWood, x, 0.66, 0) }
    add(g, soft(0.4, 0.4, 0.13, 0.06, 0.05), M.wine, 0.42, 0.66, -0.08, { r: [-0.25, -0.12, 0.08] }); add(g, soft(0.36, 0.34, 0.12, 0.055, 0.045), M.cream, 0.1, 0.63, -0.06, { r: [-0.28, 0.14, -0.1] })
    const q = new THREE.PlaneGeometry(0.62, 1.15, 14, 30), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), v = p.getY(i) + 0.575; let y, z; if (v < 0.42) { y = 0.49 - (0.42 - v); z = 0.27 + Math.sin(x * 21) * 0.012 } else if (v < 0.86) { y = 0.49 + Math.sin(x * 17 + v * 9) * 0.006; z = 0.27 - (v - 0.42) } else { y = 0.49 + (v - 0.86); z = -0.17 - (v - 0.86) * 0.12 } p.setXYZ(i, x, y, z) } q.computeVertexNormals(); add(g, q, M.plaid, -0.34, 0.01, 0) }

  // —— 小路两旁的灯和一架装满礼物的雪橇 ——
  { const x = 13.6, z = 4.3, g = new THREE.Group(); g.position.set(x, gy(x, z), z); g.rotation.y = 0.7; root.add(g); solids.push({ c: true, x, z, r: 0.62, h: 0.8 })
    for (const s of [-1, 1]) { const c = curve([V(s * 0.24, 0.42, 0.86), V(s * 0.24, 0.2, 0.92), V(s * 0.24, 0.05, 0.7), V(s * 0.24, 0.03, 0), V(s * 0.24, 0.03, -0.72)]); add(g, new THREE.TubeGeometry(c, 24, 0.022, 7), M.iron); for (const q of [-0.5, 0, 0.45]) add(g, plank(0.045, 0.24, 0.045), M.oldWood, s * 0.22, 0.15, q) }
    for (const s of [-0.2, -0.07, 0.07, 0.2]) add(g, plank(0.115, 0.03, 1.35), M.oldWood, s, 0.28, -0.05)
    const col = [[M.wine, M.gold], [M.green, M.cream], [M.cream, M.wine], [M.gold, M.green]]
    ;[[0, 0.29, 0.28, 0.42, 0.3, 0.36, 0], [-0.03, 0.29, -0.28, 0.36, 0.24, 0.4, 1], [0.04, 0.59, 0.25, 0.27, 0.2, 0.25, 2], [-0.06, 0.53, -0.26, 0.24, 0.18, 0.24, 3]].forEach(([bx, by, bz, w, h, d, k]) => { const o = new THREE.Group(); o.position.set(bx, by, bz); o.rotation.y = (r() - 0.5) * 0.5; g.add(o); add(o, RB(w, h, d, 0.012, 2), col[k][0], 0, h / 2, 0); add(o, RB(w * 0.14, h + 0.012, d + 0.012, 0.004, 2), col[k][1], 0, h / 2, 0); add(o, RB(w + 0.012, h + 0.012, d * 0.14, 0.004, 2), col[k][1], 0, h / 2, 0); for (const a of [0.5, -0.5, 2.1, -2.1]) add(o, new THREE.TorusGeometry(0.04, 0.012, 6, 14), col[k][1], Math.cos(a) * 0.045, h + 0.035, Math.sin(a) * 0.045, { r: [0.3, -a, 0], s: [1.2, 0.7, 1.5] }) }) }

  // —— 台阶两侧的小圣诞树 ——
  for (const [x, z, h, s] of [[16.15, -2.15, 1.7, 61], [16.2, 2.2, 1.55, 62]]) { const t = createTree({ H: h, R: h * 0.36, density: 0.16, seed: s, env: env.bokeh, baubles: 16, dust: 50 }); t.group.position.set(x, gy(x, z) + 0.16, z); root.add(t.group); t.group.tick = true; ticks.push(q => t.tick(q)); garlands.push(t)
    add(root, lathe([[0, 0], [0.16, 0], [0.2, 0.28], [0.18, 0.29], [0, 0.26]], 24), M.oldWood, x, gy(x, z) - 0.05, z); solids.push({ c: true, x, z, r: 0.4, h: 1.6 }); bakeLights.push([3, 1, [x, gy(x, z) + 0.9, z], 0.5, 0.35]) }

  // —— 门廊：木桶、木箱、水桶和提灯 ——
  { const x = 17.3, z = 3.72; prop(root, 'wine_barrel_01', x, F, z, 0.7, 0.95, { out: 1 }); solids.push({ c: true, x, z, r: 0.38, h: 0.85 }); prop(root, 'Lantern_01', x + 0.05, F + 0.82, z - 0.04, 0.5, 1.25, { out: 1 }); flamesAt.push([x + 0.05, F + 0.94, z - 0.04]); bakeLights.push([3, 1, [x, F + 1.05, z - 0.2], 0.7, 0.05]) }
  { const x = 17.35, z = -3.72; prop(root, 'wooden_crate_01', x, F, z, 0.12, 1, { out: 1 }); solid(x - 0.45, x + 0.45, z - 0.25, z + 0.25, 0.4); prop(root, 'wine_barrel_01', 18.35, F, -2.3, 2.4, 0.82, { out: 1 }); solids.push({ c: true, x: 18.35, z: -2.3, r: 0.32, h: 0.7 }); prop(root, 'wooden_bucket_01', 17.3, F, -2.95, 0.6, 0.85, { out: 1 })
    ;[[-0.18, 0.3, 0.22, M.wine, M.gold], [0.2, 0.24, 0.17, M.cream, M.green]].forEach(([a, w, h, m, q], i) => { const g = new THREE.Group(); g.position.set(x + a, F + 0.34, z); g.rotation.y = 0.3 - i * 0.7; root.add(g); add(g, RB(w, h, w, 0.012, 2), m, 0, h / 2, 0); add(g, RB(w * 0.14, h + 0.012, w + 0.012, 0.004, 2), q, 0, h / 2, 0); add(g, RB(w + 0.012, h + 0.012, w * 0.14, 0.004, 2), q, 0, h / 2, 0) }) }
  // —— 柴堆旁的劈柴墩，斧头还留在上面 ——
  { const x = 19.35, z = -5.35, y = gy(x, z); add(root, trunk(0.62, 0.21, r, 0.3, 18), M.bark, x, y + 0.16, z); add(root, new THREE.CircleGeometry(0.2, 20), M.cut, x, y + 0.472, z, { r: [-Math.PI / 2, 0, 0] }); solids.push({ c: true, x, z, r: 0.26, h: 0.45 }); prop(root, 'wooden_axe_03', x - 0.02, y + 0.83, z + 0.04, 0.5, 1.15, { out: 1, rx: Math.PI - 0.42 }) }

  // —— 湖边的篝火：石头围的火塘、木凳 ——
  { const x = FIRE_PIT[0], z = FIRE_PIT[1], y = gy(x, z); prop(root, 'stone_fire_pit', x, y + 0.16, z, 0.4, 0.92, { out: 1, snow: 0.22, tint: [0.7, 0.72, 0.78] }); solids.push({ c: true, x, z, r: 0.68, h: 0.5 })
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + 0.3, t = trunk(0.62, 0.05, r, 0.4, 9); t.translate(0, 0.28, 0).rotateX(-0.72).rotateY(a + Math.PI / 2 + 1.57); add(root, t, M.bark, x + Math.cos(a) * 0.05, y + 0.36, z - Math.sin(a) * 0.05) }
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5 - i * 0.2, 1.35 + i * 0.12).translate(0, 0.5, 0), fireMat(i * 2.1 + 3, { value: 1.15 })); m.position.set(x, y + 0.13, z); m.rotation.y = i * Math.PI / 3; m.renderOrder = 3; root.add(m) }
    const e = add(root, new THREE.SphereGeometry(0.3, 18, 6), new THREE.MeshStandardMaterial({ color: 0x110502, emissive: 0xff3c08, emissiveIntensity: 1.8 }), x, y + 0.13, z, { s: [0.9, 0.16, 0.9], cast: false }); e.receiveShadow = false
    const gl = glowSprite('#ff7a2c', 3.4, 0.5); gl.position.set(x, y + 0.6, z); root.add(gl); bakeLights.push([3, 1, [x, y + 0.55, z], 7, 0.25])
    for (const [a, s] of [[2.5, 1], [3.75, 0.95], [1.2, 1.02]]) { const sx = x + Math.cos(a) * 1.45, sz = z + Math.sin(a) * 1.45; prop(root, 'wooden_stool_01', sx, gy(sx, sz) - 0.055, sz, a * 2, s, { out: 1, tint: [0.6, 0.45, 0.34] }); solids.push({ c: true, x: sx, z: sz, r: 0.24, h: 0.42 }) } }

  // —— 岸边落雪的岩石 ——
  const rockMat = snowy(new THREE.MeshStandardMaterial({ normalMap: SCAN.snowN, normalScale: new THREE.Vector2(1.8, 1.8), color: new THREE.Color(0.13, 0.14, 0.165), roughness: 0.95, vertexColors: true, envMap: env.night, envMapIntensity: 0.8 }), 0.6)
  const rock = seed => { // 棱面用几个随机平面切出来，再叠加小起伏
    const g = weld(new THREE.BoxGeometry(2, 2, 2, 20, 20, 20)), p = g.attributes.position, n = p.count, col = new Float32Array(n * 3), uv = new Float32Array(n * 2), q = rng(seed), v = new THREE.Vector3(), cuts = Array.from({ length: 13 }, () => [new THREE.Vector3(q() - 0.5, (q() - 0.35) * 0.9, q() - 0.5).normalize(), 0.56 + q() * 0.3])
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i).normalize(); let R = 1; for (const [m, d] of cuts) { const c = v.dot(m); if (c > 0.05) R = Math.min(R, d / c) }
      const u = Math.atan2(v.z, v.x), f = noise2(v.x * 3 + seed, v.y * 5 + v.z * 3), f2 = noise2(v.x * 9 + v.z * 7, v.y * 13 + seed); R *= 0.93 + f * 0.12 + (f2 - 0.5) * 0.05
      p.setXYZ(i, v.x * R, v.y * R * 0.78, v.z * R * 0.85); const k = 0.45 + f2 * 0.5; col.set([k, k, k], i * 3); uv.set([v.x + v.y * 1.1 + v.z * 0.3, v.z - v.y * 0.9 - v.x * 0.3], i * 2)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g
  }
  ;[[11.9, 5.9, 0.72, 0.3], [12.6, 6.5, 0.4, 2], [9.2, -8.6, 0.85, 1.2], [10.2, -8.4, 0.45, 4], [-12.2, -4.6, 0.8, 5]].forEach(([x, z, s, a], i) => { add(root, rock(31 + i * 7), rockMat, x, gy(x, z) + 0.14 * s, z, { r: [0, a, 0], s: [s, s, s] }); solids.push({ c: true, x, z, r: 0.78 * s, h: 0.8 * s }) })

  // —— 屋内：椽子和墙头的灯串 ——
  for (const x of [20.7, 23.7]) { const e = H.eave + 0.12; bulbs(V(x, e, -3.85), V(x, e, 3.85), 0.2, 15) }
  bulbs(V(19.6, H.eave - 0.1, -3.78), V(28.1, H.eave - 0.1, -3.78), 0.12, 17); bulbs(V(19.6, H.eave - 0.1, 3.78), V(28.1, H.eave - 0.1, 3.78), 0.12, 17)
  // 窗台蜡烛
  for (const [x, z] of [[21.1, -3.72], [21.32, -3.7], [25.6, -3.72], [24.75, 3.72], [25.0, 3.7], [25.22, 3.73]]) candle(x, F + 0.855, z, 0.75 + r() * 0.6)
  for (const z of [-2.75, -2.55, -1.9, 2.05, 2.7]) candle(19.42, F + 0.855, z, 0.75 + r() * 0.6)

  // 灯泡本体与光晕
  const o = new THREE.Object3D(), n = bulbPos.length, glass = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.75, 0.72) }), n), cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.012, 0.014, 0.034, 8), M.iron, n)
  bulbPos.forEach((p, i) => { o.position.set(...p); o.scale.set(1, 1.25, 1); o.updateMatrix(); glass.setMatrixAt(i, o.matrix); o.position.y += 0.045; o.scale.setScalar(1); o.updateMatrix(); cap.setMatrixAt(i, o.matrix) }); root.add(glass, cap)
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bulbPos.flat(), 3)); const m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.time, uPx: U.pixel }, vertexShader: 'uniform float uTime,uPx;varying float vF;void main(){vF=.9+.1*sin(uTime*1.3+position.x*7.+position.z*5.);vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(.46*uPx/-m.z,2.,90.);}', fragmentShader: 'varying float vF;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(1.,.5,.17)*(pow(max(1.-d,0.),3.)*.42+pow(max(1.-d,0.),9.)*.8)*vF,1.);}' })); m.renderOrder = 3; m.frustumCulled = false; root.add(m) }
  // 每三颗灯泡合成一盏参与光照计算的灯
  for (let i = 1; i < n; i += 3) { const p = bulbPos[i], inside = p[0] > H.x0 && Math.abs(p[2]) < H.z1; bakeLights.push([inside ? 1 : 3, 1, p, inside ? 0.5 : 0.85, 0.12]) }
  garlands.push(...strings)
}
