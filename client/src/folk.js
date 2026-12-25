// 篝火边的两位旅人：平时围火聊天，有人走近会招手，好友跳舞、鼓掌时跟着一起来。只在本机演出，不占联机流量
import * as THREE from '../vendor/three.bundle.js'
import { damp } from './core.js'
import { floorAt } from './player.js'
import { FIRE_PIT } from './decor.js'

const CAST = [
  { name: '守林人 老柯', a: 4.72, look: { coat: '#6b4a2a', scarf: '#7c1f24', hat: 'beanie', hairStyle: 'beard' }, lines: [
    '老柯：来，烤烤手。这堆火从入冬就没灭过。', '老柯：湖面上那几头鹿认得好人，走近了请它，能飞上天转一圈。', '老柯：屋里的唱片机有些年头了，挑一张放上，雪都下得慢些。', '老柯：想寄信就投那只红邮筒，朋友推门进来就能收到。', '老柯：按 M 朝天上放一道光试试，我年轻时可没这本事。'] },
  { name: '旅人 阿岚', a: 0.32, look: { coat: '#2f4a5c', scarf: '#d8c8a8', hat: 'none', hairStyle: 'tied' }, lines: [
    '阿岚：我走了三天山路，就为看这棵树亮起来。', '阿岚：在魔法里点跳舞，我们陪你一起跳！', '阿岚：把照片挂到树上，它会绕着树慢慢转，我昨晚看了很久。', '阿岚：屋里有面大镜子，换身衣服再去湖边拍照吧。', '阿岚：给孔明灯写个心愿，它会一直飘到山那边。'] }
]
const JOIN = { dance: 'dance', dance2: 'dance2', dance3: 'dance3', clap: 'clap', cheer: 'cheer', laugh: 'laugh' }

export function createFolk({ make, say }) {
  const [fx, fz] = FIRE_PIT, list = CAST.map(c => {
    const x = fx + Math.cos(c.a) * 1.55, z = fz + Math.sin(c.a) * 1.55, av = make(c.look, c.name); av.showLamp(false); av.root.position.set(x, floorAt(x, z), z)
    return { ...c, x, z, av, yaw: 0, line: Math.floor(Math.random() * c.lines.length), act: '', left: 0, near: false, face: 0 }
  })
  let turn = 0, turnT = 3, awake = false
  const play = (p, act, left) => { p.act = act; p.left = left }
  return {
    list,
    solids: list.map(p => ({ x: p.x, z: p.z, r: 0.3 })),
    talk(p) { say(p.lines[p.line++ % p.lines.length]); play(p, 'talk', 5); p.face = 8 },
    // people：玩家和好友，{ x, z, emote }
    tick(dt, cam, people, indoors) {
      const d = Math.hypot(cam.x - fx, cam.z - fz), show = d < (indoors ? 7 : 34); if (show !== awake) { awake = show; for (const p of list) p.av.root.visible = p.av.tail.visible = show } if (!show) return
      const close = people.filter(q => Math.hypot(q.x - fx, q.z - fz) < 10), star = close.find(q => JOIN[q.emote])
      if ((turnT -= dt) < 0) { turn = 1 - turn; turnT = 9 + Math.random() * 7; if (!star) { play(list[turn], 'talk', 5 + Math.random() * 3) } }
      list.forEach((p, i) => {
        const me = close.reduce((b, q) => { const e = Math.hypot(q.x - p.x, q.z - p.z); return e < b.e ? { e, q } : b }, { e: 99 }), near = me.e < 4.2
        if (near && !p.near && !star && !p.act) { play(p, 'wave', 3); p.face = 6 } p.near = near || p.near && me.e < 7
        if (star) { if (p.act !== JOIN[star.emote] && (p.wait = (p.wait ?? 0.6 + i * 0.7) - dt) < 0) play(p, JOIN[star.emote], 1e9) } else { p.wait = undefined; if (p.left > 1e6) p.left = 0 }
        if (p.act && (p.left -= dt) <= 0) p.act = ''
        if (!p.act && !star && turnT > 4 && i !== turn && Math.random() < dt * 0.16) play(p, 'nod', 2.4)
        p.face -= dt; const mate = list[1 - i], T = star || p.face > 0 && me.q ? star || me.q : { x: fx * 0.35 + mate.x * 0.65, z: fz * 0.35 + mate.z * 0.65 }, want = Math.atan2(T.x - p.x, T.z - p.z)
        if (!p.set) { p.yaw = want; p.set = true } p.yaw += Math.atan2(Math.sin(want - p.yaw), Math.cos(want - p.yaw)) * (1 - Math.exp(-2.6 * dt)); p.av.root.rotation.y = p.yaw
        p.lookY = damp(p.lookY || 0, near && p.act !== 'talk' ? THREE.MathUtils.clamp(Math.atan2(Math.sin(Math.atan2(me.q.x - p.x, me.q.z - p.z) - p.yaw), Math.cos(Math.atan2(me.q.x - p.x, me.q.z - p.z) - p.yaw)), -0.8, 0.8) : 0, 4, dt)
        p.av.update(dt, { state: 'idle', lookYaw: p.lookY, emote: p.act })
      })
    }
  }
}
