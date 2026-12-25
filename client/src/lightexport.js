// 供 tools/light/bake.cjs 使用：把静止的小屋和灯位导出成三角形与灯光列表。玩游戏时不会用到
import * as THREE from '../vendor/three.bundle.js'
import { HOUSE as H, LAMPS, MOON_DIR, groundHeight } from './land.js'

const cache = new Map()
function albedo(m) {
  if (cache.has(m)) return cache.get(m)
  let k = 1; const im = m.map?.image
  if (im && (im.width || im.naturalWidth)) try {
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; let s = 0
    for (let i = 0; i < d.length; i += 4) s += Math.pow(d[i] / 255, 2.2) * 0.4 + Math.pow(d[i + 1] / 255, 2.2) * 0.45 + Math.pow(d[i + 2] / 255, 2.2) * 0.15; k = s / 1024
  } catch {}
  const c = m.color || { r: 0.5, g: 0.5, b: 0.5 }, v = k * (c.r * 0.4 + c.g * 0.45 + c.b * 0.15) * (m.metalness > 0.5 ? 0.6 : 1); cache.set(m, v); return v
}
export function exportLight(cabin, scene) {
  const out = [], a = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4()
  const box = new THREE.Box3(new THREE.Vector3(8, -2, -16), new THREE.Vector3(38, 12, 16))
  scene.updateMatrixWorld(true)
  const mesh = (o, mw) => {
    const g = o.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, mats = [].concat(o.material), groups = g.groups.length && mats.length > 1 ? g.groups : [{ start: 0, count: n, materialIndex: 0 }], col = g.attributes.color
    for (const q of groups) {
      const m = mats[q.materialIndex], al = albedo(m), two = m.side === THREE.DoubleSide ? 1 : 0
      for (let i = q.start; i < Math.min(n, q.start + q.count); i += 3) {
        const v = []; let inBox = false, tint = 0
        for (let k = 0; k < 3; k++) { const j = ix ? ix.getX(i + k) : i + k; a.fromBufferAttribute(p, j).applyMatrix4(mw); if (box.containsPoint(a)) inBox = true; v.push(a.x, a.y, a.z); tint += col && m.vertexColors ? (col.getX(j) + col.getY(j) + col.getZ(j)) / 9 : 1 / 3 }
        if (inBox) out.push(...v, al * tint, two)
      }
    }
  }
  const skip = o => o.isSprite || o.isPoints || o.isLine || o.userData.noBake
  const walk = o => {
    if (skip(o)) return
    if (o.isMesh && o.geometry && o.material) {
      const m = [].concat(o.material)[0]
      if (!m.transparent && !m.isShaderMaterial && !(m.isMeshBasicMaterial) && !o.isSkinnedMesh) { if (o.isInstancedMesh) { if (o.count * (o.geometry.index?.count || 0) < 4e5) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, I); mesh(o, M.multiplyMatrices(o.matrixWorld, I)) } } else mesh(o, o.matrixWorld) }
    }
    o.children.forEach(walk)
  }
  walk(cabin.root); scene.children.filter(o => o.userData.ground).forEach(walk)
  // 灯：组 直射 位置 强度 半径 射程 衰减 锥角余弦 朝向。组：0 炉火 1 室内灯 2 夜空 3 室外灯
  const L = [], light = (g, direct, p, k, r = 0.05, reach = 0, decay = 2, cos = -1, d = [0, -1, 0]) => L.push(['light', g, direct, ...p, k, r, reach, decay, cos, ...d].join(' '))
  for (const l of cabin.bakeLights) light(...l)
  for (const [x, z] of LAMPS) light(3, 1, [x, groundHeight(x, z) + 1.35, z], 2.2, 0.08)
  L.push(['moon', 2, ...MOON_DIR.toArray(), 3.4].join(' '), 'sky 2 1')
  return { tris: new Float32Array(out), lights: L.join('\n') }
}
