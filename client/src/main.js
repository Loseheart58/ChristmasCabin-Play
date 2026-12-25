// 组装世界、玩法与主循环
import * as THREE from '../vendor/three.bundle.js'
import { loadScans, U, LEVELS, STEPS, PRESETS, PACES, TEX, gpuInfo, isTouch, damp, clamp, smooth, glowSprite } from './core.js'
import { loadLight, bakeAll, LIT } from './light.js'
import { exportLight } from './lightexport.js'
import { createEngine, createEnvironments } from './engine.js'
import { createSky, createGround, createMountains, createLake, createForest, snowMaterial, groundHeight, MOON_DIR, LAMPS, HOUSE as H } from './land.js'
import { createTree, HUES, flareTex } from './tree.js'
import { createCabin, loadMaterials, loadModels } from './cabin.js'
import { FIRE_PIT } from './decor.js'
import { createFolk } from './folk.js'
import { createAvatar, loadPeople, CLIPS } from './avatar.js'
import { createItems, ITEM_NAME } from './items.js'
import { createFx } from './fx.js'
import { createPlayer, floorAt, insideHouse } from './player.js'
import { createAudio } from './audio.js'
import { createCabinNet } from './net.js'
import { createSocial, ACTS } from './social.js'
import { createUI, errText, feedback } from './ui.js'

// 七颗星屑的位置
const SHARDS = [[-11.8, -4.2], [3.4, -13], [-18.5, 9.5], [31.2, 3.4], [18.4, -7.0], [-3.5, 15.5], [27.9, 3.55]]
const NOBAKE = location.search === '?nobake'
const $ = id => document.getElementById(id)
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} } }
const frame = () => new Promise(r => { const t = setTimeout(r, 60); requestAnimationFrame(() => { clearTimeout(t); r() }) }) // 后台标签页里 rAF 不触发，用定时器兜底
const progress = (p, m) => { $('bar').style.width = p * 100 + '%'; if (m) $('loadmsg').textContent = m }

// 屏幕刷新率：趁还没开始画面循环，空跑几十帧量一下
async function measureScreen() {
  if (document.hidden) return 60
  const d = []; let last = 0, stop = false; setTimeout(() => { stop = true }, 900)
  await new Promise(r => { const f = t => { if (last) d.push(t - last); last = t; if (d.length < 34 && !stop) requestAnimationFrame(f); else r() }; requestAnimationFrame(f); setTimeout(r, 1000) })
  if (d.length < 8) return 60
  const m = d.sort((a, b) => a - b)[Math.floor(d.length * 0.4)], hz = 1000 / m
  return [60, 75, 90, 100, 120, 144, 165, 180, 240].find(h => Math.abs(h - hz) < h * 0.04) || Math.round(clamp(hz, 30, 360))
}

async function boot() {
  let engine
  try { engine = createEngine($('view')) } catch (e) { console.error(e); $('loadmsg').textContent = '这台设备没有开启 WebGL，换 Chrome、Edge 或 Safari 的新版本试试'; $('bar').parentElement.hidden = true; return }
  const { scene, camera, renderer } = engine
  progress(0.08, '正在落雪'); await frame()
  await loadScans(isTouch ? 1 : 2)
  const env = createEnvironments(renderer); scene.environment = env.night; scene.environmentIntensity = 0.8
  const sky = createSky(renderer), snow = snowMaterial(), lake = createLake()
  scene.add(sky.group, createMountains(), createGround(snow), lake)
  progress(0.2, '正在栽松林'); await frame()
  const forest = createForest(330, (x, z) => (x > 9 && x < 32 && Math.abs(z) < 8) || (x < -7 && x > -26 && z > 6 && z < 26) || SHARDS.some(s => Math.hypot(s[0] - x, s[1] - z) < 2.6))
  scene.add(forest.group)
  progress(0.32, '正在点亮树灯'); await frame()
  const tree = createTree({ env: env.bokeh, density: 1, dust: 2400 }); tree.setForm(0); scene.add(tree.group)
  const small = createTree({ H: 2.9, R: 1.05, density: 0.34, seed: 8, env: env.bokeh, baubles: 62, dust: 180 })
  progress(0.5, '正在生火煮可可'); await frame()
  let got = 0; const [models] = await Promise.all([loadModels(() => progress(0.5 + ++got * 0.1)), loadPeople(isTouch ? 2 : 4, isTouch, store.get('lodge.who')), NOBAKE ? 0 : loadLight().catch(e => console.warn('没有光场，改用均匀的环境光', e))])
  const M = loadMaterials(env), cabin = createCabin({ M, snow, env, models, tree: small }); scene.add(cabin.root)
  progress(0.88, '正在系好围巾'); await frame()

  const moon = new THREE.DirectionalLight(0x86aefc, 1.15); moon.castShadow = true; moon.shadow.mapSize.setScalar(isTouch ? 2048 : 4096); moon.shadow.autoUpdate = false; cabin.lamp.shadow.autoUpdate = false; moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.06
  Object.assign(moon.shadow.camera, { left: -34, right: 34, top: 34, bottom: -34, near: 1, far: 190 }); scene.add(moon, moon.target)
  moon.target.position.set(4, 0, 0); moon.position.copy(moon.target.position).addScaledVector(MOON_DIR, 95)
  const treeLight = new THREE.PointLight(0xffc070, 0, 60, 1.7); treeLight.position.set(0, 5, 0); scene.add(treeLight)

  const fx = createFx(scene, cabin), audio = createAudio()
  const social = createSocial({ scene, env, fx, audio, snow, camera })
  const items = createItems({ fx, audio, onFly: (d, landed) => { footprints = items.footprints(); if (d.y < 0.05) lake.addRipple(d.x, d.z); if (landed) moonDirty = true }, player: () => player.pos, scene, M, env, snow, models, treeSpot: { x: 26.9, y: H.floor, z: -2.75 } })
  const player = createPlayer({ dom: $('view'), camera, solids: cabin.solids, trees: forest.solids })
  const wishList = { key: '' }, frames = []; let footprints = [], moonDirty = true
  // 留声机上方的三张照片
  for (let i = 0; i < 3; i++) { const g = new THREE.Group(); g.position.set(H.x1 - 0.4, 2.45 + (i === 1 ? 0.12 : 0), 2.15 + i * 0.66); g.rotation.y = -Math.PI / 2; const b = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.03), M.brass), p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.375), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, envMap: env.room, envMapIntensity: 0.4 })); p.position.z = 0.017; g.add(b, p); g.visible = false; cabin.root.add(g); frames.push({ g, p, src: '' }) }

  const G = { player, audio, fx, spell: 'starburst', noServer: false }
  const myId = () => net.getState().me.id
  const person = id => { if (id === myId()) return { id, me: true, name: net.getState().me.name, av: me, p: player.pos }; const r = net.remotes().find(q => q.id === id); return r && { id, name: r.name, av: r.avatar, p: r.cur } }
  // 自己参与的双人动作：先走到合适的距离并面向对方，动作结束再交还控制
  function join(act, role) {
    act.role = role; if (player.sitting) { const s = player.sitting; player.sit(null); player.pos.x = s.outX; player.pos.z = s.outZ }
    if (act.kind === 'hold') return
    act.from = player.pos.clone(); act.t = act.b ? -0.55 : 0; player.enabled = false; act.end = () => { player.enabled = state === 'play' }
    if (act.b) { const o = (role === 'a' ? act.b : act.a).p, dx = o.x - player.pos.x, dz = o.z - player.pos.z, d = Math.hypot(dx, dz) || 1, g = social.GAP[act.kind] / 2; act.yaw = Math.atan2(dx, dz); act.to = { x: (o.x + player.pos.x) / 2 - dx / d * g, z: (o.z + player.pos.z) / 2 - dz / d * g }; player.cam.want = Math.max(player.cam.want, 3.4) } else act.yaw = player.cam.yaw
  }
  // 双人动作和放灯时，镜头绕到侧前方，看得见两个人的脸和手
  const showOff = (act, dt) => { const c = player.cam, side = act.b ? 1.25 : 2.35, d = s => Math.atan2(Math.sin(act.yaw + s * side - c.yaw), Math.cos(act.yaw + s * side - c.yaw)); act.s ??= Math.abs(d(1)) < Math.abs(d(-1)) ? 1 : -1; if (act.t < 3) c.yaw += d(act.s) * (1 - Math.exp(-3.2 * dt)); if (act.kind === 'lantern') c.pitch += ((act.t > 2.9 ? -0.3 : 0.02) - c.pitch) * (1 - Math.exp(-1.6 * dt)) }
  const turnTo = (want, k) => { player.yaw += Math.atan2(Math.sin(want - player.yaw), Math.cos(want - player.yaw)) * k }
  function steer(act, dt) {
    const p = player.pos
    if (act.kind !== 'hold') { if (act.to) { const k = smooth(-0.55, 0.25, act.t); p.x = act.from.x + (act.to.x - act.from.x) * k; p.z = act.from.z + (act.to.z - act.from.z) * k } turnTo(act.yaw, 1 - Math.exp(-9 * dt)); showOff(act, dt); return }
    const A = act.role === 'a', o = (A ? act.b : act.a), q = o.p, d = Math.hypot(q.x - p.x, q.z - p.z); act.moving = player.speed
    if (!net.remotes().some(r => r.id === o.id) || d > 5) { net.endSocial(); return social.stop(act) }
    if (player.input > 0.1) { if (d > 1.3) { p.x = q.x + (p.x - q.x) / d * 1.3; p.z = q.z + (p.z - q.z) / d * 1.3 } return }
    // 没有自己走时，由对方牵着走
    const s = A ? 1 : -1, tx = q.x + Math.cos(q.yaw) * 0.74 * s, tz = q.z - Math.sin(q.yaw) * 0.74 * s, far = Math.hypot(tx - p.x, tz - p.z); act.follow = far > 0.42 || act.follow && far > 0.06
    if (act.follow) { const k = Math.min(1 - Math.exp(-5 * dt), 5.2 * dt / Math.max(far, 0.01)); p.x += (tx - p.x) * k; p.z += (tz - p.z) * k; turnTo(q.yaw, 1 - Math.exp(-7 * dt)) }
  }
  let me, form = 0, formGoal = 0, state = 'title', fire = { lit: false, k: 1 }, deco = null, asked = null, pending = null, lastThrow = -9, front = false, emoteName = '', emoteT = 0, sceneT = 0, auroraBoost = 0

  const world = {
    showToast: t => ui.toast(t),
    applyTreeVisuals(hue, mode) { for (const t of [tree, small]) t.setLights(hue, mode); cabin.setLights(hue, mode); items.setLights(hue, mode); U.treeColor.target = new THREE.Color(HUES[hue]?.a || HUES[0].a) },
    applyFireVisuals(lit, k) { fire = { lit, k }; cabin.setFire(lit, k) },
    applyDecor(placed, wishes, gifts, album) {
      social.setPhotos(album)
      items.sync(placed); items.syncGifts(gifts); items.placed.forEach(e => bakeAll(e.g)); items.gifts.forEach(e => bakeAll(e.g)); footprints = items.footprints(); moonDirty = true
      const key = wishes.map(w => w.id + w.text).join('|'); if (key !== wishList.key) { wishList.key = key; tree.setWishes(wishes.slice(-24), true); small.setWishes(wishes.slice(-10), false) }
      frames.forEach((f, i) => { const s = album[i]?.imageData || ''; if (s === f.src) return; f.src = s; f.g.visible = !!s; if (s) new THREE.TextureLoader().load(s, t => { t.colorSpace = THREE.SRGBColorSpace; f.p.material.map?.dispose(); f.p.material.map = t; f.p.material.needsUpdate = true }) })
    },
    makeAvatar(outfit, name) { const a = createAvatar({ env: env.night, envIn: env.room, lantern: models.lantern, outfit, name }); bakeAll(a.root); bakeAll(a.tail); scene.add(a.root, a.tail); return a },
    castSpell(spell, at) { if (spell === 'reindeer') return items.flyDeer(at); fx.cast(spell, at, Math.atan2(camera.position.x - at[0], camera.position.z - at[2]), insideHouse(at[0], at[2])); if (spell === 'aurora') auroraBoost = 1 },
    photoHeart: id => { social.heart(id); audio.playCue('star') },
    snowball: (from, vel, by) => { social.throwBall(from, vel, by); const r = net.remotes().find(q => q.id === by); r?.avatar.triggerEmote('throw', 0.55) },
    lantern(m) { const p = person(m.by); if (p) social.start('lantern', p, null, { text: m.text, sign: m.name }); ui.toast(`${m.name} 放飞了一盏孔明灯`) },
    social(m) {
      if (m.type === 'social_ask') { asked = { from: m.from, kind: m.kind, name: m.name, until: U.time.value + 18 }; ui.toast(`${m.name} 想和你${ACTS[m.kind]}`); audio.playCue('notify'); return }
      if (m.type === 'social_declined') return ui.toast(`${m.name} 这会儿没接上，等会儿再试`)
      const a = person(m.a), b = person(m.b)
      if (m.type === 'social_end') { const act = social.acts.find(x => x.kind === 'hold' && [x.a.id, x.b?.id].includes(m.a)); if (act) social.stop(act); return }
      if (!a || !b) return
      const act = social.start(m.kind, a, b, { text: m.text, sign: `${a.name}、${b.name}` }); if (a.me || b.me) { asked = null; join(act, a.me ? 'a' : 'b') }
    },
    getPose: () => ({ x: player.pos.x, y: player.pos.y, z: player.pos.z, yaw: player.yaw, pitch: 0, state: player.sitting ? 'sit' : player.speed > 3.4 ? 'run' : player.speed > 0.15 ? 'walk' : 'idle', emote: emoteName })
  }
  U.treeColor.target = U.treeColor.value.clone()

  let ui = { toast() {}, refresh() {}, chat() {} }
  const net = createCabinNet({ audio, world, onStateChange: (topic, m) => { if (topic === 'chat') ui.chat(m); else { ui.refresh(); G.applyMe?.() } } })
  G.net = net

  me = createAvatar({ env: env.night, envIn: env.room, lantern: models.lantern, outfit: net.getState().me.outfit, local: true }); scene.add(me.root, me.tail)
  let outfitKey = ''
  // 篝火边的旅人等主画面出来之后再下载，不拖慢开场
  let folk = null
  const invite = () => loadPeople.more(['beard', 'tied']).then(() => { folk = createFolk({ make(o, n) { const a = createAvatar({ env: env.night, envIn: env.room, lantern: models.lantern, outfit: o, name: n }); bakeAll(a.root); bakeAll(a.tail); scene.add(a.root, a.tail); return a }, say: ui.toast }) }).catch(e => console.warn('旅人没有赶到', e))
  setTimeout(invite, 2500)
  G.applyMe = () => { const o = net.getState().me?.outfit; const k = JSON.stringify(o); if (o && k !== outfitKey) { outfitKey = k; store.set('lodge.who', o.hairStyle); me.applyOutfit(o) } }

  // 今晚的心愿单
  const QUESTS = [['light', '给湖心的圣诞树换一种灯光'], ['wish', '挂上一颗写着心愿的彩球'], ['fire', '推门进屋，点燃壁炉'], ['gift', '拆开树下的第一份礼物'], ['letter', '去红邮筒寄一封信'], ['decor', '亲手摆三件装饰'], ['stars', '找到散落的七颗星屑']]
  const done = new Set(store.get('lodge.quests', []).filter(k => QUESTS.some(q => q[0] === k)))
  let placedN = store.get('lodge.placedN', 0)
  G.quest = k => {
    if (done.has(k)) return
    done.add(k); store.set('lodge.quests', [...done]); ui.quests(QUESTS, done); ui.showQuests(false)
    if (done.size === QUESTS.length) setTimeout(finale, 2200); else setTimeout(() => ui.toast(`完成：${QUESTS.find(q => q[0] === k)[1]}`), 900)
  }
  function finale() {
    audio.playCue('light'); auroraBoost = 1.6
    const p = player.pos, f = Math.atan2(camera.position.x - p.x, camera.position.z - p.z)
    ;['starburst', 'hearth', 'snow'].forEach((s, i) => setTimeout(() => { fx.cast(s, [p.x * 0.7, p.y + 2 + i, p.z * 0.7], f); audio.playCue('magic') }, i * 1500))
    setTimeout(() => ui.card(ui.h('article', { class: 'paper' }, ui.h('h2', {}, '圣诞快乐'), ui.h('p', {}, `${net.getState().me.name}，灯亮了，火暖了，信也寄出去了。\n\n这间小屋会一直记得你今晚摆下的每一件东西。明年下雪的时候，记得再推开这扇门。`), ui.h('p', { class: 'by' }, '雪松小屋'), ui.h('button', { class: 'gold', type: 'button', onclick: ui.closeCard }, '再待一会儿'), ui.h('p', { class: 'after' }, feedback()))), 5200)
  }

  // 七颗星屑
  const found = new Set(store.get('lodge.stars', []))
  const shards = SHARDS.map(([x, z], i) => { const g = new THREE.Group(), y = floorAt(x, z) + 0.95; g.position.set(x, y, z); const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: flareTex, color: new THREE.Color(1.5, 1.9, 2.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); m.scale.setScalar(0.62); g.add(m, glowSprite('#9fc8e8', 1.1, 0.35)); g.visible = !found.has(i); scene.add(g); return { g, m, y, i } })

  G.onWish = () => fx.burst([0, 6, 0], { radius: 5.5, life: 3, size: 1.4, c1: '#ffd27a', c2: '#ffffff' })
  G.onLetter = () => { const p = cabin.mail.position; fx.burst([p.x, p.y + 1.6, p.z], { kind: 'flake', radius: 1.6, life: 2.4, size: 0.7, c1: '#ffcf8a', c2: '#ffffff', face: Math.atan2(camera.position.x - p.x, camera.position.z - p.z) }); audio.playCue('paper'); audio.playCue('star') }
  G.openGift = async id => {
    const g = net.getState().gifts.find(q => q.id === id); if (!g) return
    if (g.locked) return ui.toast('这份礼物是留给别人的，盒子轻轻晃了晃')
    if (g.claimed) return ui.gift(g)
    const e = items.gifts.get(id), p = e?.g.position
    try { const r = await net.claimGift(id); audio.playCue('gift'); if (p) fx.burst([p.x, p.y + 0.4, p.z], { radius: 1.1, life: 1.8, size: 0.55 }); G.quest('gift'); setTimeout(() => ui.gift(r), 850) } catch (err) { ui.toast(errText(err)) }
  }
  let lastCast = -9
  G.castMine = () => {
    if (state !== 'play' || U.time.value - lastCast < 1.1) return
    lastCast = U.time.value; const p = me.lampPos, at = [p.x, p.y + 0.3, p.z].map(v => +v.toFixed(2))
    G.emote('magic_cast'); audio.playCue('magic'); world.castSpell(G.spell, at); net.sendMagic(G.spell, at)
    if (G.spell === 'hearth' && insideHouse(player.pos.x, player.pos.z) && !fire.lit) lightFire(true)
  }
  G.throwBall = () => {
    if (state !== 'play' || deco || U.time.value - lastThrow < 0.5) return
    const a = social.find(myId()); if (a && a.kind !== 'hold' || player.sitting) return
    if (insideHouse(player.pos.x, player.pos.z)) return ui.toast('屋里没有雪，到外面捧一把吧')
    lastThrow = U.time.value; pending = 0.2; player.yaw = player.cam.yaw; G.emote('throw', 0.55); audio.playCue('throw')
  }
  function letFly() {
    const y = player.cam.yaw, up = -player.cam.pitch, v = 13.5 * Math.cos(up * 0.8), p = player.pos, sx = -Math.cos(y) * 0.2, sz = Math.sin(y) * 0.2
    const from = [p.x + sx + Math.sin(y) * 0.45, p.y + 1.6, p.z + sz + Math.cos(y) * 0.45].map(n => +n.toFixed(3)), vel = [Math.sin(y) * v, 2.4 + 13.5 * Math.sin(up * 0.8), Math.cos(y) * v].map(n => +n.toFixed(3))
    social.throwBall(from, vel, myId()); net.sendSnowball(from, vel)
  }
  function ballHit(who, b) {
    if (who || Math.hypot(b.m.position.x - player.pos.x, b.m.position.z - player.pos.z) < 14) audio.playCue('splat')
    if (!who) { if (b.by === myId()) audio.playCue('star'); return }
    if (who.id === myId()) { G.emote('hit', 0.6); ui.toast(`${person(b.by)?.name || '有人'} 的雪球打中你了，按 ${isTouch ? '雪球按钮' : 'F'} 反击`) } else { who.av.triggerEmote('hit', 0.6); if (b.by === myId()) ui.toast(`打中 ${who.name} 了`) }
  }
  G.lantern = text => {
    if (state !== 'play') return
    if (insideHouse(player.pos.x, player.pos.z)) return ui.toast('到屋外去放，它才飞得起来')
    if (social.find(myId())) return
    ui.close(); const m = person(myId()), p = player.pos; join(social.start('lantern', m, null, { text, sign: m.name }), 'a'); net.sendLantern(text, [p.x, p.y + 1, p.z].map(n => +n.toFixed(2)))
  }
  G.near = () => { const p = player.pos; return net.remotes().map(r => ({ id: r.id, name: r.name, d: Math.hypot(r.cur.x - p.x, r.cur.z - p.z) })).sort((a, b) => a.d - b.d)[0] }
  G.ask = (kind, text) => { const n = G.near(); if (!n || n.d > 4.5) return ui.toast('走到朋友身边再试'); if (kind === 'lantern' && insideHouse(player.pos.x, player.pos.z)) return ui.toast('到屋外去放，它才飞得起来'); net.askSocial(kind, n.id, text); ui.close(); ui.toast(`等 ${n.name} 回应`) }
  G.endHold = () => { const a = social.find(myId()); if (a?.kind === 'hold') { net.endSocial(); social.stop(a) } }
  G.flyDeer = d => { const at = [d.x, d.y, d.z]; if (!items.flyDeer(at)) return; net.sendMagic('reindeer', at); G.emote('wave'); watch = { yaw: player.cam.yaw, pitch: player.cam.pitch, t: 0 } }
  G.emote = (n, d = n.startsWith('dance') ? 90 : CLIPS.has(n) ? 9 : 1.9) => { emoteName = n; emoteT = d; me.triggerEmote(n, d) }
  G.jump = () => { player.jump() }
  const lightFire = on => { net.updateFire({ lit: on }).catch(e => ui.toast(errText(e))); if (on) { fx.burst([cabin.fire.x - 0.5, cabin.fire.y, 0], { radius: 0.9, life: 1.5, size: 0.5, c1: '#ff7a30', c2: '#ffd28a' }); audio.playCue('star'); G.quest('fire') } }

  // 布置模式：预览跟着视线前方走，桌面和壁炉台会自动吸附
  G.decorate = on => { if (on) { ui.close(); deco = { t: null, r: 0, id: null, ok: false }; ui.deco(true); G.chooseItem('candles') } else { deco = null; items.setGhost(null); ui.deco(false); ui.mark(null) } }
  G.chooseItem = t => { if (!deco) return; deco.t = t; deco.id = null; items.setGhost(t); ui.mark(t); audio.playCue('ui') }
  G.rotateItem = d => { if (deco) deco.r += d * Math.PI / 8 }
  function ghostSpot() {
    const a = player.cam.yaw, R = 1.25 + items.SIZE[deco.t] * 0.9; let x = player.pos.x + Math.sin(a) * R, z = player.pos.z + Math.cos(a) * R, y = floorAt(x, z), ok = true
    const surf = cabin.surfaces.find(s => s.r ? Math.hypot(x - s.x, z - s.z) < s.r + 0.35 : x > s.x0 - 0.75 && x < s.x1 + 0.4 && z > s.z0 && z < s.z1)
    if (surf && items.SIZE[deco.t] < 0.3) { y = surf.y; if (surf.r) { const d = Math.hypot(x - surf.x, z - surf.z), m = surf.r - items.SIZE[deco.t] * 0.6; if (d > m) { x = surf.x + (x - surf.x) / d * m; z = surf.z + (z - surf.z) / d * m } } else x = clamp(x, surf.x0 + 0.1, surf.x1 - 0.12) } else {
      const s = items.SIZE[deco.t] * 0.6
      for (const b of cabin.solids) if (b.c ? Math.hypot(x - b.x, z - b.z) < b.r + s : x > b.x0 - s && x < b.x1 + s && z > b.z0 - s && z < b.z1 + s) ok = false
      if (Math.hypot(x, z) < 5 + s) ok = false
    }
    for (const e of items.placed.values()) if (e.d.id !== deco.id && Math.abs(e.d.y - y) < 0.2 && Math.hypot(e.d.x - x, e.d.z - z) < (items.SIZE[deco.t] + items.SIZE[e.d.t]) * 0.55) ok = false
    return { x, y, z, ok }
  }
  const nearItem = () => { let b = null, bd = 1.7; for (const e of items.placed.values()) { const d = Math.hypot(e.d.x - player.pos.x, e.d.z - player.pos.z); if (d < bd) { bd = d; b = e.d } } return b }
  G.placeNow = async () => {
    if (!deco?.spot?.ok) return ui.toast('这里放不下，换个位置')
    const s = deco.spot, item = { id: deco.id || undefined, t: deco.t, x: +s.x.toFixed(3), y: +s.y.toFixed(3), z: +s.z.toFixed(3), r: +(player.cam.yaw + Math.PI + deco.r).toFixed(3) }
    try { await net.placeItem(item) } catch (e) { return ui.toast(errText(e)) }
    audio.playCue('place'); fx.burst([s.x, s.y + 0.3, s.z], { radius: 0.9, life: 1.2, size: 0.45 }); deco && (deco.id = null)
    store.set('lodge.placedN', ++placedN); if (placedN >= 3) G.quest('decor')
  }
  G.takeNear = async () => { const n = nearItem(); if (n) try { await net.removeItem(n.id); audio.playCue('ui') } catch (e) { ui.toast(errText(e)) } }

  // 照片统一缩到长边 720 再重新编码，原图里的拍摄地点等信息不会带进来。单机存在浏览器里，压得更小一些
  function encode(src, w, hh) {
    const s = Math.min(1, 720 / Math.max(w, hh)), c = document.createElement('canvas'); c.width = Math.round(w * s); c.height = Math.round(hh * s); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height)
    const max = net.getSession() ? 240000 : 130000; let q = 0.86, data = c.toDataURL('image/jpeg', q); while (data.length > max && q > 0.25) data = c.toDataURL('image/jpeg', q -= 0.08); return data
  }
  function hangCard(data, full) {
    audio.playCue('ui'); const cap = ui.h('input', { type: 'text', maxLength: 30, placeholder: '写一行字', 'aria-label': '照片说明' }), hang = ui.h('button', { class: 'gold', type: 'button', onclick: async () => { hang.disabled = true; try { await net.addAlbumPhoto({ title: cap.value.trim() || '小屋冬夜', caption: '', imageData: data }); ui.toast('照片挂上圣诞树了，它会绕着树慢慢转'); G.onWish(); ui.closeCard() } catch (e) { ui.toast(errText(e)); hang.disabled = false } } }, '挂到圣诞树上')
    ui.card(ui.h('article', { class: 'paper photo' }, ui.h('img', { src: full || data, alt: '准备挂上树的照片' }), cap, ui.h('div', { class: 'row' }, ui.h('button', { class: 'plain', type: 'button', onclick: ui.closeCard }, '不要了'), full ? ui.h('button', { class: 'plain', type: 'button', onclick: () => { const a = ui.h('a', { href: full, download: '雪松小屋.jpg' }); a.click(); ui.toast('如果没有开始下载，长按或右键照片保存') } }, '保存原图') : null, hang)))
  }
  G.photo = () => {
    ui.close(); engine.render(); const cv = $('view'), hh = Math.min(cv.height, cv.width * 0.75), w = Math.min(cv.width, hh * 4 / 3), c = document.createElement('canvas'); c.width = w; c.height = hh
    c.getContext('2d').drawImage(cv, (cv.width - w) / 2, (cv.height - hh) / 2, w, hh, 0, 0, w, hh); hangCard(encode(c, w, hh), cv.toDataURL('image/jpeg', 0.92))
  }
  G.upload = async file => {
    if (!file) return
    try { const im = new Image(); im.src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(file) }); await im.decode(); const data = encode(im, im.naturalWidth, im.naturalHeight); ui.close(); hangCard(data) } catch { ui.toast('这张图片打不开，换成 JPG 或 PNG 再试') }
  }
  G.onPanel = n => { front = n === 'wear' }
  G.saveSpot = () => store.set('lodge.spot', { x: player.pos.x, z: player.pos.z, yaw: player.yaw })
  ui = createUI(G); ui.quests(QUESTS, done); ui.refresh()

  // 可互动的东西
  const seats = [{ x: 25.35, y: 0.43, z: 1.92, yaw: Math.PI, outX: 25.0, outZ: 1.02 }, { x: 24.65, y: 0.43, z: 1.92, yaw: Math.PI, outX: 24.65, outZ: 1.02 }, { x: 23.27, y: 0.45, z: -1.72, yaw: 0.55, outX: 23.95, outZ: -0.75 }, { x: 20.35, y: 0.46, z: -2.72, yaw: 0.95, cam: -2.75, outX: 20.95, outZ: -2.2 }, ...[2.5, 3.75, 1.2].map(a => { const [x, z] = FIRE_PIT, c = Math.cos(a), s = Math.sin(a); return { x: x + c * 1.45, y: groundHeight(x + c * 1.45, z + s * 1.45) - 0.04, z: z + s * 1.45, yaw: Math.atan2(-c, -s), outX: x + c * 1.95, outZ: z + s * 1.95 } })]
  const SPOTS = [
    { p: () => [Math.sin(Math.atan2(player.pos.x, player.pos.z)) * 5, Math.cos(Math.atan2(player.pos.x, player.pos.z)) * 5], r: 2.6, t: () => '装扮圣诞树', a: () => ui.open('tree') },
    { p: () => [27.0, 0], r: 1.75, t: () => fire.lit ? '熄灭炉火' : '点燃壁炉', a: () => lightFire(!fire.lit), w: -0.25 },
    { p: () => [27.35, 2.75], r: 1.5, t: () => '挑一张唱片', a: () => ui.open('music') },
    { p: () => [23.35, -3.5], r: 1.35, t: () => '照镜子换装', a: () => ui.open('wear') },
    { p: () => [cabin.mail.position.x, cabin.mail.position.z], r: 1.9, t: () => '打开红邮筒', a: () => ui.open('letters') },
    ...seats.map(s => ({ p: () => [s.x, s.z], r: 1.35, t: () => '坐下烤火', a: () => player.sit(s), w: 0.1 }))
  ]
  function findPrompt() {
    if (state !== 'play' || ui.cardOpen || deco) return ui.prompt(null)
    if (ui.current) return ui.prompt(null)
    if (asked) { if (U.time.value > asked.until || !person(asked.from)) asked = null; else return ui.prompt(`${asked.name}想和你${ACTS[asked.kind]}，伸出手`, () => { net.replySocial(asked.from, true); asked = null }) }
    const act = social.find(myId()); if (act && act.kind !== 'hold') return ui.prompt(null)
    if (player.sitting) return ui.prompt('起身', () => { const s = player.sitting; player.sit(null); player.pos.x = s.outX; player.pos.z = s.outZ })
    let best = null, bd = 1e9; const { x, z } = player.pos, fx2 = Math.sin(player.yaw), fz = Math.cos(player.yaw)
    const consider = (px, pz, r, t, a, w = 0) => { const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz); if (d > r) return; const s = d / r - 0.35 * (dx * fx2 + dz * fz) / (d || 1) + w; if (s < bd) { bd = s; best = { t, a } } }
    const indoor = insideHouse(x, z)
    if (!indoor) for (const e of items.placed.values()) if (e.d.t === 'deer' && !e.fly) consider(e.d.x, e.d.z, 3.2, '请麋鹿飞上夜空', () => G.flyDeer(e.d), -0.15)
    for (const s of SPOTS) { const [px, pz] = s.p(); if (insideHouse(px, pz) === indoor) consider(px, pz, s.r, s.t(), s.a, s.w) }
    if (indoor) { consider(26.5, -2.2, 1.7, '看看树下的礼物', () => ui.open('gifts'), 0.35); for (const [id, e] of items.gifts) if (!e.d.claimed && !e.d.locked) consider(e.g.position.x, e.g.position.z, 1.6, `拆开「${e.d.title}」`, () => G.openGift(id), -0.2) }
    if (!indoor && folk) for (const p of folk.list) consider(p.x, p.z, 2.2, `和${p.name.split(' ')[1]}聊聊`, () => folk.talk(p), -0.3)
    if (!act) for (const r of net.remotes()) consider(r.cur.x, r.cur.z, 2.4, `和${r.name}打个招呼`, () => ui.open('touch'), -0.4)
    if (act && !best) best = { t: '松开手', a: G.endHold }
    ui.prompt(best?.t, best?.a)
  }

  player.onKey.fn = c => {
    if (state !== 'play') return
    if (ui.cardOpen) { if (c === 'Escape' || c === 'KeyE') ui.closeCard(); return }
    if (c === 'Escape') { if (deco) G.decorate(false); else if (document.body.classList.contains('clean')) ui.clean(false); else ui.close(); return }
    if (deco) { if (c === 'KeyE' || c === 'Enter') G.placeNow(); else if (c === 'KeyR' || c === 'KeyQ') G.rotateItem(c === 'KeyR' ? 1 : -1); else if (c === 'KeyX') G.takeNear(); else if (c === 'KeyB') G.decorate(false); else if (c === 'Space') G.jump(); return }
    if (c === 'KeyE') ui.act(); else if (c === 'Space') G.jump(); else if (c === 'KeyM') G.castMine(); else if (c === 'KeyF') G.throwBall(); else if (c === 'KeyB') G.decorate(true); else if (c === 'KeyP') G.photo(); else if (c === 'KeyH') ui.clean(!document.body.classList.contains('clean'))
  }
  player.onKey.wheel = e => { if (!deco) return false; deco.r += Math.sign(e.deltaY) * Math.PI / 12; return true }
  player.onKey.tap = e => { if (deco) return G.placeNow(); if (state !== 'play' || ui.cardOpen) return; const id = social.pickPhoto(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2); if (id) ui.photo(id) }
  player.onKey.land = () => { audio.step(surface(), true); if (surface() === 'ice') lake.addRipple(player.pos.x, player.pos.z) }
  const surface = () => player.pos.y < 0.03 ? 'ice' : floorAt(player.pos.x, player.pos.z) === H.floor && player.pos.x > H.porch ? 'wood' : 'snow'

  // 性能：室内不必每帧更新湖面，远离镜子时不渲染镜子
  let frameN = 0, inside = false, lakeAt = -1, lakeDue = true, mirrorAt = -1
  // 点精灵按画布像素算大小，反射贴图分辨率不同，渲染时临时换算
  const every = (o, skip) => { const f = o.onBeforeRender; o.onBeforeRender = function (...a) { if (skip()) return; const px = U.pixel.value; U.pixel.value = px * o.getRenderTarget().height / (innerHeight * engine.dpr); tree.setDensity(engine.level.needles * 0.5); f.apply(this, a); tree.setDensity(engine.level.needles); U.pixel.value = px } }
  lake.getReflectionCamera(camera).layers.set(0)
  every(lake, () => !lakeDue)
  // 镜子只要看得见就一直更新，离远了改用小一号的画面。人在屋外时，只有视线穿过门窗才算看得见
  const HOLES = { x: [[-3.15, -1.55, 1.35, 2.75], [1.55, 3.15, 1.35, 2.75], [-0.72, 0.72, 0.5, 2.82]], z: [[20.6, 22.4, 1.35, 2.75], [24.3, 26.1, 1.35, 2.75]] }
  const through = (a, b) => {
    for (const [k, at, h] of [['x', H.x0, 'z'], ['z', H.z1, 'x'], ['z', H.z0, 'x']]) {
      if ((a[k] - at) * (b[k] - at) >= 0) continue
      const t = (at - a[k]) / (b[k] - a[k]), u = a[h] + (b[h] - a[h]) * t, y = a.y + (b.y - a.y) * t, near = 1.1 * (1 - t)
      if (HOLES[k].some(([p, q, r, s]) => u > p - near && u < q + near && y > r - near && y < s + near)) return true
    }
    return false
  }
  let mirrorFar = false
  cabin.root.traverse(o => { if (o.isReflector) every(o, () => {
    const now = U.time.value; if (now - mirrorAt < 0.03 && now !== mirrorAt) return true
    const c = camera.position, d = o.getWorldPosition(tmpV).distanceTo(c)
    if (!insideHouse(c.x, c.z) && !through(c, tmpV)) return true
    const far = d > (mirrorFar ? 4.2 : 4.8); if (far !== mirrorFar) { mirrorFar = far; o.getRenderTarget().setSize(far ? 240 : 480, far ? 480 : 960) }
    mirrorAt = now; return false
  }) })
  engine.onResize = (w, hh) => lake.setSize(w, hh, engine.level.reflect)
  addEventListener('resize', () => { engine.resize(); titleOffset() })

  // 冰面脚印是涟漪，雪地脚印是浅坑
  const PN = 70, prints = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 14).rotateX(-Math.PI / 2).scale(0.62, 1, 1.25), new THREE.MeshBasicMaterial({ color: 0x0b1a3a, transparent: true, opacity: 0.34, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }), PN), po = new THREE.Object3D(); prints.frustumCulled = false; prints.renderOrder = 1; let pi2 = 0; po.scale.setScalar(0); po.updateMatrix(); for (let i = 0; i < PN; i++) prints.setMatrixAt(i, po.matrix); scene.add(prints)
  let stepN = 0
  function footsteps() {
    const n = Math.floor(me.step / Math.PI); if (n === stepN || player.airborne || player.speed < 0.4) { stepN = n; return } stepN = n
    const s = surface(), side = n % 2 ? 0.1 : -0.1, ahead = 0.25, x = player.pos.x + Math.cos(player.yaw) * side + Math.sin(player.yaw) * ahead, z = player.pos.z - Math.sin(player.yaw) * side + Math.cos(player.yaw) * ahead; audio.step(s, player.speed > 3.4)
    if (s === 'ice') lake.addRipple(x, z); else if (s === 'snow') { po.position.set(x, groundHeight(x, z) + 0.018, z); po.rotation.y = player.yaw; po.scale.setScalar(1); po.updateMatrix(); prints.setMatrixAt(pi2, po.matrix); prints.instanceMatrix.needsUpdate = true; pi2 = (pi2 + 1) % PN }
  }

  function titleOffset() { const w = innerWidth, hh = innerHeight; if (state === 'title') { if (w > 760) camera.setViewOffset(w, hh, -w * 0.15, 0, w, hh); else camera.setViewOffset(w, hh, 0, hh * 0.13, w, hh) } else camera.clearViewOffset() }
  const tmpV = new THREE.Vector3(), qa = new THREE.Quaternion(), pa = new THREE.Vector3(), white = new THREE.Color(1, 0.9, 0.78)
  let blend = 0, inK = 0
  const titleCam = t => { const a = 2.36 + Math.sin(t * 0.05) * 0.16, r = innerWidth > innerHeight ? 21.5 : 27; camera.position.set(Math.cos(a) * r, 2.7 + Math.sin(t * 0.07) * 0.5, Math.sin(a) * r); camera.lookAt(0, innerWidth > innerHeight ? 6.3 : 6.8, 0) }

  function step(dt) {
    U.time.value += dt; const t = U.time.value; sceneT += dt; frameN++
    if (formGoal > form) form = Math.min(formGoal, form + dt / 7.5)
    tree.setForm(form); tree.tick(t); small.tick(t)
    const lv = tree.level(t) * smooth(0.55, 1, form); U.treeGlow.value = damp(U.treeGlow.value, lv, 4, dt)
    U.treeColor.value.lerp(U.treeColor.target, 1 - Math.exp(-3 * dt)); treeLight.color.copy(U.treeColor.value).lerp(white, 0.5)
    auroraBoost = Math.max(0, auroraBoost - dt * 0.12); U.aurora.value = 0.34 + 0.1 * Math.sin(t * 0.11) + Math.min(auroraBoost, 1.2) * 1.1

    const act = social.find(myId()), mate = act?.b && (act.a.me ? act.b.id : act.a.id); if (act?.role) steer(act, dt)
    if (pending != null && (pending -= dt) <= 0) { pending = null; letFly() }
    player.extras = net.remotes().filter(r => r.id !== mate).map(({ cur: q }) => ({ x: q.x, z: q.z, r: 0.3 })).concat(footprints, cabin.doorLeaf(), folk?.solids || [])
    inside = player.update(dt) && state !== 'title'
    if (state === 'title') { titleCam(t); inside = false } else if (blend < 1) {
      blend = Math.min(1, blend + dt / 2.6); const k = smooth(0, 1, blend); pa.copy(camera.position); qa.copy(camera.quaternion); titleCam(t); camera.position.lerp(pa, k); camera.quaternion.slerp(qa, k)
      const w = innerWidth, hh = innerHeight; if (k < 1) camera.setViewOffset(w, hh, w > 760 ? -w * 0.15 * (1 - k) : 0, w > 760 ? 0 : hh * 0.13 * (1 - k), w, hh); else camera.clearViewOffset()
    }
    if (front && state === 'play') { const want = player.yaw + Math.PI + 0.35, d = Math.atan2(Math.sin(want - player.cam.yaw), Math.cos(want - player.cam.yaw)); player.cam.yaw += d * (1 - Math.exp(-3 * dt)); player.cam.want = damp(player.cam.want, 2.5, 3, dt) }
    // 镜头目送自己放飞的麋鹿，一转动镜头或走开就交还控制
    if (watch) {
      const p = items.flying(), c = player.cam; watch.t += dt
      if (p ? player.speed > 0.4 || Math.abs(c.yaw - watch.yaw) + Math.abs(c.pitch - watch.pitch) > 0.004 : watch.t > 0.5) watch = null
      else if (p) { const dx = p.x - camera.position.x, dz = p.z - camera.position.z, want = Math.atan2(dx, dz) - 0.24, turn = Math.atan2(Math.sin(want - c.yaw), Math.cos(want - c.yaw)), k = 1 - Math.exp(-Math.min(watch.t, 1.6) * 1.3 * dt); c.yaw += turn * k; c.pitch += (clamp(0.12 - Math.atan2(p.y, Math.hypot(dx, dz)) * 0.8, -0.5, 0.2) - c.pitch) * k; watch.yaw = c.yaw; watch.pitch = c.pitch }
    }
    const camIn = insideHouse(camera.position.x, camera.position.z) && camera.position.y < 6
    inK = damp(inK, camIn ? 1 : 0, 5, dt); U.inside.value = inK
    moon.intensity = 1.15 + 0.7 * inK; treeLight.intensity = 270 * U.treeGlow.value * (1 - inK); cabin.setOutdoor(1 - inK); scene.environmentIntensity = 0.8

    me.root.position.copy(player.pos); me.root.rotation.y = player.yaw; if (emoteT > 0 && ((emoteT -= dt) <= 0 || CLIPS.has(emoteName) && (player.speed > 0.3 || player.sitting))) { emoteT = 0; emoteName = ''; me.triggerEmote('', 0) }
    social.tick(dt, { showPhotos: form >= 1, people: [person(myId()), ...net.remotes().map(r => person(r.id))], onHit: ballHit })
    folk?.tick(dt, camera.position, [{ x: player.pos.x, z: player.pos.z, emote: emoteName }, ...net.remotes().map(r => ({ x: r.cur.x, z: r.cur.z, emote: r.emote }))], inside)
    me.update(dt, { airborne: player.airborne, tuck: player.tuck, state: player.sitting ? 'sit' : 'idle', lookPitch: player.cam.pitch * -0.6, lookYaw: front ? 0 : clamp(Math.atan2(Math.sin(player.cam.yaw - player.yaw), Math.cos(player.cam.yaw - player.yaw)), -0.8, 0.8), vy: player.vy })
    me.root.visible = me.tail.visible = state === 'title' || player.cam.cur > 0.85
    U.player.value.copy(me.lampPos); if (state === 'play') { fx.emit(me.lampPos, dt, player.speed); footsteps() }
    net.update(dt); items.tick(t, dt); cabin.tick(t, dt, player.pos, audio.playing); sky.follow(camera.position)
    fx.tick(camera, camIn, fire.lit ? fire.k : 0)
    audio.ambience(camIn, Math.hypot(player.pos.x - 27.5, player.pos.z), fire.lit ? fire.k : 0)
    // 名牌与心愿只在近处显示
    for (const w of tree.wishes.children) { const l = w.userData.label; if (l) { const d = w.getWorldPosition(tmpV).distanceTo(camera.position); l.material.opacity = smooth(13, 8, d); l.visible = d < 13 && state === 'play' } }
    for (const s of shards) if (s.g.visible) { s.m.material.rotation = t * 0.25; s.m.scale.setScalar(0.5 + 0.16 * Math.sin(t * 2.3 + s.i * 2)); s.g.position.y = s.y + Math.sin(t * 1.7 + s.i) * 0.1; if (state === 'play' && s.g.position.distanceTo(tmpV.copy(player.pos).setY(player.pos.y + 0.9)) < 1.15) { s.g.visible = false; found.add(s.i); store.set('lodge.stars', [...found]); audio.playCue('star'); fx.burst(s.g.position.toArray(), { radius: 1.6, life: 1.7, size: 0.6, c1: '#7fd4ff', c2: '#ffffff' }); if (found.size === 7) G.quest('stars'); else ui.toast(`找到星屑 ${found.size}/7`) } }
    if (deco) { const s = ghostSpot(); deco.spot = s; items.moveGhost(s.x, s.y, s.z, player.cam.yaw + Math.PI + deco.r, s.ok); const n = nearItem(); ui.decoState({ ok: s.ok, near: n ? ITEM_NAME[n.t] : '', hint: !s.ok ? '这里放不下，往旁边挪一点' : isTouch ? '走动和转动镜头来选位置' : 'E 放下，R 或滚轮旋转，X 收起身边的，B 结束' }) }
    if (frameN % 6 === 0) findPrompt()

    // 会在空气里晕开的灯
    { const o = 1 - inK, g = U.treeGlow.value, tc = U.treeColor.value, L = engine.lights, put = (i, x, y, z, w, r, g2, b, k) => { L[i].p.set(x, y, z, w); L[i].c.set(r * k, g2 * k, b * k) }
      put(0, 0, 5.2, 0, 5.5, tc.r, tc.g, tc.b, 0.025 * g * o); put(1, 0, 15.3, 0, 0.5, 1, 0.72, 0.36, 0.02 * g * o)
      LAMPS.forEach(([x, z], i) => put(2 + i, x, 1.75, z, 0.35, 1, 0.52, 0.2, 0.009 * o)); put(6, H.x0 - 0.5, 2.25, 0, 0.9, 1, 0.5, 0.2, 0.011 * o)
      put(7, cabin.fire.x, cabin.fire.y, 0, 0.7, 1, 0.38, 0.1, fire.lit ? 0.016 * inK * fire.k : 0); put(8, 23.7, 3.35, 0, 0.8, 1, 0.66, 0.36, 0.007 * inK) }
    // 月影只在布置变化时重画一次，人物不参与，另画一片斜影。吊灯影子只在屋里更新
    if (moonHeld) { for (const m of moonHeld) m.castShadow = true; moonHeld = null }
    const bakeMoon = moonDirty && !camIn && form >= 1; if (bakeMoon) { moonDirty = false; moonHeld = []; for (const q of [me, ...net.remoteAvatars(), ...(folk ? folk.list.map(p => p.av) : [])]) for (const o of [q.root, q.tail]) o?.traverse(m => { if (m.castShadow) { m.castShadow = false; moonHeld.push(m) } }); moon.shadow.needsUpdate = true }
    if (camIn && t - lampAt > 0.032) { lampAt = t; if (lampN++ % 2 && fire.lit) cabin.fireLight.shadow.needsUpdate = true; else cabin.lamp.shadow.needsUpdate = true }
    castShadows(1 - inK); cabin.setFurniture(camIn || camera.position.x > 6 && camera.position.distanceTo(tmpV.set(H.x0, 1.5, 0)) < 15)
    lakeDue = t - lakeAt > 1 / (inside ? 10 : engine.level.hz) - 0.004; if (lakeDue) lakeAt = t; if (!lakeDue || engine.level.hz > 30) sky.update(t)
    // 告诉时间累积：人物这一帧移动了多少
    { const who = [{ p: player.pos }, ...net.remotes().map(r => ({ p: r.cur }))]; engine.movers.forEach((m, i) => { const p = who[i]?.p; if (!p) { m.p.w = 0; return } if (m.p.w) m.d.set(p.x - m.p.x, p.y - m.p.y, p.z - m.p.z); else m.d.set(0, 0, 0); m.p.set(p.x, p.y, p.z, 1) }) }
    camera.updateMatrixWorld(); forest.cull(camera, bakeMoon)
  }
  let watch = null, moonHeld = null, lampAt = -1, lampN = 0
  // 人物在雪地上的月影：顺着月光拉长的一片柔影
  const shade = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.7).rotateX(-Math.PI / 2).translate(0, 0, 1.05), new THREE.MeshBasicMaterial({ map: TEX.soft, color: 0x040b1e, transparent: true, opacity: 0.5, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.rotation.y = Math.atan2(-MOON_DIR.x, -MOON_DIR.z); m.renderOrder = 1; m.visible = false; scene.add(m); return m })
  function castShadows(k) {
    const who = [player.pos, ...net.remotePositions()]
    shade.forEach((m, i) => { const p = who[i]; if (!p) { m.visible = false; return } const g = floorAt(p.x, p.z), up = Math.max(0, p.y - g); m.visible = k > 0.05 && g > 0.05 && p.x < H.porch - 0.3 && (i > 0 || state === 'title' || player.cam.cur > 0.85); m.position.set(p.x - MOON_DIR.x * up * 1.7, g + 0.03, p.z - MOON_DIR.z * up * 1.7); m.material.opacity = 0.5 * k / (1 + up) })
  }
  // 画质：先保证帧与帧间隔均匀，再把余量给清晰度。帧率取屏幕刷新率的整数分之一，跟不上就沿阶梯往下，有余量再往上；升上去又掉下来的一级不再重试
  const gpu = gpuInfo(renderer.getContext()), saved = store.get('lodge.quality', {}), VER = 4
  let at = 4, ceiling = STEPS.length - 1, slow = 0, good = 0, fpsT = 0, fpsN = 0, fps = 0, cpuMs = 0, raised = -99, screenHz = 60, nth = 1, late = 0
  const gaps = []
  const setPace = () => { nth = Math.max(1, Math.round(screenHz / G.quality.pace)) }, pace = () => screenHz / nth
  function setLevel(i, sc = 1) {
    const q = LEVELS[i]
    engine.setLevel(i, sc); forest.setCount(q.forest); tree.setDensity(q.needles); small.setDensity(q.needles); fx.setDensity(q.snow); titleOffset()
    fpsT = fpsN = slow = good = 0; moonDirty = true
  }
  const goTo = i => { at = clamp(i, 0, STEPS.length - 1); setLevel(...STEPS[at]) }
  const keep = () => store.set('lodge.quality', { mode: G.quality.mode, step: at, pace: G.quality.pace, ver: VER })
  const top = m => m === 'auto' ? STEPS.length - 1 : PRESETS[m]
  const start = m => m === 'auto' ? gpu.step : Math.min(PRESETS[m], gpu.step + (m === 'high' ? 2 : 0))
  G.quality = {
    mode: saved.mode in PRESETS ? saved.mode : 'auto', get step() { return at }, get fps() { return fps }, gpu,
    pace: PACES.includes(saved.pace) ? saved.pace : PACES[0], setPace(p) { this.pace = p; setPace(); goTo(at); keep() }, get maxHz() { return screenHz },
    set(m) { this.mode = m; ceiling = top(m); goTo(start(m)); keep() },
    describe() {
      const [w, hh] = engine.size, [ow, oh] = engine.outSize, n = gpu.name.replace(/^ANGLE \((.*)\)$/, '$1').split(',').slice(0, 2).join(' ').replace(/\s*\(0x\w+\)|Direct3D.*$/gi, '').trim()
      const g = [...gaps].sort((a, b) => a - b), slow1 = g[Math.floor(g.length * 0.99)]
      return `现在每秒 ${Math.round(fps) || '…'} 帧，目标 ${Math.round(pace())} 帧，屏幕 ${screenHz} 赫兹。${slow1 ? `最慢的百分之一帧间隔 ${slow1.toFixed(1)} 毫秒。` : ''}每帧${engine.gpuMs ? `显卡 ${engine.gpuMs.toFixed(1)} 毫秒，` : ''}处理器 ${cpuMs.toFixed(1)} 毫秒。渲染 ${w}×${hh}，输出 ${ow}×${oh}，第 ${at + 1}/${STEPS.length} 级。显卡：${n || '未知'}。${gpu.software ? '浏览器没有用上显卡，请在浏览器设置里打开“硬件加速”，再重启浏览器。' : ''}`
    }
  }
  ceiling = top(G.quality.mode); goTo(saved.ver === VER ? Math.min(saved.step, ceiling) : start(G.quality.mode))
  function autoQuality(dt, busy) {
    const goal = 1000 / pace(); cpuMs += (busy - cpuMs) * 0.05; fpsT += dt; fpsN++; gaps.push(dt * 1000); if (gaps.length > 400) gaps.shift(); if (dt * 1000 > goal * 1.4) late++
    if (fpsT < 1) return
    const ms = fpsT / fpsN * 1000, miss = late / fpsN; fps = 1000 / ms; fpsT = fpsN = late = 0
    if (document.hidden || sceneT < 2.5) return
    if (ms > goal * 1.06 || miss > 0.05 || engine.gpuMs > goal * 0.86) {
      // 处理器拖慢时降画质没有用
      good = 0; if (cpuMs > goal * 0.9 || ++slow < (ms > goal * 1.5 ? 1 : 2) || !at) return
      if (sceneT - raised < 12) ceiling = at - 1
      goTo(at - (ms > goal * 2.2 ? 3 : ms > goal * 1.5 ? 2 : 1)); keep()
    } else {
      slow = 0
      // 换档会顿一下，只在站定时升
      if (at < ceiling && (!engine.gpuMs || engine.gpuMs < goal * 0.6) && ++good > 4 && player.speed < 0.2) { raised = sceneT; goTo(at + 1); keep() }
    }
  }

  bakeAll(scene)
  engine.resize(); titleOffset(); cabin.lamp.shadow.needsUpdate = cabin.fireLight.shadow.needsUpdate = true
  // 开场前先把所有着色器编好、贴图传完，进屋和放烟花时不再卡顿
  step(0.016); renderer.setRenderTarget(engine.rt)
  try { await Promise.race([renderer.compileAsync(scene, camera), new Promise(r => setTimeout(r, 12000))]) } catch {}
  camera.position.set(20.5, 2.2, 1); camera.lookAt(25, 1.4, -0.5); engine.render(); step(0.016); engine.render(); progress(1); await frame()
  screenHz = await measureScreen(); setPace()
  $('loading').hidden = true; $('enter').hidden = false; $('introtip').textContent = isTouch ? '左手摇杆走动，右手拖动看风景' : 'WASD 走动，拖动鼠标看风景，戴上耳机更好'
  const nm = store.get('lodge.name', ''); $('myname').value = nm
  formGoal = 1

  $('enter').addEventListener('submit', e => {
    e.preventDefault(); if (state !== 'title') return
    const name = $('myname').value.trim() || '雪夜旅人'; store.set('lodge.name', name); $('myname').blur()
    if (net.getState().me.name !== name) net.updateProfile({ name }).catch(() => {})
    state = 'play'; blend = 0; player.enabled = true; audio.ensure(); audio.playCue('light'); const m = net.getState().world.music; audio.setMusicState({ playing: false }); audio.setMusicState(m)
    $('intro').classList.add('gone'); if (gpu.software) setTimeout(() => ui.toast('浏览器没有用上显卡，画面会很慢。请在浏览器设置里打开“硬件加速”再重启'), 1500); setTimeout(() => { $('intro').hidden = true; $('hud').hidden = false; document.body.classList.remove('title')
      if (!done.size && !store.get('lodge.guided', false)) { store.set('lodge.guided', true); if (!isTouch) ui.showQuests(true); if (!gpu.software) ui.toast(isTouch ? '左上角是心愿单，跟着它逛一圈。走近东西会出现提示，点一下就行' : '跟着左上角的心愿单逛一圈，走近东西按 E') }
    }, 900)
  })
  const spot = store.get('lodge.spot', null); try { localStorage.removeItem('lodge.spot') } catch {}
  if (spot) { player.teleport(spot.x, spot.z, spot.yaw); form = 1 }

  // 没有小屋服务时（静态网页）自动进入单人模式
  net.getStatus().then(s => { G.noServer = !!s.offline; ui.refresh() })
  const key = /^#host=([\w-]+)$/.exec(location.hash)
  if (key) { history.replaceState(null, '', location.pathname); net.reclaimHost(key[1]).then(() => ui.toast('欢迎回来，房主'), e => ui.toast(errText(e))) }

  let last = performance.now(), paused = false
  renderer.setAnimationLoop(now => { if (paused) return; const vs = 1000 / screenHz; if (now - last < (nth - 0.5) * vs) return; const raw = (now - last) / 1000, n = Math.max(1, Math.round(raw * screenHz)), even = n / screenHz; last = now; const t0 = performance.now(), dt = clamp(Math.abs(raw - even) < 0.4 / screenHz ? even : raw, 0.001, 0.05); engine.begin(); step(dt); engine.render(); engine.end(); autoQuality(Math.min(raw, 0.25), performance.now() - t0) })
  // 供自动化检查使用：停掉主循环后逐帧推进
  window.cabin = { exportLight: () => exportLight(cabin, scene), LIT, floorAt, G, social, player, engine, items, tree, net, ui, me, pause(v = true) { paused = v; last = performance.now() }, setLevel, goTo, describe: () => G.quality.describe(), advance(sec, dt = 1 / 30) { for (let i = 0; i < sec / dt; i++) step(dt) }, shot(q = 0.9) { engine.render(); return $('view').toDataURL('image/jpeg', q) }, form(v) { form = formGoal = v }, get state() { return state } }
}
boot().catch(e => { console.error(e); $('loadmsg').textContent = '载入时出了点问题，刷新页面再试一次' })
