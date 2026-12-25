// 读取烘焙好的人体网格（来源与授权见 client/models/people_LICENSE.txt），并组成共用骨架的蒙皮网格
import * as THREE from '../vendor/three.bundle.js'

export async function loadHuman(url) {
  const buf = await (await fetch(url)).arrayBuffer(), n = new DataView(buf).getUint32(4, true), base = 8 + n
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), at = (T, [o, len]) => new T(buf.slice(base + o, base + o + len * T.BYTES_PER_ELEMENT))
  const parts = {}
  for (const p of meta.parts) {
    const g = new THREE.BufferGeometry(), q = at(Uint16Array, p.pos), pos = new Float32Array(q.length)
    for (let i = 0; i < q.length; i++) pos[i] = p.lo[i % 3] + q[i] * p.sc[i % 3]
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, p.nor), 3, true))
    g.setAttribute('uv', new THREE.BufferAttribute(at(Uint16Array, p.uv), 2, true))
    g.setAttribute('skinIndex', new THREE.BufferAttribute(at(Uint8Array, p.si), 4))
    g.setAttribute('skinWeight', new THREE.BufferAttribute(at(Uint8Array, p.sw), 4, true))
    g.setIndex(new THREE.BufferAttribute(at(Uint16Array, p.idx), 1))
    g.userData.morphs = Object.keys(p.morph)
    if (g.userData.morphs.length) {
      g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = []
      for (const k of g.userData.morphs) {
        const m = p.morph[k], ix = at(Uint16Array, m.i), d = at(Int16Array, m.d), nn = at(Int8Array, m.n), P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3)
        ix.forEach((v, i) => { for (let c = 0; c < 3; c++) { P[v * 3 + c] = d[i * 3 + c] * m.k; N[v * 3 + c] = nn[i * 3 + c] / 66 } })
        g.morphAttributes.position.push(new THREE.BufferAttribute(P, 3)); g.morphAttributes.normal.push(new THREE.BufferAttribute(N, 3))
      }
    }
    parts[p.name] = g
  }
  return { ...meta, parts }
}
