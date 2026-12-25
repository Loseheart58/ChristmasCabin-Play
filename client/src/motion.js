// 动作捕捉片段：来源与授权见 client/models/people_LICENSE.txt。女、男各一包，用到时才下载
const packs = {}, wait = {}
export function motionPack(sex) {
  if (packs[sex]) return packs[sex]
  wait[sex] ??= (async () => {
    const b = await (await fetch(new URL(`../models/motion_${sex}.bin`, import.meta.url).href)).arrayBuffer(), n = new DataView(b).getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), B = h.bones.length
    for (const c of Object.values(h.clips)) { c.q = new Int16Array(b.slice(8 + n + c.q, 8 + n + c.q + c.n * B * 8)); c.o = new Int16Array(b.slice(8 + n + c.o, 8 + n + c.o + c.n * 6)); c.len = c.loop ? c.n / h.fps : (c.n - 1) / h.fps }
    packs[sex] = h
  })().catch(() => { delete wait[sex] })
  return null
}
// 取某一刻的姿势：out.q 是各骨头相对父级的四元数，out.o 是骨盆偏移（以腿长为单位）
export function samplePose(pack, name, t, out) {
  const c = pack.clips[name], B = pack.bones.length; out.q ??= new Float32Array(B * 4); out.o ??= [0, 0, 0]
  let f = (c.loop ? t % c.len : Math.min(t, c.len)) * pack.fps, i = Math.floor(f), j = i + 1; f -= i; if (c.loop) j %= c.n; else { i = Math.min(i, c.n - 1); j = Math.min(j, c.n - 1) }
  const a = i * B * 4, b = j * B * 4, q = c.q, r = out.q
  for (let k = 0; k < B * 4; k += 4) {
    const s = q[a + k] * q[b + k] + q[a + k + 1] * q[b + k + 1] + q[a + k + 2] * q[b + k + 2] + q[a + k + 3] * q[b + k + 3] < 0 ? -f : f, e = 1 - f
    const x = q[a + k] * e + q[b + k] * s, y = q[a + k + 1] * e + q[b + k + 1] * s, z = q[a + k + 2] * e + q[b + k + 2] * s, w = q[a + k + 3] * e + q[b + k + 3] * s, l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1)
    r[k] = x * l; r[k + 1] = y * l; r[k + 2] = z * l; r[k + 3] = w * l
  }
  for (let k = 0; k < 3; k++) out.o[k] = (c.o[i * 3 + k] * (1 - f) + c.o[j * 3 + k] * f) / 32767
  return out
}
