// 第三人称移动、碰撞与镜头
import * as THREE from '../vendor/three.bundle.js'
import { damp, clamp, isTouch } from './core.js'
import { HOUSE as H, groundHeight } from './land.js'

const ROOF_K = (H.ridge - H.eave) / H.z1
export const roofY = z => H.ridge + 0.1 - Math.abs(z) * ROOF_K
export const insideHouse = (x, z) => x > H.x0 + 0.05 && x < H.x1 && Math.abs(z) < H.z1
export function floorAt(x, z) {
  if (x >= H.porch && x <= H.x1 && Math.abs(z) <= 4.4) return H.floor
  if (x > H.porch - 0.85 && x < H.porch && Math.abs(z) < 1.45) return Math.max(groundHeight(x, z), 0.28 + (x - H.porch + 0.85) / 0.85 * 0.22)
  return Math.max(0, groundHeight(x, z))
}

export function createPlayer({ dom, camera, solids, trees }) {
  const pos = new THREE.Vector3(11.6, 0, -0.6), vel = new THREE.Vector3()
  const cam = { yaw: -1.72, pitch: 0.03, dist: 4.2, want: 4.2, cur: 4.2, target: new THREE.Vector3(11.6, 1.45, -0.6) }
  const keys = new Set(), stick = { x: 0, y: 0 }
  let yaw = -1.6, yawV = 0, tuck = 0, ground = pos.y, air = 0, sitting = null, enabled = false, lastLook = 0, sens = 1, moved = 0, invertDrag = 1, input = 0; const drag = { x: 0, y: 0 }
  try { sens = Number(localStorage.getItem('lodge.sens')) || 1 } catch {}

  const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')
  const onKey = {}
  addEventListener('keydown', e => {
    if (typing()) { if (e.key === 'Escape') document.activeElement.blur(); return }
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault()
    keys.add(e.code)
    if (!e.repeat) onKey.fn?.(e.code, e)
  })
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear())

  // 拖动转视角；短按算点击
  const ptrs = new Map(); let pinch = 0
  dom.addEventListener('pointerdown', e => { document.activeElement?.blur?.(); dom.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, d: 0, t: performance.now() }); pinch = 0 })
  dom.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p || !enabled) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.d += Math.abs(dx) + Math.abs(dy)
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) cam.want = clamp(cam.want * pinch / d, 1.6, 9); pinch = d; return }
    const k = (isTouch ? 0.0062 : 0.0046) * sens * invertDrag
    drag.x -= dx * k; drag.y += dy * k * 0.8; lastLook = performance.now()
  })
  const up = e => { const p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); pinch = 0; if (p && p.d < 8 && performance.now() - p.t < 350) onKey.tap?.(e) }
  dom.addEventListener('pointerup', up); dom.addEventListener('pointercancel', e => ptrs.delete(e.pointerId))
  dom.addEventListener('wheel', e => { e.preventDefault(); if (onKey.wheel?.(e)) return; cam.want = clamp(cam.want * Math.exp(e.deltaY * 0.0011), 1.6, 9) }, { passive: false })
  dom.addEventListener('contextmenu', e => e.preventDefault())

  const near = trees.filter(t => Math.hypot(t.x, t.z) < 46)
  let extras = []
  const push = (p, x, z, R) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < R) { p.x = x + dx / (d || 1) * R; p.z = z + dz / (d || 1) * R } }
  // 前方贴着墙或家具时返回 true，用来把提灯收回身侧
  function crowded(x, z) {
    for (const s of solids) if (s.h > 0.6 && (s.c ? Math.hypot(x - s.x, z - s.z) < s.r + 0.12 : x > s.x0 - 0.12 && x < s.x1 + 0.12 && z > s.z0 - 0.12 && z < s.z1 + 0.12)) return true
    for (const e of extras) if (Math.hypot(x - e.x, z - e.z) < e.r + 0.12) return true
    return Math.hypot(x, z) < 5.1
  }
  function collide(p, r = 0.34) {
    for (let n = 0; n < 2; n++) {
      for (const s of solids) {
        if (s.c) { const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), R = s.r + r; if (d < R && p.y < ground + s.h) { p.x = s.x + dx / (d || 1) * R; p.z = s.z + dz / (d || 1) * R } continue }
        const cx = clamp(p.x, s.x0, s.x1), cz = clamp(p.z, s.z0, s.z1), dx = p.x - cx, dz = p.z - cz, d2 = dx * dx + dz * dz
        if (d2 >= r * r) continue
        if (d2 > 1e-8) { const d = Math.sqrt(d2); p.x = cx + dx / d * r; p.z = cz + dz / d * r } else {
          const e = [p.x - s.x0, s.x1 - p.x, p.z - s.z0, s.z1 - p.z], i = e.indexOf(Math.min(...e)); if (i === 0) p.x = s.x0 - r; else if (i === 1) p.x = s.x1 + r; else if (i === 2) p.z = s.z0 - r; else p.z = s.z1 + r
        }
      }
      for (const t of near) push(p, t.x, t.z, t.r + r)
      for (const e of extras) push(p, e.x, e.z, e.r + r)
      const d = Math.hypot(p.x, p.z); if (d < 5.4) { p.x *= 5.4 / (d || 1); p.z *= 5.4 / (d || 1) }
      if (d > 34) { p.x *= 34 / d; p.z *= 34 / d }
    }
  }
  function blocked(x, y, z, fromInside) {
    for (const s of solids) if (!s.c && s.h > 0.7 && s.h < 5 && y < H.floor + s.h + 0.12 && x > s.x0 - 0.12 && x < s.x1 + 0.12 && z > s.z0 - 0.12 && z < s.z1 + 0.12) return true
    if (x > H.x0 - 0.6 && x < H.x0 + 0.6 && Math.abs(z) < 0.52 && y > H.floor + 0.2 && y < H.floor + 2.15) return false // 门洞可以穿过去
    if (fromInside) return (x < H.x0 + 0.42 && x > H.x0 - 0.6) || x > H.x1 - 0.42 || (x > H.x0 && (Math.abs(z) > H.z1 - 0.74 || y > roofY(z) - 0.3)) || (x > 27.0 && Math.abs(z) < 1.4) || Math.hypot(x - 26.9, z + 2.75) < 1.05 * clamp((3.6 - y) / 3, 0, 1)
    if (x > H.x0 - 0.32 && x < H.x1 + 1.5 && Math.abs(z) < H.z1 + 0.35 && y < roofY(z)) return true
    if (x > H.porch - 1.1 && x < H.x1 + 0.9 && Math.abs(z) < 5.2 && Math.abs(y - roofY(z) - 0.15) < 0.5) return true
    if (y < Math.max(0, groundHeight(x, z)) + 0.22) return true
    for (const s of solids) if (s.c && s.h < 2 && y < floorAt(s.x, s.z) + s.h + 0.35 && Math.hypot(x - s.x, z - s.z) < s.r + 0.3) return true
    const r = Math.hypot(x, z); return y < 15 && r < 5.3 * Math.pow(1 - y / 15, 0.86) + 0.35
  }

  const fwd = new THREE.Vector3(), side = new THREE.Vector3(), dirV = new THREE.Vector3(), look = new THREE.Vector3()
  const api = {
    pos, cam, keys, stick, onKey, collide,
    get yaw() { return yaw }, set yaw(v) { yaw = v },
    get speed() { return moved }, get input() { return input }, get vy() { return air > 0 ? vel.y : 0 }, get airborne() { return air > 0.02 }, get tuck() { return tuck },
    set extras(v) { extras = v },
    get sitting() { return sitting }, get sens() { return sens },
    set sens(v) { sens = v; try { localStorage.setItem('lodge.sens', v) } catch {} },
    set enabled(v) { enabled = v; if (!v) keys.clear() }, get enabled() { return enabled },
    sit(s) { sitting = s; if (s) { pos.set(s.x, s.y, s.z); yaw = s.yaw; if (s.cam !== undefined) cam.yaw = s.cam /* 背后是墙的座位，镜头转到正面 */; vel.set(0, 0, 0) } },
    teleport(x, z, y2 = yaw, camYaw = y2) { sitting = null; yawV = 0; ground = floorAt(x, z); pos.set(x, ground, z); vel.set(0, 0, 0); yaw = y2; cam.yaw = camYaw; cam.target.set(x, ground + 1.45, z) },
    jump() { if (enabled && !sitting && air <= 0.001) { vel.y = 4.7; air = 0.01; return true } },
    update(dt) {
      // 鼠标事件和画面刷新不同步，摊到相邻几帧里转，镜头才不会一顿一顿
      { const k = 1 - Math.exp(-42 * dt), x = drag.x * k, y = drag.y * k; cam.yaw += x; cam.pitch = clamp(cam.pitch + y, -0.62, 1.15); drag.x -= x; drag.y -= y }
      let ix = 0, iz = 0
      if (enabled) {
        if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1
        if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1
        ix += stick.x; iz += stick.y
      }
      let mag = Math.hypot(ix, iz); if (mag > 1) { ix /= mag; iz /= mag; mag = 1 }
      input = mag; if (mag > 0.15 && sitting) { const s = sitting; sitting = null; pos.x = s.outX; pos.z = s.outZ }
      const indoor = insideHouse(pos.x, pos.z)
      const run = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(stick.x, stick.y) > 0.93
      const top = (run ? 4.8 : 2.1) * (indoor ? 0.86 : 1) * mag
      fwd.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw)); side.set(-fwd.z, 0, fwd.x)
      dirV.set(fwd.x * iz + side.x * ix, 0, fwd.z * iz + side.z * ix)
      const onIce = pos.y < 0.03 && !indoor, grip = sitting ? 20 : mag > 0.05 ? (onIce ? 5 : 8.5) : (onIce ? 4 : 10)
      const L = dirV.length() || 1
      vel.x = damp(vel.x, dirV.x / L * top, grip, dt); vel.z = damp(vel.z, dirV.z / L * top, grip, dt)
      const ox = pos.x, oz = pos.z
      if (!sitting) {
        pos.x += vel.x * dt; pos.z += vel.z * dt; collide(pos)
        const f = floorAt(pos.x, pos.z)
        if (air > 0) { vel.y -= 13 * dt; pos.y += vel.y * dt; air += dt; if (pos.y <= f) { pos.y = f; air = 0; vel.y = 0; onKey.land?.() } } else pos.y = damp(pos.y, f, 16, dt)
        ground = f
        if (mag > 0.05) { const want = Math.atan2(dirV.x, dirV.z); let d = Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)); yawV += (d * 95 - yawV * 17) * dt } else yawV *= Math.exp(-14 * dt)
        yaw += yawV * dt; tuck = crowded(pos.x + Math.sin(yaw) * 0.5 - Math.cos(yaw) * -0.12, pos.z + Math.cos(yaw) * 0.5 - Math.sin(yaw) * 0.12) ? 1 : 0
      }
      moved = dt > 0 ? damp(moved, sitting ? 0 : Math.hypot(pos.x - ox, pos.z - oz) / dt, 14, dt) : moved

      // 走动且没在拨镜头时，镜头慢慢绕到身后
      if (mag > 0.1 && ptrs.size === 0 && performance.now() - lastLook > 900) { const d = Math.atan2(Math.sin(yaw - cam.yaw), Math.cos(yaw - cam.yaw)); if (Math.abs(d) < 2.5) cam.yaw += d * (1 - Math.exp(-1.15 * dt)) * Math.min(1, moved / 2) }
      look.set(pos.x, pos.y + (sitting ? 1.15 : 1.42), pos.z)
      cam.target.x = damp(cam.target.x, look.x, 13, dt); cam.target.z = damp(cam.target.z, look.z, 13, dt); cam.target.y = damp(cam.target.y, look.y, 7, dt)
      const want = indoor ? Math.min(cam.want, 3.5) : cam.want
      const cp = Math.cos(cam.pitch), dx = -Math.sin(cam.yaw) * cp, dy = Math.sin(cam.pitch), dz = -Math.cos(cam.yaw) * cp
      let free = want
      for (let d = 0.3; d <= want; d += 0.12) if (blocked(cam.target.x + dx * d, cam.target.y + dy * d, cam.target.z + dz * d, indoor)) { free = Math.max(0.55, d - 0.2); break }
      cam.cur = free < cam.cur ? damp(cam.cur, free, 24, dt) : damp(cam.cur, free, 3.2, dt)
      camera.position.set(cam.target.x + dx * cam.cur, cam.target.y + dy * cam.cur, cam.target.z + dz * cam.cur)
      camera.lookAt(cam.target.x - dx * 2, cam.target.y - dy * 2 + 0.12, cam.target.z - dz * 2)
      camera.translateX(Math.min(0.4, cam.cur * 0.12)) // 越肩构图，角色不挡正中
      return indoor
    }
  }
  return api
}
