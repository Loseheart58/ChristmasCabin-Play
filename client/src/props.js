// 实景扫描的家具与摆件（Poly Haven，CC0）。网格由 tools/props 合并减面，量化后存进 models/props.bin
import * as THREE from '../vendor/three.bundle.js'

const url = f => new URL('../models/' + f, import.meta.url).href

export async function loadProps() {
  const r = await fetch(url('props.bin')); if (!r.ok) throw new Error('摆件没有载入')
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(buf).getUint32(0, true), base = 4 + n
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), L = new THREE.TextureLoader(), tex = {}
  await Promise.all([...new Set(head.flatMap(e => e.prims.map(p => p.tex).filter(Boolean)))].flatMap(k => ['c', 'n', 'r'].map(async q => {
    const t = await L.loadAsync(url(`prop_${k}_${q}.webp`)); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (q === 'c') t.colorSpace = THREE.SRGBColorSpace; tex[k + q] = t
  })))
  const out = {}
  for (const e of head) out[e.name] = {
    size: e.hi.map((v, k) => v - e.lo[k]), lo: e.lo,
    prims: e.prims.map(p => {
      const P = new Uint16Array(buf, base + p.p, p.n * 4), N = new Int8Array(buf, base + p.q, p.n * 4), pos = new Float32Array(p.n * 3), nor = new Float32Array(p.n * 3), g = new THREE.BufferGeometry()
      for (let i = 0; i < p.n; i++) for (let k = 0; k < 3; k++) { pos[i * 3 + k] = e.lo[k] + P[i * 4 + k] / 65535 * (e.hi[k] - e.lo[k]); nor[i * 3 + k] = N[i * 4 + k] / 127 }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(buf.slice(base + p.t, base + p.t + p.n * 8)), 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf.slice(base + p.i, base + p.i + p.c * 2)), 1))
      return { g, glass: p.glass, tex: p.tex, metal: p.metal ?? 1 }
    })
  }
  return { list: out, tex }
}

// 朝上的面落一层雪，给放在室外的东西用
export function snowy(m, amount) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{float up=dot(normalize(mix(normal,vNormal,.45)),(viewMatrix*vec4(0.,1.,0.,0.)).xyz);float sn=smoothstep(${(1 - amount).toFixed(2)},${(1.12 - amount).toFixed(2)},up);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.72,.86),sn);roughnessFactor=mix(roughnessFactor,.95,sn);metalnessFactor*=1.-sn;normal=normalize(mix(normal,vNormal,sn*.8));}`)
  }
  m.customProgramCacheKey = () => 'snowy' + amount
  return m
}

export function createProps({ list, tex }, env) {
  const mats = new Map(), glass = new THREE.MeshStandardMaterial({ color: 0xffd9a8, transparent: true, opacity: 0.2, roughness: 0.06, envMap: env.room, envMapIntensity: 1.2, depthWrite: false })
  const mat = (k, o) => {
    const id = k + JSON.stringify(o); if (mats.has(id)) return mats.get(id)
    const m = new THREE.MeshStandardMaterial({ map: tex[k + 'c'], normalMap: tex[k + 'n'], roughnessMap: tex[k + 'r'], metalnessMap: o.metal ? tex[k + 'r'] : null, metalness: o.metal, roughness: 1, envMap: o.out ? env.night : env.room, envMapIntensity: 0.8 })
    if (o.tint) m.color.setRGB(...o.tint)
    if (o.snow) snowy(m, o.snow)
    mats.set(id, m); return m
  }
  // name 名称；o：out 放在室外，snow 积雪多少，tint 染色
  return function prop(parent, name, x, y, z, ry = 0, s = 1, o = {}) {
    const g = new THREE.Group(), e = list[name]; g.position.set(x, y, z); g.rotation.set(o.rx || 0, ry, o.rz || 0); g.scale.setScalar(s); parent.add(g)
    if (e) for (const p of e.prims) { const m = new THREE.Mesh(p.g, p.glass ? glass : mat(p.tex, { out: o.out, snow: o.snow, tint: o.tint, metal: p.metal })); m.castShadow = !p.glass; m.receiveShadow = true; g.add(m) }
    return g
  }
}
