// 可以摆放的装饰，以及树下的礼物盒
import * as THREE from '../vendor/three.bundle.js'
import { U, rng, glowSprite, mergeStatic, noise2, noiseTex, clamp, weld, SCAN } from './core.js'
import { createTree, createGarland } from './tree.js'
import { contactShadow } from './cabin.js'
import { floorAt, insideHouse } from './player.js'

export const CATALOG = [
  ['deer', '星光麋鹿', 0.75], ['crystal', '冰晶灯簇', 0.35], ['snowman', '雪人', 0.45], ['minitree', '迷你圣诞树', 0.35], ['nutcracker', '胡桃夹子', 0.25], ['poinsettia', '一品红', 0.25],
  ['globe', '水晶雪球', 0.18], ['ginger', '姜饼屋', 0.25], ['candles', '香薰蜡烛', 0.18], ['lantern', '木框提灯', 0.2], ['candelabra', '黄铜烛台', 0.2], ['box', '礼盒堆', 0.4]
]
export const ITEM_NAME = Object.fromEntries(CATALOG.map(c => [c[0], c[1]]))
const SIZE = Object.fromEntries(CATALOG.map(c => [c[0], c[2]]))
export const DEFAULT_PLACED = [
  { id: 'd1', t: 'deer', x: 7.2, y: 0, z: 6.4, r: 0.9 }, { id: 'd2', t: 'deer', x: 8.9, y: 0, z: 5.0, r: -0.4 }, { id: 'd3', t: 'snowman', x: 15.4, y: 0.33, z: -4.9, r: -1.2 },
  { id: 'd4', t: 'globe', x: 25.12, y: 0.942, z: 0.2, r: 0 }, { id: 'd5', t: 'nutcracker', x: 27.0, y: 0.5, z: 1.72, r: -1.4 }, { id: 'd6', t: 'poinsettia', x: 19.75, y: 0.5, z: 1.35, r: 0 },
  { id: 'd7', t: 'crystal', x: 11.0, y: 0, z: -5.4, r: 0.4 }, { id: 'd8', t: 'ginger', x: 24.65, y: 0.942, z: 0.12, r: 0.6 }
]
const lathe = (pts, n = 32) => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n)

export function createItems({ fx, audio, onFly, player, scene, M, env, snow, models, treeSpot }) {
  const std = o => new THREE.MeshStandardMaterial({ envMap: env.bokeh, envMapIntensity: 0.5, ...o })
  const mesh = (g, geo, mat, x = 0, y = 0, z = 0, r, s) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (r) m.rotation.set(...r); if (s) m.scale.set(...s); m.castShadow = m.receiveShadow = true; g.add(m); return m }
  const RB = (w, h, d, r = 0.02) => new THREE.RoundedBoxGeometry(w, h, d, 3, r)
  const flame = (g, x, y, z, s = 0.34) => { const a = glowSprite('#ff9a45', s, 0.9); a.position.set(x, y, z); g.add(a); const b = mesh(g, new THREE.SphereGeometry(0.011, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.9, 0.8) }), x, y, z, null, [1, 2.1, 1]); b.castShadow = false }
  function bow(g, y, s, mat) { for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, t = mesh(g, new THREE.TorusGeometry(0.05 * s, 0.013 * s, 8, 20), mat, Math.cos(a) * 0.045 * s, y + 0.028 * s, Math.sin(a) * 0.045 * s, [0.3, -a, 0], [1.1, 0.7, 1.6]); t.castShadow = false } mesh(g, new THREE.SphereGeometry(0.022 * s, 12, 10), mat, 0, y + 0.035 * s, 0) }
  function giftBox(w, h, d, color, ribbon, withBow = true) {
    const g = new THREE.Group(), pm = new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.3, envMap: env.bokeh, envMapIntensity: 0.4 }), rm = std({ color: ribbon, roughness: 0.28, metalness: 0.45, envMapIntensity: 0.8 })
    mesh(g, RB(w, h, d, 0.012), pm, 0, h / 2, 0); mesh(g, RB(w * 0.15, h + 0.006, d + 0.006, 0.004), rm, 0, h / 2, 0); mesh(g, RB(w + 0.006, h + 0.006, d * 0.15, 0.004), rm, 0, h / 2, 0)
    const lid = new THREE.Group(); lid.position.y = h; g.add(lid); mesh(lid, RB(w + 0.02, 0.05, d + 0.02, 0.01), pm, 0, 0, 0); mesh(lid, RB(w * 0.15, 0.054, d + 0.026, 0.004), rm); mesh(lid, RB(w + 0.026, 0.054, d * 0.15, 0.004), rm); if (withBow) bow(lid, 0.02, w * 3, rm)
    mergeStatic(lid); mergeStatic(g, o => o === lid); g.lid = lid; return g
  }
  const deerGeo = (() => {
    const r = rng(12), P = [], Q = [], caps = [
      [[0, 1.0, -0.36], [0, 1.04, 0.32], 0.2, 0.17, 1500], [[0, 1.1, 0.34], [0, 1.52, 0.56], 0.13, 0.075, 520], [[0, 1.58, 0.55], [0, 1.5, 0.84], 0.085, 0.04, 380], [[0, 1.1, -0.42], [0, 1.2, -0.52], 0.05, 0.02, 60],
      ...[-1, 1].flatMap(s => [[[s * 0.1, 0.95, 0.3], [s * 0.1, 0.5, 0.35], 0.075, 0.035, 190], [[s * 0.1, 0.5, 0.35], [s * 0.1, 0.02, 0.31], 0.034, 0.026, 170], [[s * 0.11, 0.98, -0.34], [s * 0.11, 0.56, -0.28], 0.11, 0.04, 220], [[s * 0.11, 0.56, -0.28], [s * 0.11, 0.3, -0.42], 0.036, 0.028, 90], [[s * 0.11, 0.3, -0.42], [s * 0.11, 0.02, -0.37], 0.028, 0.025, 110],
        [[s * 0.07, 1.63, 0.52], [s * 0.19, 1.67, 0.46], 0.035, 0.012, 50], [[s * 0.04, 1.65, 0.56], [s * 0.2, 1.86, 0.44], 0.014, 0.012, 100], [[s * 0.2, 1.86, 0.44], [s * 0.3, 2.12, 0.5], 0.012, 0.008, 110], [[s * 0.2, 1.86, 0.44], [s * 0.36, 1.9, 0.52], 0.01, 0.006, 70], [[s * 0.25, 1.99, 0.47], [s * 0.16, 2.14, 0.54], 0.01, 0.006, 70], [[s * 0.1, 1.74, 0.52], [s * 0.14, 1.83, 0.66], 0.01, 0.006, 50]])
    ]
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3()
    for (const [A, B, r0, r1, n] of caps) { a.set(...A); b.set(...B); d.subVectors(b, a).normalize(); u.set(1, 0, 0); if (Math.abs(d.x) > 0.8) u.set(0, 1, 0); v.crossVectors(d, u).normalize(); u.crossVectors(v, d); for (let i = 0; i < n; i++) { const t = r(), k = r() * 6.2832, q = (r0 + (r1 - r0) * t) * (0.94 + r() * 0.12); P.push(a.x + (b.x - a.x) * t + (u.x * Math.cos(k) + v.x * Math.sin(k)) * q, a.y + (b.y - a.y) * t + (u.y * Math.cos(k) + v.y * Math.sin(k)) * q, a.z + (b.z - a.z) * t + (u.z * Math.cos(k) + v.z * Math.sin(k)) * q); Q.push(r(), r()) } }
    // 打乱顺序，残影只画前面一部分点也能保持完整的轮廓
    const n = P.length / 3; for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); for (let k = 0; k < 3; k++) [P[i * 3 + k], P[j * 3 + k]] = [P[j * 3 + k], P[i * 3 + k]] }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 2)); return g
  })()
  // uRun 迈腿幅度，uPh 步伐相位，uLook 转头，uFade 与 uTint 用于残影
  const deerMat = (fade = 1, tint = 0) => new THREE.ShaderMaterial({
    uniforms: { uTime: U.time, uPx: U.pixel, uRun: { value: 0 }, uPh: { value: 0 }, uLook: { value: 0 }, uFade: { value: fade }, uTint: { value: tint } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec2 q;uniform float uTime,uPx,uRun,uPh,uLook,uFade,uTint;varying vec3 vC;void main(){
      vec3 p=position;float n=smoothstep(1.05,1.5,p.y);
      float leg=smoothstep(.98,.72,p.y),hz=p.z>0.?.33:-.33,a=uRun*sin(uPh+(p.z>0.?0.:2.3)+(p.x>0.?.45:0.))*.85*leg;
      float knee=uRun*max(0.,cos(uPh+(p.z>0.?0.:2.3)+(p.x>0.?.45:0.)))*smoothstep(.55,.2,p.y)*.26;
      vec2 d=vec2(p.z-hz,p.y-.98);p.z=hz+d.x*cos(a)-d.y*sin(a)-knee;p.y=.98+d.x*sin(a)+d.y*cos(a)+knee*.6;
      p.y+=n*uRun*.05*sin(uPh*1.+.6);p.z+=n*uRun*.08;
      p.x+=(sin(uTime*.45+modelMatrix[3].x)*.07*(1.-uRun)+uLook*.3)*n;p.y+=sin(uTime*1.1)*.008*n;
      p+=normalize(position-vec3(0.,1.,0.))*pow(fract(q.x+uTime*.07),8.)*.35;
      float tw=.4+.6*pow(.5+.5*sin(uTime*(1.+q.x*3.)+q.y*80.),2.);vC=mix(mix(vec3(1.,.62,.24),vec3(.75,.92,1.),step(.72,q.y)),vec3(.35,.7,1.),uTint)*tw*(.75+uRun*.35)*uFade;
      vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;float s=(.011+.02*q.x*q.x)*(1.+uRun*.7)*uPx/-m.z;vC*=clamp(s*s,.06+.3*uRun,1.)/(1.+uRun*max(0.,s-3.)*.35);gl_PointSize=clamp(s,1.,12.);}`,
    fragmentShader: 'varying vec3 vC;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vC*pow(max(1.-d,0.),1.3)*1.6,1.);}'
  })

  // 压实的雪：表面坑洼，靠近地面的一面颜色更深
  const snowBall = new THREE.MeshStandardMaterial({ color: 0xe6eef8, roughness: 1, normalMap: SCAN.snowN, normalScale: new THREE.Vector2(0.8, 0.8), emissive: 0x141c2a, envMap: env.night, envMapIntensity: 1.1, vertexColors: true })
  const packed = (R, seed, rough) => {
    const g = weld(new THREE.BoxGeometry(2, 2, 2, 16, 16, 16)), p = g.attributes.position, n = p.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const l = Math.hypot(p.getX(i), p.getY(i), p.getZ(i)), x = p.getX(i) / l, y = p.getY(i) / l, z = p.getZ(i) / l, a = noise2(x * 1.7 + seed * 7, y * 1.7 + z * 1.3 + 3), b = noise2(x * 5 + z * 4 + seed, y * 5 - z * 3 + 9), c = noise2(x * 13 + seed, y * 11 + z * 12), k = 1 + ((a - 0.5) * 0.9 + (b - 0.5) * 0.5 + (c - 0.5) * 0.22) * rough
      p.setXYZ(i, x * R * k, y * R * k, z * R * k); uv.set([(x + z * 0.7) * R * 1.9, (y + z * 0.5) * R * 1.9], i * 2); const e = clamp(0.74 + (b - 0.5) * 0.36 + (c - 0.5) * 0.3 + y * 0.24, 0.4, 1); col.set([e * 0.96, e * 0.98, e], i * 3)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g
  }
  const make = {
    deer(g) { const p = new THREE.Points(deerGeo, deerMat()); p.renderOrder = 4; g.add(p); g.deer = p; const s = glowSprite('#ffb45c', 3, 0.16); s.position.y = 1.1; g.add(s) },
    crystal(g) {
      // 天然冰柱：棱面不规则，里面有气泡和裂纹，根部埋在雪里
      const m = new THREE.MeshPhysicalMaterial({ color: 0x8fc3e6, roughness: 0.16, metalness: 0, transparent: true, opacity: 0.86, normalMap: SCAN.barkN, normalScale: new THREE.Vector2(0.5, 0.5), emissive: 0x1c5f9c, emissiveIntensity: 0.6, envMap: env.bokeh, envMapIntensity: 1.5, clearcoat: 1, clearcoatRoughness: 0.12 }), q = rng(8)
      m.onBeforeCompile = s => { s.uniforms.uFz = { value: noiseTex() }; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uFz;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {vec4 a=texture2D(uFz,vNormalMapUv*vec2(1.6,.7)),b=texture2D(uFz,vNormalMapUv*vec2(6.,2.3)+vViewPosition.xy*.12);float fr=smoothstep(.6,.72,a.b)*.8+smoothstep(.62,.7,b.b)*.5,rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.);
        diffuseColor.rgb=mix(diffuseColor.rgb*.55,vec3(.8,.9,1.),fr*.7);diffuseColor.a=clamp(.62+fr*.38+rim*.4,0.,1.);roughnessFactor+=fr*.4;totalEmissiveRadiance*=.45+rim*1.8+fr*.7;}`) }
      for (let i = 0; i < 8; i++) {
        const h = i ? 0.22 + q() * 0.5 : 0.86, a = i * 2.4 + q(), d = i ? 0.09 + q() * 0.15 : 0, w = i ? 0.045 + q() * 0.045 : 0.11, geo = new THREE.CylinderGeometry(w * 0.12, w, h, 7, 6), p = geo.attributes.position, off = Array.from({ length: 7 }, () => 0.72 + q() * 0.5), sl = (q() - 0.5) * 1.4
        for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k) / h + 0.5, z = p.getZ(k), an = Math.round((Math.atan2(x, z) / 6.2832 + 1) * 7) % 7, f = off[an] * (y > 0.7 ? 1 + (y - 0.7) * 0.6 : 1 + 0.12 * Math.sin(y * 9 + an)); p.setXYZ(k, x * f, p.getY(k) + (y > 0.95 ? x * sl : 0), z * f) }
        const flat = geo.toNonIndexed(); flat.computeVertexNormals(); mesh(g, flat, m, Math.cos(a) * d, h / 2 - 0.06, Math.sin(a) * d, [Math.sin(a) * d * 2.2, a, -Math.cos(a) * d * 2.2])
      }
      const base = mesh(g, packed(0.42, 5, 0.1), snow, 0, -0.04, 0, null, [1, 0.24, 0.92]); base.castShadow = false
      const s = glowSprite('#6fb4e8', 1.6, 0.28); s.position.y = 0.4; g.add(s)
    },
    snowman(g) {
      // 手滚的雪球：不圆，压得实的地方有棱，接缝处拍了一圈雪，最下面一截陷在地里
      const coal = std({ color: 0x0c0c0e, roughness: 0.75 }), q = rng(21), chunk = (r2, x, y, z) => { const c = new THREE.IcosahedronGeometry(r2, 1), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.4 * noise2(p.getX(i) / r2 * 2 + x * 40, p.getY(i) / r2 * 2 + p.getZ(i) / r2 + y * 30); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k) } c.computeVertexNormals(); return mesh(g, c, coal, x, y, z, [q() * 3, q() * 3, 0]) }
      mesh(g, packed(0.42, 1, 0.16), snowBall, 0, 0.27, 0, null, [1.04, 0.88, 1]); mesh(g, packed(0.295, 2, 0.15), snowBall, 0.012, 0.79, 0.005, [0, 1, 0.05], [1.02, 0.93, 1]); mesh(g, packed(0.2, 3, 0.13), snowBall, 0.004, 1.165, 0.012, [0, 2, 0], [1, 0.95, 1])
      const skirt = mesh(g, packed(0.66, 4, 0.1), snow, 0, -0.03, 0, null, [1, 0.17, 0.96]); skirt.castShadow = false; mesh(g, packed(0.27, 6, 0.3), snowBall, 0, 0.58, 0, null, [1.03, 0.2, 1.03])
      chunk(0.021, -0.066, 1.215, 0.188); chunk(0.024, 0.07, 1.222, 0.184); for (let i = -2; i <= 2; i++) chunk(0.0115 + q() * 0.004, i * 0.036 + (q() - 0.5) * 0.008, 1.1 + i * i * 0.0065 + (q() - 0.5) * 0.008, 0.196); for (let i = 0; i < 3; i++) chunk(0.02 + q() * 0.006, (q() - 0.5) * 0.02, 0.67 + i * 0.1, 0.285 - Math.abs(i - 1) * 0.012)
      const nose = new THREE.CylinderGeometry(0.004, 0.024, 0.19, 12, 9), np = nose.attributes.position; for (let i = 0; i < np.count; i++) { const y = np.getY(i), k = 1 + 0.12 * Math.sin(y * 170 + np.getX(i) * 40); np.setXYZ(i, np.getX(i) * k + Math.pow(y + 0.095, 2) * 0.5, y, np.getZ(i) * k) } nose.computeVertexNormals(); mesh(g, nose, std({ color: 0xa8481a, roughness: 0.82 }), 0, 1.165, 0.275, [Math.PI / 2, 0, 0.1])
      const felt = std({ color: 0x17130f, roughness: 0.96, envMapIntensity: 0.3 }), T = [0.02, 1.31, -0.005], tilt = [-0.1, 0, 0.13]
      mesh(g, lathe([[0, 0], [0.2, 0.004], [0.215, 0.012], [0.21, 0.02], [0.135, 0.02], [0.125, 0.09], [0.128, 0.17], [0.118, 0.186], [0.06, 0.178], [0, 0.174]]), felt, ...T, tilt, [1, 1, 0.94]); mesh(g, new THREE.CylinderGeometry(0.13, 0.136, 0.034, 28, 1, true), M.wine, T[0] - 0.004, T[1] + 0.04, T[2], tilt, [1, 1, 0.94]); mesh(g, packed(0.12, 7, 0.2), snowBall, T[0] - 0.026, T[1] + 0.18, T[2] - 0.02, tilt, [1, 0.17, 0.9])
      // 毛线围巾：一圈松松搭着，两头垂下来
      const loop = new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 6.283; return new THREE.Vector3(Math.sin(a) * 0.2, 1.005 + 0.018 * Math.sin(a * 2 + 1) - 0.03 * Math.cos(a), Math.cos(a) * 0.196) }), true), wool = std({ color: 0x5c1118, roughness: 1, normalMap: SCAN.barkN, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.35 })
      const ring = new THREE.TubeGeometry(loop, 60, 0.042, 12, true), ru = ring.attributes.uv; for (let i = 0; i < ru.count; i++) ru.setXY(i, ru.getX(i) * 3, ru.getY(i)); mesh(g, ring, wool)
      for (const [x, l, rz] of [[0.075, 0.33, 0.1], [0.12, 0.25, 0.24]]) { const e = new THREE.BoxGeometry(0.085, l, 0.026, 3, 10, 1), p = e.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / l; p.setXYZ(i, p.getX(i) * (1 + 0.12 * Math.sin(y * 7)), p.getY(i), p.getZ(i) + Math.cos(y * 2.6) * 0.045 + Math.sin(y * 9 + x * 30) * 0.007) } e.computeVertexNormals(); mesh(g, e, wool, x, 0.975 - l / 2, 0.232, [-0.04, 0.2, rz]) }
      const branch = (pts, r0) => { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(v => new THREE.Vector3(...v))), 12, r0, 6); mesh(g, t, M.bark) }
      for (const s of [-1, 1]) { branch([[s * 0.24, 0.86, 0], [s * 0.4, 0.95, 0.03], [s * 0.52, 0.99, 0.02], [s * 0.68, 1.13, 0.06]], 0.011); branch([[s * 0.52, 0.99, 0.02], [s * 0.63, 0.99, 0.07], [s * 0.7, 1.02, 0.1]], 0.007); branch([[s * 0.58, 1.03, 0.03], [s * 0.6, 1.12, 0], [s * 0.59, 1.2, -0.02]], 0.006) }
    },
    minitree(g, spin) { const t = createTree({ H: 1.05, R: 0.4, density: 0.14, seed: 33, env: env.bokeh, baubles: 22, dust: 60 }); t.group.position.y = 0.12; g.add(t.group); mesh(g, lathe([[0, 0], [0.1, 0], [0.13, 0.14], [0.12, 0.15], [0, 0.14]]), M.wine); spin.push(x => t.tick(x)); g.lights = (h, m) => t.setLights(h, m) },
    nutcracker(g) {
      const red = std({ color: 0xa31425, roughness: 0.3 }), blue = std({ color: 0x14264d, roughness: 0.35 }), skin = std({ color: 0xe9b98c, roughness: 0.4 }), wh = std({ color: 0xf5f0e6, roughness: 0.8 }), bk = std({ color: 0x0b0a0c, roughness: 0.25 }), gd = M.brass
      mesh(g, RB(0.24, 0.05, 0.2), bk, 0, 0.025, 0); for (const s of [-1, 1]) { mesh(g, lathe([[0, 0], [0.042, 0], [0.036, 0.14], [0, 0.14]]), bk, s * 0.05, 0.05, 0); mesh(g, lathe([[0, 0], [0.036, 0], [0.04, 0.16], [0, 0.16]]), wh, s * 0.05, 0.18, 0); mesh(g, new THREE.CapsuleGeometry(0.026, 0.2, 6, 14), red, s * 0.125, 0.5, 0.005, [0, 0, s * 0.1]); mesh(g, new THREE.SphereGeometry(0.028, 14, 10), skin, s * 0.14, 0.375, 0.01); mesh(g, lathe([[0, 0], [0.05, 0], [0.036, 0.025], [0, 0.03]]), gd, s * 0.112, 0.615, 0) }
      mesh(g, lathe([[0, 0], [0.095, 0], [0.085, 0.1], [0.1, 0.28], [0.05, 0.31], [0, 0.31]]), red, 0, 0.33, 0, null, [1, 1, 0.78]); mesh(g, new THREE.CylinderGeometry(0.097, 0.097, 0.03, 32), bk, 0, 0.42, 0, null, [1, 1, 0.8]); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) mesh(g, new THREE.SphereGeometry(0.009, 10, 8), gd, s * 0.03, 0.465 + i * 0.04, 0.072)
      mesh(g, lathe([[0, 0], [0.06, 0.005], [0.066, 0.07], [0.06, 0.14], [0, 0.145]]), skin, 0, 0.64, 0); for (const s of [-1, 1]) { mesh(g, new THREE.SphereGeometry(0.0085, 10, 8), bk, s * 0.024, 0.73, 0.06); mesh(g, new THREE.CapsuleGeometry(0.008, 0.028, 4, 8), wh, s * 0.02, 0.692, 0.066, [0, 0, s * 1.2]) } mesh(g, new THREE.SphereGeometry(0.05, 18, 12), wh, 0, 0.655, 0.035, null, [0.9, 0.75, 0.6]); mesh(g, new THREE.SphereGeometry(0.07, 18, 12), wh, 0, 0.71, -0.02, null, [1.02, 0.9, 0.8]); mesh(g, new THREE.ConeGeometry(0.009, 0.03, 8), skin, 0, 0.712, 0.074, [1.4, 0, 0])
      mesh(g, lathe([[0, 0], [0.07, 0], [0.078, 0.13], [0, 0.135]]), blue, 0, 0.775, 0); mesh(g, new THREE.CylinderGeometry(0.0725, 0.0715, 0.02, 32), gd, 0, 0.79, 0); mesh(g, new THREE.SphereGeometry(0.018, 12, 10), gd, 0, 0.85, 0.076); mesh(g, new THREE.ConeGeometry(0.02, 0.1, 10), red, 0, 0.95, 0.03)
    },
    poinsettia(g) {
      mesh(g, lathe([[0, 0], [0.1, 0], [0.145, 0.2], [0.155, 0.2], [0.155, 0.23], [0.13, 0.23], [0.12, 0.2], [0, 0.19]]), M.brass)
      const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.055, 0.06, 0, 0.17); s.quadraticCurveTo(-0.055, 0.06, 0, 0); const lg = new THREE.ShapeGeometry(s, 8), p = lg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -Math.abs(p.getX(i)) * 0.35 - Math.pow(p.getY(i), 2) * 1.8); lg.computeVertexNormals()
      const r = rng(6), n = 110, red = new THREE.InstancedMesh(lg, std({ side: THREE.DoubleSide, roughness: 0.6 }), n), o = new THREE.Object3D(), c = new THREE.Color(); o.rotation.order = 'YXZ'
      for (let i = 0; i < n; i++) { const fl = i % 9, a = r() * 6.28, q = fl ? 0.045 + (fl / 9) * 0.13 : 0, green = i > 72; o.position.set(Math.cos(fl * 0.7 * 2.4) * q, green ? 0.22 + r() * 0.1 : 0.4 - q * 0.7 + r() * 0.03, Math.sin(fl * 0.7 * 2.4) * q); o.rotation.set(green ? 1.25 + r() * 0.4 : 1.0 + r() * 0.35, a, 0); o.scale.setScalar(0.7 + r() * 0.4); o.updateMatrix(); red.setMatrixAt(i, o.matrix); red.setColorAt(i, green ? c.setRGB(0.02, 0.11 + r() * 0.07, 0.045) : c.setRGB(0.5 + r() * 0.25, 0.012, 0.03)) } red.castShadow = true; g.add(red)
    },
    globe(g, spin) {
      mesh(g, lathe([[0, 0], [0.105, 0], [0.11, 0.02], [0.09, 0.05], [0.086, 0.07], [0, 0.07]], 48), M.wood); mesh(g, new THREE.TorusGeometry(0.087, 0.006, 8, 48), M.brass, 0, 0.066, 0, [Math.PI / 2, 0, 0]); mesh(g, new THREE.SphereGeometry(0.1, 32, 10, 0, 6.2832, 0, 1.1), snow, 0, 0.02, 0, null, [0.98, 0.72, 0.98])
      const t = createTree({ H: 0.13, R: 0.045, density: 0.06, seed: 5, env: env.bokeh, baubles: 8, dust: 0 }); t.group.position.y = 0.088; g.add(t.group); t.star.flare.visible = false
      const n = 130, r = rng(2), d = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) d[i] = r(); const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(d, 3)); const pts = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.time, uPx: U.pixel }, vertexShader: 'uniform float uTime,uPx;void main(){float y=fract(position.y-uTime*.07*(.6+position.x));float R=sqrt(max(0.,1.-pow(y*2.-1.,2.)))*.098;float a=position.z*6.283+uTime*.3;float r=sqrt(position.x)*R;vec4 m=modelViewMatrix*vec4(cos(a)*r,.085+y*.165,sin(a)*r,1.);gl_Position=projectionMatrix*m;gl_PointSize=max(1.,.0055*uPx/-m.z);}', fragmentShader: 'void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.8,.9,1.)*max(1.-d,0.),1.);}' })); pts.frustumCulled = false; g.add(pts)
      const gl = mesh(g, new THREE.SphereGeometry(0.115, 48, 32), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, roughness: 0.02, envMap: env.bokeh, envMapIntensity: 1.6, clearcoat: 1, depthWrite: false }), 0, 0.165, 0); gl.castShadow = false; gl.renderOrder = 7
    },
    ginger(g) {
      const gb = std({ color: 0x8a4a1d, roughness: 0.85 }), ic = std({ color: 0xfffaf0, roughness: 0.35 }), sh = new THREE.Shape([[-0.12, 0], [0.12, 0], [0.12, 0.13], [0, 0.25], [-0.12, 0.13]].map(p => new THREE.Vector2(...p)))
      mesh(g, new THREE.CylinderGeometry(0.21, 0.215, 0.015, 48), M.porcelain, 0, 0.008, 0); mesh(g, new THREE.ExtrudeGeometry(sh, { depth: 0.24, bevelSize: 0.004, bevelThickness: 0.004 }), gb, 0, 0.015, -0.12); for (const s of [-1, 1]) { mesh(g, RB(0.205, 0.014, 0.3, 0.005), gb, s * 0.075, 0.2, 0, [0, 0, -s * Math.PI / 4]); for (let i = 0; i < 9; i++) { mesh(g, new THREE.SphereGeometry(0.013, 10, 8), ic, s * 0.146, 0.127, -0.14 + i * 0.035); mesh(g, new THREE.SphereGeometry(0.013, 10, 8), i % 2 ? M.wine : M.green, s * (0.045 + (i % 3) * 0.032), 0.238 - (i % 3) * 0.032, -0.12 + i * 0.03) } }
      for (let i = 0; i < 10; i++) mesh(g, new THREE.SphereGeometry(0.014, 10, 8), ic, 0, 0.279, -0.14 + i * 0.031); mesh(g, RB(0.06, 0.09, 0.012, 0.005), ic, 0, 0.06, 0.124); mesh(g, RB(0.048, 0.08, 0.014, 0.005), M.wine, 0, 0.057, 0.126); const w = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.0, 0.4) }); mesh(g, new THREE.CircleGeometry(0.02, 20), w, 0, 0.165, 0.1255); for (const s of [-1, 1]) mesh(g, new THREE.PlaneGeometry(0.05, 0.05), w, s * 0.1255, 0.085, 0, [0, s * Math.PI / 2, 0]); mesh(g, RB(0.045, 0.09, 0.045, 0.006), gb, 0.07, 0.27, -0.05); mesh(g, new THREE.SphereGeometry(0.03, 14, 10), ic, 0.07, 0.315, -0.05, null, [1, 0.5, 1])
    },
    candles(g) { [[0, 0, 0.2, 0.045], [0.1, 0.04, 0.13, 0.04], [-0.05, 0.1, 0.09, 0.045]].forEach(([x, z, h, r]) => { mesh(g, lathe([[0, 0], [r, 0], [r, h], [r * 0.82, h + 0.004], [r * 0.7, h - 0.012], [0, h - 0.014]]), std({ color: 0xf0ddb8, roughness: 0.5, emissive: 0xff7d2a, emissiveIntensity: 0.3 }), x, 0, z); flame(g, x, h + 0.022, z) }); mesh(g, new THREE.CylinderGeometry(0.19, 0.2, 0.012, 40), M.brass, 0.02, 0.004, 0.04) },
    lantern(g) { const l = models.lantern.clone(true); g.add(l); const s = glowSprite('#ff9d40', 1.3, 0.8); s.position.y = 0.16; g.add(s) },
    candelabra(g) { const l = models.candle.clone(true); l.scale.setScalar(0.85); g.add(l) },
    box(g) { const a = giftBox(0.44, 0.32, 0.36, '#8d1426', '#e8c06a', false), b = giftBox(0.28, 0.24, 0.28, '#123f33', '#f3e6cf'), c = giftBox(0.24, 0.17, 0.2, '#e9dfcd', '#a31425'); b.position.set(0.36, 0, 0.12); b.rotation.y = 0.4; c.position.set(-0.05, 0.36, 0); c.rotation.y = 0.35; g.add(a, b, c); c.position.y = 0.345 }
  }
  function build(t) { const g = new THREE.Group(), spin = []; make[t](g, spin); mergeStatic(g, o => !!o.tick); g.blob = contactShadow(g, 0, 0, SIZE[t] * 2.8, SIZE[t] * 2.8, 0.012); g.spin = spin; return g }

  // 已摆放
  const placed = new Map(), layer = new THREE.Group(); scene.add(layer)
  let lights = [0, 'twinkle']
  function sync(list) {
    const seen = new Set()
    for (const d of list) {
      if (!make[d.t]) continue
      seen.add(d.id); let e = placed.get(d.id)
      if (!e) { e = { g: build(d.t), pop: U.time.value }; layer.add(e.g); placed.set(d.id, e); e.g.lights?.(...lights) }
      e.d = d; if (e.fly) continue
      e.g.position.set(d.x, d.y < 0.4 ? Math.max(d.y, floorAt(d.x, d.z) - 0.02) : d.y, d.z); e.g.rotation.y = d.r // 湖面缩小后，旧存档里放在冰面上的摆件会落到岸上，抬到雪面
    }
    for (const [id, e] of placed) if (!seen.has(id)) { if (e.fly) endFlight(e); layer.remove(e.g); placed.delete(id) }
  }

  // 麋鹿绕树飞行：助跑、盘旋上升、绕过树顶再回到原地。身后有冷色残影和星尘
  const FLY = 14, GHOSTS = 7, ghostGeo = Array.from({ length: GHOSTS }, (_, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', deerGeo.attributes.position); g.setAttribute('q', deerGeo.attributes.q); g.setDrawRange(0, Math.round(deerGeo.attributes.position.count * (0.5 - i * 0.05))); return g })
  // 身后的光带：一条沿轨迹展开的薄纱，由金渐变到冰蓝
  const RIB = 72, ribbonMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.time }, vertexShader: 'attribute vec3 k;varying vec3 vK;void main(){vK=k;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform float uTime;varying vec3 vK;void main(){float e=1.-abs(vK.y*2.-1.),s=.55+.45*sin(vK.x*34.+uTime*5.+sin(vK.y*5.+vK.x*9.)*1.6);
    vec3 c=mix(vec3(1.,.6,.2),mix(vec3(.25,.65,1.),vec3(.45,.3,.95),smoothstep(.5,1.,vK.x)),smoothstep(.05,.45,vK.x));gl_FragColor=vec4(c*(pow(e,1.6)*.34*s+pow(e,12.)*.5)*pow(1.-vK.x,1.5)*vK.z,1.);}` })
  const makeRibbon = () => { const g = new THREE.BufferGeometry(), I = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RIB * 6), 3)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(RIB * 6), 3)); for (let i = 0; i < RIB - 1; i++) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(I); const m = new THREE.Mesh(g, ribbonMat); m.frustumCulled = false; m.renderOrder = 4; layer.add(m); return m }
  const tanV = new THREE.Vector3(), tan2 = new THREE.Vector3(), posV = new THREE.Vector3()
  function flightPath(d) {
    const a0 = Math.atan2(d.z, d.x), f = [Math.sin(d.r), Math.cos(d.r)], turn = Math.sign(d.x * f[1] - d.z * f[0]) || 1, P = [[d.x, d.y, d.z], [d.x + f[0] * 1.6, d.y + 0.05, d.z + f[1] * 1.6]]
    const N = 11, r0 = Math.max(9.6, Math.hypot(d.x, d.z)); for (let i = 1; i < N; i++) { const k = i / N, a = a0 + turn * (0.3 + k * (Math.PI * 2 - 0.6)), up = Math.sin(Math.PI * Math.pow(k, 0.9)), r = r0 + (8.4 - r0) * up + Math.sin(k * 9) * 0.5; P.push([Math.cos(a) * r, 0.7 + 11.2 * Math.pow(up, 1.15), Math.sin(a) * r]) }
    P.push([d.x - f[0] * 2.2, d.y + 0.35, d.z - f[1] * 2.2], [d.x, d.y, d.z])
    return new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p)), false, 'centripetal')
  }
  function endFlight(e) {
    for (const g of e.fly.ghosts) { layer.remove(g); g.material.dispose() } layer.remove(e.fly.ribbon); e.fly.ribbon.geometry.dispose()
    e.fly = null; const u = e.g.deer.material.uniforms; u.uRun.value = 0; e.g.rotation.set(0, e.d.r, 0); e.g.position.set(e.d.x, e.d.y, e.d.z); if (e.g.blob) e.g.blob.visible = true
  }
  // 从指定位置找最近的鹿起飞，身边的同伴稍后跟上。返回是否真的起飞
  function flyDeer([x, y, z]) {
    const herd = [...placed.values()].filter(e => e.d.t === 'deer' && !e.fly && Math.hypot(e.d.x - x, e.d.z - z) < 5 && !insideHouse(e.d.x, e.d.z)).sort((a, b) => Math.hypot(a.d.x - x, a.d.z - z) - Math.hypot(b.d.x - x, b.d.z - z)).slice(0, 3)
    if (!herd.length || Math.hypot(herd[0].d.x - x, herd[0].d.z - z) > 1) return false
    herd.forEach((e, i) => {
      const ghosts = ghostGeo.map((g, k) => { const p = new THREE.Points(g, deerMat(0, 0.25 + 0.75 * k / GHOSTS)); p.renderOrder = 4; p.frustumCulled = false; p.visible = false; layer.add(p); return p })
      e.fly = { t: -i * 0.9, path: flightPath(e.d), ghosts, ribbon: makeRibbon(), trail: [], acc: 0, up: false }
    })
    audio.playCue('magic'); return true
  }
  function tickFlight(e, dt) {
    const f = e.fly; f.t += dt; if (f.t < 0) return
    if (!f.up) { f.up = true; if (e.g.blob) e.g.blob.visible = false; fx.burst([e.d.x, e.d.y + 0.6, e.d.z], { radius: 2.6, life: 1.9, size: 0.42, c1: '#e8963a', c2: '#5fa8e0' }); audio.playCue('star'); onFly(e.d, false) }
    if (f.t >= FLY) { fx.burst([e.d.x, e.d.y + 0.5, e.d.z], { kind: 'flake', radius: 2.1, life: 2.2, size: 0.4, c1: '#4f9fe0', c2: '#e8a850', face: e.d.r }); audio.playCue('star'); const d = e.d; endFlight(e); onFly(d, true); return }
    // 起步和落地放慢，中段匀速
    const k = f.t / FLY, ease = 0.13, v = 1 / (1 - ease), s = k < ease ? v * k * k / (2 * ease) : k > 1 - ease ? 1 - v * (1 - k) * (1 - k) / (2 * ease) : v * (k - ease / 2)
    const p = e.g.position; f.path.getPointAt(s, p); f.path.getTangentAt(Math.min(s, 0.999), tanV); f.path.getTangentAt(Math.min(s + 0.012, 0.999), tan2)
    const settle = Math.min(1, (FLY - f.t) / 1.1), bank = Math.atan2(tanV.z * tan2.x - tanV.x * tan2.z, 1) * 5
    e.g.rotation.order = 'YXZ'; e.g.rotation.set(-Math.asin(Math.max(-0.7, Math.min(0.7, tanV.y))) * 0.8 * settle, Math.atan2(tanV.x, tanV.z), Math.max(-0.5, Math.min(0.5, -bank)) * settle)
    const u = e.g.deer.material.uniforms, run = Math.min(1, f.t / 0.5) * Math.min(1, (FLY - f.t) / 0.7); u.uRun.value = run; u.uPh.value += dt * (7.5 + 3 * (1 - k)); u.uLook.value *= 0.9
    // 残影沿飞过的轨迹排开，越远越淡
    f.trail.unshift({ t: f.t, p: p.clone(), r: e.g.rotation.clone(), ph: u.uPh.value }); while (f.trail.length && f.trail[f.trail.length - 1].t < f.t - 2.8) f.trail.pop()
    let j = 0; f.ghosts.forEach((g, i) => { const want = f.t - (i + 1) * 0.17; while (j < f.trail.length - 1 && f.trail[j].t > want) j++; const h = f.trail[j]; g.visible = h.t <= want + 0.02 && run > 0.05; g.position.copy(h.p); g.rotation.copy(h.r); g.scale.setScalar(1 + i * 0.012); const q = g.material.uniforms; q.uRun.value = run; q.uPh.value = h.ph; q.uFade.value = 1.05 * Math.pow(1 - i / GHOSTS, 1.2) * run })
    const rp = f.ribbon.geometry.attributes.position, rk = f.ribbon.geometry.attributes.k, last = f.trail.length - 1
    for (let i = 0; i < RIB; i++) { const c = i / (RIB - 1), h = f.trail[Math.min(last, Math.round(c * last))], a = f.t - h.t, w = 0.1 + 0.34 * Math.min(1, a / 0.9), y = h.p.y + 0.95 + Math.sin(a * 3.2 + f.t) * 0.12 * a; rp.setXYZ(i * 2, h.p.x, y - w, h.p.z); rp.setXYZ(i * 2 + 1, h.p.x, y + w, h.p.z); rk.setXYZ(i * 2, a / 2.8, 0, run); rk.setXYZ(i * 2 + 1, a / 2.8, 1, run) }
    rp.needsUpdate = rk.needsUpdate = true
    f.acc += dt * 230 * run; const n = Math.floor(f.acc); f.acc -= n
    if (n) { posV.copy(tanV).multiplyScalar(-0.45); const c = Math.ceil(n / 2); fx.comet(p.x + posV.x, p.y + 0.95 + posV.y, p.z + posV.z, c, 0.5); if (n > c) fx.comet(p.x, p.y + 0.15, p.z, n - c, 0.7) }
  }

  // 树下的礼物
  const gifts = new Map(), gl = new THREE.Group(); scene.add(gl)
  function syncGifts(list) {
    const show = list.slice(0, 9), seen = new Set(show.map(g => g.id))
    show.forEach((g, i) => {
      let e = gifts.get(g.id)
      if (!e) {
        const r = rng(i * 7 + g.id.length + 3), w = 0.3 + r() * 0.16, b = giftBox(w, 0.2 + r() * 0.16, w * 0.85, g.boxColor || '#a61e32', g.ribbonColor || '#f0c46c'); e = { g: b, open: g.claimed ? 1 : 0 }
        e.halo = glowSprite('#ffc66e', 1.15, 0.32); e.halo.position.y = 0.25; b.add(e.halo); contactShadow(b, 0, 0, 0.85, 0.85, 0.01); gl.add(b); gifts.set(g.id, e)
      }
      const a = 1.35 + i * 0.47, q = 1.12 + (i % 2) * 0.3
      e.g.position.set(treeSpot.x - Math.sin(a) * q, treeSpot.y, treeSpot.z + Math.cos(a - 0.9) * q); e.g.rotation.y = i * 0.8; e.d = g
    })
    for (const [id, e] of gifts) if (!seen.has(id)) { gl.remove(e.g); gifts.delete(id) }
  }

  // 摆放预览
  let ghost = null
  return {
    flyDeer, flying: () => { for (const e of placed.values()) if (e.fly?.up) return e.g.position; return null }, sync, syncGifts, placed, gifts, SIZE,
    // 站在地上的摆件和礼物都要绕开走
    footprints() {
      const out = []
      for (const { d, fly } of placed.values()) { if (fly || d.y > floorAt(d.x, d.z) + 0.3) continue; if (d.t === 'deer') for (const k of [-0.38, 0, 0.42]) out.push({ x: d.x + Math.sin(d.r) * k, z: d.z + Math.cos(d.r) * k, r: 0.2 }); else if (d.t === 'box') out.push({ x: d.x, z: d.z, r: 0.27 }, { x: d.x + Math.cos(d.r) * 0.36 + Math.sin(d.r) * 0.12, z: d.z - Math.sin(d.r) * 0.36 + Math.cos(d.r) * 0.12, r: 0.18 }); else out.push({ x: d.x, z: d.z, r: Math.min(SIZE[d.t] * 0.9, 0.42) }) }
      for (const e of gifts.values()) out.push({ x: e.g.position.x, z: e.g.position.z, r: 0.22 })
      return out
    },
    setLights(h, m) { lights = [h, m]; placed.forEach(e => e.g.lights?.(h, m)) },
    setGhost(t) { if (ghost) { scene.remove(ghost); ghost = null } if (t) { ghost = build(t); const c = new THREE.Mesh(new THREE.RingGeometry(SIZE[t] * 1.05, SIZE[t] * 1.05 + 0.03, 64), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.5), transparent: true, opacity: 0.9, depthWrite: false })); c.rotation.x = -Math.PI / 2; c.position.y = 0.03; ghost.add(c); ghost.ring = c; scene.add(ghost) } },
    moveGhost(x, y, z, r, ok) { if (!ghost) return; ghost.position.set(x, y + 0.02 + Math.sin(U.time.value * 3) * 0.012, z); ghost.rotation.y = r; ghost.ring.material.color.setRGB(...(ok ? [1.6, 1.1, 0.5] : [1.6, 0.15, 0.1])) },
    tick(t, dt) {
      if (ghost) ghost.spin.forEach(f => f(t))
      const me = player()
      for (const e of placed.values()) if (e.g.deer) { if (e.fly) tickFlight(e, dt); else { const dx = me.x - e.d.x, dz = me.z - e.d.z, near = dx * dx + dz * dz < 30, side = Math.cos(e.d.r) * dx - Math.sin(e.d.r) * dz, l = e.g.deer.material.uniforms.uLook; l.value += ((near ? Math.max(-1, Math.min(1, side * 0.6)) : 0) - l.value) * Math.min(1, dt * 2.5) } }
      for (const e of placed.values()) { e.g.spin.forEach(f => f(t)); const k = Math.min(1, (t - e.pop) / 0.6); e.g.scale.setScalar(k >= 1 ? 1 : 1 + Math.pow(2, -9 * k) * Math.sin((k * 9 - 0.75) * 2.09) * -1 || 0.001) }
      for (const e of gifts.values()) { const want = e.d.claimed ? 1 : 0; e.open += (want - e.open) * Math.min(1, dt * 4); const l = e.g.lid; l.position.y = l.userData.h ??= l.position.y; l.position.y += e.open * 0.05; l.position.x = e.open * -0.2; l.rotation.z = e.open * 0.75; e.halo.visible = !e.d.claimed && !e.d.locked; e.halo.material.opacity = 0.6 + 0.4 * Math.sin(t * 2 + e.g.position.x * 9) }
    }
  }
}
