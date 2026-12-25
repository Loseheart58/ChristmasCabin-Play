// 界面。面板只在打开时搭一次，之后只刷新列表区域，不会动到正在输入的框
import { HUES, MODES } from './tree.js'
import { HATS, HAIRS, HAIR_COLORS } from './avatar.js'
import { CATALOG } from './items.js'
import { isTouch } from './core.js'
import { ACTS } from './social.js'

const $ = id => document.getElementById(id)
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) { if (v == null) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v) }
  e.append(...kids.flat().filter(k => k != null && k !== false)); return e
}
const P = {
  deco: 'M4 20h16M6 20v-8l6-6 6 6v8M10 20v-5h4v5M12 6V3', magic: 'M5 19 15 9M13.500 7.500l3 3M18 3v4M16 5h4M6 5v3M4.500 6.500h3M19 14v3M17.500 15.500h3', wear: 'M9 4c0 2 6 2 6 0l5 3-2 4-2-1v10H8V10l-2 1-2-4z', photo: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7z',
  friend: 'M9 11a3.200 3.200 0 1 0 0-6.400A3.200 3.200 0 0 0 9 11zM3 19c.5-3.500 3-5 6-5s5.500 1.500 6 5M16 5.200a3 3 0 0 1 0 5.600M18 14.500c1.700.8 2.700 2.300 3 4.500', set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 9.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM9 19.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400z', x: 'M6 6l12 12M18 6 6 18', jump: 'M6 14l6-6 6 6M6 19l6-6 6 6', ball: 'M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM9 10.500c.5-1 1.300-1.500 2.300-1.700M4 5l2 2M3 10h1.500M7 2.500l1 2', heart: 'M12 20S4 15 4 9.300A4.200 4.200 0 0 1 12 7.500a4.200 4.200 0 0 1 8 1.800C20 15 12 20 12 20z'
}
export const icon = k => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', P[k]); s.append(p); return s }
const GIFT_ART = {
  card: '<rect x="14" y="22" width="64" height="48" rx="4" fill="#fffaf0" stroke="#c99a4e" stroke-width="2"/><path d="m14 26 32 26 32-26" fill="none" stroke="#c99a4e" stroke-width="2"/><circle cx="46" cy="52" r="8" fill="#a31425"/>',
  cocoa: '<path d="M22 36h40v24a14 14 0 0 1-14 14H36a14 14 0 0 1-14-14z" fill="#a31425"/><path d="M62 42h6a8 8 0 0 1 0 18h-6" fill="none" stroke="#a31425" stroke-width="5"/><ellipse cx="42" cy="36" rx="20" ry="6" fill="#4a2412"/><rect x="32" y="30" width="9" height="7" rx="2" fill="#fff6e6"/><rect x="43" y="32" width="9" height="7" rx="2" fill="#fff6e6"/><path d="M36 24c-4-5 4-7 0-13M48 24c-4-5 4-7 0-13" stroke="#c99a4e" stroke-width="2.500" fill="none"/>',
  scarf: '<path d="M22 26c10 14 38 14 48 0l4 10c-12 16-44 16-56 0z" fill="#a31425"/><path d="M52 42h16v34H52z" fill="#a31425"/><path d="M52 50h16M52 60h16" stroke="#f2d79c" stroke-width="4"/><path d="M54 76v8M60 76v8M66 76v8" stroke="#a31425" stroke-width="3"/>',
  musicbox: '<rect x="18" y="46" width="56" height="28" rx="4" fill="#7a4420"/><rect x="18" y="46" width="56" height="7" fill="#c99a4e"/><path d="M40 40V18l20-5v22" fill="none" stroke="#8c1a2a" stroke-width="3"/><circle cx="35" cy="40" r="5" fill="#8c1a2a"/><circle cx="55" cy="35" r="5" fill="#8c1a2a"/>',
  star: '<path d="m46 10 9 25 27 1-21 17 7 26-22-15-22 15 7-26L10 36l27-1z" fill="#e7ab45"/><path d="m46 10 9 25 27 1-36 14z" fill="#f8d58c"/>'
}
const GIFT_TYPES = [['card', '贺卡'], ['cocoa', '热可可'], ['scarf', '围巾'], ['musicbox', '八音盒'], ['star', '星星']]
const COATS = ['#a3182c', '#14483a', '#1d2f5e', '#4a2a66', '#8a5a24', '#d9d2c4', '#22252e', '#b0567a'], SCARVES = ['#f3dec0', '#c6283a', '#2b6b57', '#e0a848', '#6fa8d6', '#b9a4e0', '#f7f7f5', '#2a2f3d'], ORB = ['#f3c15f', '#d43a49', '#7fd0ff', '#5fe0b0', '#b99aff', '#ffffff']
const ERR = { invalid_invite_code: '邀请码不对，再核对一下', room_full: '小屋已经住满四位了', room_exists: '这里已经有一间小屋，请用邀请码敲门', no_room: '这里还没有小屋，可以先开一间', already_claimed: '这份礼物已经拆过了', forbidden_recipient_only: '这份礼物是留给别人的', too_many_items: '已经摆了六十件，先收起几件吧', forbidden_author_only: '只有照片的主人和房主能取下它', photo_not_found: '这张照片已经被取下了', invalid_or_large_image: '这张图片太大或格式不支持', invalid_host_key: '房主链接已过期，请用终端里最新的一条' }
// 访客点评和自建小屋的入口
const REPO = 'https://github.com/Loseheart58/ChristmasCabin-Play'
const out = (path, text) => h('a', { class: 'chip link', href: REPO + path, target: '_blank', rel: 'noopener' }, text)
export const feedback = () => out('/issues/new?template=feedback.yml', '说说感受')

export const errText = e => ERR[e?.code || e?.message] || '没有成功，请检查网络后再试'

export function createUI(G) {
  let current = null, refresh = null, toastT = 0, shown = null
  const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 3200) }
  const run = async (fn, ok) => { try { const r = await fn(); if (ok) toast(ok); return r } catch (e) { toast(errText(e)); return null } }
  const pick = (opts, cur, cb, make) => { const w = h('div', { class: 'row' }), bs = opts.map(o => { const b = make(o); b.type = 'button'; b.setAttribute('aria-pressed', o[0] === cur); b.addEventListener('click', () => { bs.forEach(x => x.setAttribute('aria-pressed', x === b)); cb(o[0]) }); w.append(b); return b }); return w }
  const swatches = (cols, cur, cb, name) => pick(cols.map(c => [c]), cur, cb, ([c]) => h('button', { class: 'sw', style: `background:${c}`, 'aria-label': `${name} ${c}` }))
  const others = () => { const s = G.net.getState(); return (s.members || []).filter(m => m.id !== s.me?.id) }
  const toSel = () => { const o = others(); return o.length ? h('select', { 'aria-label': '给谁' }, h('option', { value: '' }, '给小屋里的每个人'), o.map(m => h('option', { value: m.id }, `只给 ${m.name}`))) : null }
  const when = t => new Date(t).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })

  // 拍一张或从设备里选一张
  const photoTools = () => {
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: e => { G.upload(e.target.files[0]); e.target.value = '' } })
    return h('div', {}, h('div', { class: 'row' }, h('button', { class: 'gold grow', type: 'button', onclick: () => G.photo() }, '拍一张'), h('button', { class: 'gold grow', type: 'button', onclick: () => file.click() }, '从设备里选'), file),
      h('p', { class: 'note' }, G.net.getSession() ? '照片存在房主的电脑上，只有这间小屋的成员看得到。' : '照片只存在这台设备的浏览器里，不会上传。'))
  }
  const panels = {
    touch: ['打个招呼', b => {
      const n = G.near(), wish = h('input', { type: 'text', maxLength: 20, placeholder: '写在灯上的心愿', 'aria-label': '写在灯上的心愿' })
      b.append(h('p', {}, n ? `${n.name} 就在旁边。对方答应后，你们会一起完成。` : '身边还没有朋友。'),
        ...[['highfive', '举起手，拍出一小片星火'], ['hug', '在雪夜里抱一下'], ['hold', '牵着手散步，一个人走，另一个会跟上']].map(([k, d]) => h('button', { class: 'item', type: 'button', onclick: () => G.ask(k) }, h('b', {}, ACTS[k]), h('small', {}, d))),
        h('h3', {}, '一起放孔明灯'), h('form', { class: 'col', onsubmit: e => { e.preventDefault(); G.ask('lantern', wish.value.trim() || '岁岁平安') } }, wish, h('button', { class: 'gold' }, '一起托起这盏灯')))
    }],
    tree: ['圣诞树', b => {
      const t = G.net.getState().world.tree
      const lamps = pick(HUES.map((q, i) => [i, q]), t.hue, i => { run(() => G.net.updateTree({ hue: i })); G.audio.playCue('place'); G.quest('light') }, ([, q]) => h('button', { class: 'chip lamp' }, h('i', { style: `background:${q.rainbow ? 'conic-gradient(#ff5d5d,#ffd35d,#5dffa0,#5db4ff,#c05dff,#ff5d5d)' : q.a};box-shadow:0 0 12px ${q.a}` }), q.name)); lamps.className = 'grid2'
      const modes = pick(MODES, t.mode, m => { run(() => G.net.updateTree({ mode: m })); G.quest('light') }, m => h('button', { class: 'chip' }, m[1])); modes.className = 'grid2'
      let col = ORB[0]; const inp = h('input', { type: 'text', maxLength: 20, placeholder: '愿新的一年……', 'aria-label': '心愿' }), list = h('div')
      const f = h('form', { class: 'col', onsubmit: async e => { e.preventDefault(); if (!inp.value.trim()) return inp.focus(); if (await run(() => G.net.addOrnament({ text: inp.value.trim(), color: col }), '心愿挂上去了，走近树就能看见') !== null) { inp.value = ''; G.audio.playCue('star'); G.quest('wish'); G.onWish() } } }, inp, swatches(ORB, col, c => { col = c }, '彩球'), h('button', { class: 'gold' }, '挂上心愿'))
      b.append(h('h3', {}, '挂一张照片'), photoTools(), h('h3', {}, '灯光'), lamps, h('h3', {}, '节奏'), modes, h('h3', {}, '写一个心愿'), f, h('h3', {}, '树上的心愿'), list)
      return () => list.replaceChildren(...[...G.net.getState().world.tree.ornaments].reverse().map(o => h('div', { class: 'item' }, h('b', {}, o.text), h('small', {}, o.authorName || ''))))
    }],
    music: ['留声机', b => {
      const m = G.net.getState().world.music, set = p => run(() => G.net.updateMusic(p))
      const tr = pick([...G.audio.TRACKS.map((t, i) => [i, t.name]), [-1, '停下唱片']], m.playing ? m.track : -1, i => set(i < 0 ? { playing: false } : { playing: true, track: i }), o => h('button', { class: 'chip' }, o[1])); tr.className = 'grid2'
      b.append(tr, h('label', { class: 'set' }, '音量', h('input', { type: 'range', min: 0, max: 1, step: 0.02, value: m.volume, onchange: e => set({ volume: Number(e.target.value) }), oninput: e => G.audio.setMusicState({ volume: Number(e.target.value) }) })))
    }],
    wear: ['衣装', b => {
      const o = G.net.getState().me.outfit, set = p => run(() => G.net.updateProfile({ outfit: p })).then(() => G.applyMe())
      const name = h('input', { type: 'text', maxLength: 12, value: G.net.getState().me.name, 'aria-label': '名字', onchange: e => { const v = e.target.value.trim(); if (v) run(() => G.net.updateProfile({ name: v })) } })
      const hats = pick(HATS, o.hat, v => set({ hat: v }), q => h('button', { class: 'chip' }, q[1])); hats.className = 'grid2'
      const hairs = pick(HAIRS, o.hairStyle, v => set({ hairStyle: v }), q => h('button', { class: 'chip' }, q[1])); hairs.className = 'grid2'
      b.append(h('h3', {}, '人物'), hairs, h('h3', {}, '发色'), swatches(HAIR_COLORS.map(q => q[0]), o.hairColor, v => set({ hairColor: v }), '发色'), h('h3', {}, '外套'), swatches(COATS, o.coat, v => set({ coat: v }), '外套'), h('h3', {}, '围巾'), swatches(SCARVES, o.scarf, v => set({ scarf: v }), '围巾'), h('h3', {}, '头饰'), hats, h('h3', {}, '名字'), name)
    }],
    magic: ['魔法', b => {
      const sp = [['starburst', '星火', '金色星芒与两朵礼花'], ['snow', '霜华', '夜空里绽开巨大的雪花'], ['hearth', '暖心', '一颗发光的心，也能点燃壁炉'], ['aurora', '极光', '让整片天空亮起来']]
      b.append(h('p', {}, isTouch ? '选一种，点星杖按钮就能施放。' : '选一种，按 M 就能施放。'), ...sp.map(([k, n, d]) => h('button', { class: 'item', type: 'button', onclick: () => { G.spell = k; G.castMine() } }, h('b', {}, n), h('small', {}, d))))
      const wish = h('input', { type: 'text', maxLength: 20, placeholder: '写在灯上的心愿', 'aria-label': '写在灯上的心愿' })
      b.append(h('h3', {}, '孔明灯'), h('form', { class: 'col', onsubmit: e => { e.preventDefault(); G.lantern(wish.value.trim() || '岁岁平安') } }, wish, h('button', { class: 'gold' }, '点亮放飞')))
      b.append(h('h3', {}, '动作'), h('p', {}, '一起跳舞时会踩同一个节拍，走动就停下。'), h('div', { class: 'grid2' }, h('button', { class: 'chip', type: 'button', onclick: () => { close(); G.throwBall() } }, '扔雪球'), [['wave', '挥手'], ['dance', '跳舞'], ['dance3', '摇摆'], ['dance2', '搞怪舞'], ['clap', '鼓掌'], ['cheer', '欢呼'], ['laugh', '大笑'], ['photo', '拍照'], ['bow', '鞠躬']].map(([k, n]) => h('button', { class: 'chip', type: 'button', onclick: () => { close(); G.emote(k) } }, n))))
    }],
    gifts: ['树下的礼物', b => {
      const list = h('div'), title = h('input', { type: 'text', maxLength: 20, placeholder: '礼物的名字', 'aria-label': '礼物的名字' }), msg = h('textarea', { maxLength: 300, placeholder: '写在卡片上的话', 'aria-label': '卡片' }), to = toSel()
      let type = 'card', col = '#8d1426'
      const f = h('form', { class: 'col', onsubmit: async e => { e.preventDefault(); if (!msg.value.trim()) return msg.focus(); if (await run(() => G.net.createGift({ title: title.value.trim() || '圣诞礼物', message: msg.value.trim(), giftType: type, boxColor: col, ribbonColor: col === '#e9dfcd' ? '#a31425' : '#f0c46c', recipientId: to?.value || null }), '礼物放到树下了') !== null) { title.value = msg.value = ''; G.audio.playCue('place') } } },
        title, msg, pick(GIFT_TYPES, type, v => { type = v }, q => h('button', { class: 'chip' }, q[1])), swatches(['#8d1426', '#123f33', '#1f3a6b', '#e9dfcd', '#9a6a22'], col, v => { col = v }, '盒子'), to, h('button', { class: 'gold' }, '包好放下'))
      b.append(list, h('h3', {}, '包一份礼物'), f)
      return () => list.replaceChildren(...G.net.getState().gifts.map(g => h('button', { class: 'item', type: 'button', onclick: () => G.openGift(g.id) }, h('b', {}, g.locked ? '一份封好的礼物' : g.title), h('small', {}, `${g.senderName} 送给${g.recipientName}`), ' ', g.claimed ? null : g.locked ? h('span', { class: 'tag' }, '留给别人的') : h('span', { class: 'tag' }, '还没拆'))))
    }],
    letters: ['红邮筒', b => {
      const list = h('div'), title = h('input', { type: 'text', maxLength: 24, placeholder: '信的题目', 'aria-label': '题目' }), body = h('textarea', { maxLength: 800, rows: 7, placeholder: '见字如面……', 'aria-label': '正文' }), to = toSel()
      const f = h('form', { class: 'col', onsubmit: async e => { e.preventDefault(); if (!body.value.trim()) return body.focus(); if (await run(() => G.net.createLetter({ title: title.value.trim() || '冬夜来信', body: body.value.trim(), recipientId: to?.value || null }), '信投进去了') !== null) { title.value = body.value = ''; G.quest('letter'); G.onLetter() } } }, title, body, to, h('button', { class: 'gold' }, '投进邮筒'))
      b.append(h('h3', {}, '写一封信'), f, h('h3', {}, '收到的信'), list)
      return () => list.replaceChildren(...G.net.getState().letters.map(l => h('button', { class: 'item', type: 'button', onclick: () => letter(l) }, h('b', {}, l.title), h('small', {}, `${l.senderName}，${when(l.createdAt)}`), l.isPrivate ? h('span', { class: 'tag' }, ' 私信') : null)))
    }],
    friends: ['好友', b => {
      const top = h('div'), chat = h('div', { id: 'chat' }), txt = h('input', { type: 'text', maxLength: 200, placeholder: '说点什么', 'aria-label': '聊天' })
      const say = h('form', { class: 'row', onsubmit: async e => { e.preventDefault(); const v = txt.value.trim(); if (!v) return; if (await run(() => G.net.sendChat(v)) !== null) txt.value = '' } }, h('div', { class: 'grow' }, txt), h('button', { class: 'gold' }, '发送'))
      const chatBox = h('div', {}, h('h3', {}, '聊天'), chat, say)
      const line = m => h('div', { class: m.isPrivate ? 'pm' : '' }, h('b', {}, m.senderName), m.text)
      let mode = ''
      const code = h('input', { type: 'text', maxLength: 16, placeholder: 'CEDAR-XXXXXX', 'aria-label': '邀请码', autocapitalize: 'characters' }), wait = h('p')
      const live = h('div')
      b.append(top, live, chatBox); chat.append(...(G.net.getState().chat || []).slice(-60).map(line))
      panels.friends.chat = m => { chat.append(line(m)); chat.scrollTop = 1e6 }
      return () => {
        const s = G.net.getState(), on = !!G.net.getSession(); chatBox.hidden = !on
        const next = G.noServer ? 'none' : on ? 'on' : 'off'
        if (next !== mode) { // 只有进出小屋时才重搭上半部分，输入中的邀请码不会丢
          mode = next
          if (mode === 'none') top.replaceChildren(h('p', {}, '这是单人试玩版。想和朋友一起，需要在电脑上运行仓库里的小屋服务，启动后这里会出现开房和邀请码。'), h('div', { class: 'row' }, out('#和好友一起玩', '怎么和朋友一起玩')))
          else if (mode === 'off') top.replaceChildren(...[
            h('p', {}, '最多四位朋友同住一间小屋，树灯、布置、礼物和信件会一直留着。'),
            G.net.hasLast() ? h('button', { class: 'gold', type: 'button', onclick: async () => { if (!await G.net.rejoinLast()) toast('上次的小屋回不去了，请重新敲门') } }, '回到上次的小屋') : null,
            h('h3', {}, '开一间小屋'), h('button', { class: 'gold', type: 'button', onclick: () => run(() => G.net.createRoom(s.me.name, `${s.me.name}的雪松小屋`), '小屋开好了，把邀请码发给朋友吧') }, '我来当房主'),
            h('h3', {}, '去朋友的小屋'), h('form', { class: 'col', onsubmit: async e => { e.preventDefault(); const r = await run(() => G.net.requestJoin(G.net.getState().me.name, code.value.trim())); if (!r) return; wait.textContent = '已经敲门了，等房主开门……'; for (let i = 0; i < 150; i++) { await new Promise(q => setTimeout(q, 2000)); const p = await G.net.pollJoin(r.requestId, r.pollSecret).catch(() => null); if (p?.status === 'approved') { toast('门开了，进来吧'); return } if (p?.status === 'rejected') { wait.textContent = '房主这会儿不方便，过会儿再试。'; return } } wait.textContent = '等了五分钟还没人应门，可以再敲一次。' } }, code, h('button', { class: 'gold' }, '敲门'), wait)].filter(Boolean))
          else top.replaceChildren()
        }
        if (!on) return live.replaceChildren()
        const host = s.me.role === 'host', online = new Set(G.net.onlineIds())
        live.replaceChildren(...[
          host && s.room.inviteCode ? h('div', {}, h('p', {}, '把这个邀请码发给朋友'), h('div', { class: 'row' }, h('span', { class: 'code grow' }, s.room.inviteCode), h('button', { class: 'chip', type: 'button', onclick: () => navigator.clipboard?.writeText(s.room.inviteCode).then(() => toast('已复制'), () => toast('请长按邀请码复制')) ?? toast('请长按邀请码复制') }, '复制'), h('button', { class: 'chip', type: 'button', onclick: () => run(() => G.net.rotateInviteCode(), '换了新的邀请码') }, '换一个'))) : null,
          ...(host ? (s.pending || []).map(p => h('div', { class: 'item' }, h('b', {}, `${p.name} 在敲门`), h('div', { class: 'row' }, h('button', { class: 'chip', type: 'button', onclick: () => run(() => G.net.approveJoin(p.requestId)) }, '开门'), h('button', { class: 'chip', type: 'button', onclick: () => run(() => G.net.rejectJoin(p.requestId)) }, '婉拒')))) : []),
          h('h3', {}, s.room.name), ...(s.members || []).map(m => h('div', { class: 'item row' }, h('div', { class: 'grow' }, h('b', {}, m.name + (m.id === s.me.id ? '（我）' : '')), h('small', {}, m.role === 'host' ? '房主' : '', m.id === s.me.id || online.has(m.id) ? ' 在小屋里' : ' 出门了')), host && m.id !== s.me.id ? h('button', { class: 'chip', type: 'button', onclick: e => { const t = e.currentTarget; if (t.dataset.sure) run(() => G.net.kickMember(m.id)); else { t.dataset.sure = 1; t.textContent = '确定请出？' } } }, '请出') : null)),
          h('div', { class: 'row', style: 'margin-top:14px' }, h('button', { class: 'chip', type: 'button', 'aria-pressed': G.net.isVoiceEnabled(), onclick: () => G.net.toggleVoice() }, G.net.isVoiceEnabled() ? '关闭语音' : '打开语音'), h('button', { class: 'chip', type: 'button', onclick: () => { G.net.leaveRoom(); toast('先出门走走，随时可以回来') } }, '离开小屋'))].filter(Boolean))
      }
    }],
    settings: ['设置', b => {
      const tn = { auto: '自动', high: '精致', mid: '均衡', low: '流畅' }, info = h('p', { class: 'gpu' })
      const t = pick(Object.entries(tn), G.quality.mode, k => G.quality.set(k), o => h('button', { class: 'chip' }, o[1]))
      const show = () => { if (!info.isConnected) return; info.textContent = G.quality.describe(); setTimeout(show, 1000) }; setTimeout(show)
      const pc = pick([[60, '稳定'], [120, '高帧率']], G.quality.pace, k => G.quality.setPace(k), o => h('button', { class: 'chip' }, o[1]))
      b.append(h('h3', {}, '画质'), t, ...(G.quality.maxHz > 90 ? [h('h3', {}, '流畅度'), pc] : []), info,
        h('label', { class: 'set' }, '镜头灵敏度', h('input', { type: 'range', min: 0.3, max: 2.5, step: 0.05, value: G.player.sens, oninput: e => { G.player.sens = Number(e.target.value) } })),
        h('label', { class: 'check' }, '飘雪', h('input', { type: 'checkbox', checked: G.fx.snowOn.value > 0, onchange: e => { G.fx.snowOn.value = e.target.checked ? 1 : 0 } })),
        h('div', { class: 'row' }, h('button', { class: 'chip', type: 'button', onclick: () => clean(true) }, '隐藏界面'), document.documentElement.requestFullscreen ? h('button', { class: 'chip', type: 'button', onclick: () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => toast('这里不支持全屏')) }, '全屏') : null),
        h('h3', {}, '玩过之后'), h('p', {}, '喜欢哪里、哪里不顺，都欢迎告诉我们。点评会公开显示，需要 GitHub 账号。'), h('div', { class: 'row' }, feedback()))
      if (!isTouch) b.append(h('h3', {}, '按键'), h('div', { class: 'keys' }, ...[['WASD', '走动，按住 Shift 小跑'], ['拖动', '转动镜头，滚轮调远近'], ['空格', '轻轻一跃'], ['E', '互动'], ['M', '施放魔法'], ['F', '扔雪球'], ['点照片', '看大图，送爱心'], ['B', '布置小屋'], ['P', '留影'], ['H', '隐藏界面']].flatMap(([k, d]) => [h('kbd', {}, k), h('span', {}, d)])))
    }],
    album: ['照片', b => {
      const a = h('div', { class: 'album' }), none = h('p', {}, '还没有照片。挂上的照片会绕着圣诞树慢慢旋转，走近点一下就能看大图。')
      b.append(photoTools(), h('h3', {}, '树上的照片'), none, a)
      return () => { const l = G.net.getState().album || []; none.hidden = l.length > 0; a.replaceChildren(...l.map(p => h('button', { type: 'button', onclick: () => photo(p.id) }, h('img', { src: p.imageData, alt: p.title }), h('small', {}, p.title, p.likes?.length ? h('span', { class: 'hearts' }, icon('heart'), String(p.likes.length)) : null)))) }
    }]
  }

  function open(name) {
    if (current === name) return close()
    close(true); const [t, build] = panels[name]
    $('questlist').hidden = true; $('quest').setAttribute('aria-expanded', false)
    current = name; $('ptitle').textContent = t; $('pbody').replaceChildren(); $('pbody').scrollTop = 0
    refresh = build($('pbody')) || null; refresh?.()
    $('panel').hidden = false; document.body.classList.add('paneled'); G.onPanel(name)
    document.querySelectorAll('#dock button').forEach(x => x.setAttribute('aria-pressed', x.dataset.k === name))
  }
  function close(silent) { if (!current) return; current = refresh = null; $('panel').hidden = true; document.body.classList.remove('paneled'); document.activeElement?.blur?.(); document.querySelectorAll('#dock button').forEach(x => x.setAttribute('aria-pressed', false)); if (!silent) G.onPanel(null); else G.onPanel(null) }
  function clean(v) { document.body.classList.toggle('clean', v); $('showui').hidden = !v }
  function card(...kids) { const c = $('card'); c.replaceChildren(...kids); c.hidden = false; c.querySelector('button')?.focus({ preventScroll: true }) }
  const closeCard = () => { shown = null; $('card').hidden = true; $('card').replaceChildren(); $('view').focus?.() }
  function letter(l) { G.audio.playCue('paper'); card(h('article', { class: 'paper' }, h('h2', {}, l.title), h('p', {}, l.body), h('p', { class: 'by' }, `${l.senderName}\n${when(l.createdAt)}`), h('button', { class: 'gold', type: 'button', onclick: closeCard }, '折好收起'))) }
  function photo(id) {
    const s = G.net.getState(), list = s.album || [], i = list.findIndex(p => p.id === id), p = list[i]; if (!p) return closeCard()
    const again = shown && !$('card').hidden; shown = id; const mine = !G.net.getSession() || p.authorId === s.me.id || s.me.role === 'host', likes = p.likes || [], on = likes.includes(G.net.getSession() ? s.me.id : 'local')
    const who = likes.map(q => q === 'local' || q === s.me.id ? '我' : s.members?.find(m => m.id === q)?.name).filter(Boolean)
    const step = d => list.length > 1 ? h('button', { class: 'plain', type: 'button', onclick: () => photo(list[(i + d + list.length) % list.length].id) }, d < 0 ? '上一张' : '下一张') : null
    const del = mine ? h('button', { class: 'plain', type: 'button', onclick: () => { if (!del.dataset.sure) { del.dataset.sure = 1; del.textContent = '确定取下？'; return } shown = null; closeCard(); run(() => G.net.removePhoto(p.id), '照片取下来了') } }, '取下') : null
    card(h('article', { class: `paper photo view${again ? ' still' : ''}` }, h('img', { src: p.imageData, alt: p.title }), h('h2', {}, p.title), h('p', { class: 'by' }, `${p.authorName}，${when(p.createdAt)}`, who.length ? h('span', {}, `\n${who.join('、')} 送了爱心`) : null),
      h('div', { class: 'row' }, step(-1), step(1), del, h('button', { class: 'heart', type: 'button', 'aria-pressed': on, 'aria-label': '送爱心', onclick: () => run(() => G.net.likePhoto(p.id)) }, icon('heart'), likes.length ? String(likes.length) : '送爱心'), h('button', { class: 'gold', type: 'button', onclick: closeCard }, '看好了'))))
  }
  function gift(g) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 92 92'); s.setAttribute('class', 'pic'); s.innerHTML = GIFT_ART[g.giftType] || GIFT_ART.card; card(h('article', { class: 'paper' }, s, h('h2', { style: 'text-align:center' }, g.title), h('p', {}, g.message), h('p', { class: 'by' }, g.senderName), h('button', { class: 'gold', type: 'button', onclick: closeCard }, '好好收下'))) }

  // 底栏
  const dock = [['deco', '布置'], ['magic', '魔法'], ['wear', '衣装'], ['album', '留影', 'photo'], ['friends', '好友', 'friend'], ['settings', '设置', 'set']]
  $('dock').append(...dock.map(([k, n, ic]) => h('button', { type: 'button', 'data-k': k, onclick: () => k === 'deco' ? G.decorate(true) : open(k) }, icon(ic || k), h('span', {}, n))))
  document.querySelectorAll('#dock button').forEach((b, i) => { b.dataset.k = dock[i][0] })
  $('pclose').append(icon('x')); $('pclose').onclick = () => close(); $('tjump').append(icon('jump')); $('tmagic').append(icon('magic')); $('tsnow').append(icon('ball')); $('tsnow').onclick = () => G.throwBall()
  $('card').addEventListener('click', e => { if (e.target === $('card')) closeCard() }); $('showui').onclick = () => clean(false)
  $('quest').onclick = () => { const l = $('questlist'); l.hidden = !l.hidden; $('quest').setAttribute('aria-expanded', !l.hidden) }; $('who').onclick = () => open('friends')

  // 布置栏
  const cat = $('catalog')
  CATALOG.forEach(([k, n]) => cat.append(h('button', { type: 'button', 'data-t': k, onclick: () => G.chooseItem(k) }, n)))
  const mark = k => [...cat.children].forEach((b, i) => { const on = CATALOG[i][0] === k; b.setAttribute('aria-pressed', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }) })
  const bPlace = h('button', { class: 'gold', type: 'button', onclick: () => G.placeNow() }, '放在这里'), bTake = h('button', { class: 'chip', type: 'button', onclick: () => G.takeNear() }, '收起')
  $('decobtns').append(bPlace, h('button', { class: 'chip', type: 'button', onclick: () => G.rotateItem(1) }, '转一转'), bTake, h('span', { class: 'grow' }), h('button', { class: 'chip', type: 'button', onclick: () => G.decorate(false) }, '布置好了'))
  // 横向滚轮
  cat.addEventListener('wheel', e => { cat.scrollLeft += e.deltaY; e.preventDefault() }, { passive: false })

  // 摇杆
  const st = $('stick'), kn = st.firstElementChild; let sid = null
  const mv = e => { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - 62) / 46, y = (e.clientY - r.top - 62) / 46; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l } G.player.stick.x = x; G.player.stick.y = -y; kn.style.transform = `translate(${x * 40}px,${y * 40}px)` }
  st.addEventListener('pointerdown', e => { sid = e.pointerId; st.setPointerCapture(sid); mv(e) }); st.addEventListener('pointermove', e => { if (e.pointerId === sid) mv(e) })
  const end = e => { if (e.pointerId !== sid) return; sid = null; G.player.stick.x = G.player.stick.y = 0; kn.style.transform = '' }; st.addEventListener('pointerup', end); st.addEventListener('pointercancel', end)
  $('tjump').onclick = () => G.jump(); $('tmagic').onclick = () => G.castMine()

  let promptAct = null
  $('prompt').onclick = () => promptAct?.()
  return {
    toast, open, close, clean, card, closeCard, letter, gift, photo, mark, h,
    get current() { return current }, get cardOpen() { return !$('card').hidden },
    chat(m) { if (current === 'friends') panels.friends.chat?.(m); else if (m.senderId !== G.net.getState().me?.id) toast(`${m.senderName}：${m.text}`) },
    refresh() { refresh?.(); if (shown && !$('card').hidden) photo(shown); const n = G.net.isConnected?.() ? G.net.getOnlineCount() : 0, w = $('who'), pend = (G.net.getState().pending || []).length; w.hidden = !G.net.getSession(); w.textContent = G.net.isReconnecting() ? '正在重新连接' : pend ? `${pend} 位朋友在敲门` : `${n} 人在小屋` },
    prompt(t, act) { const p = $('prompt'); promptAct = act; if (!t) { p.hidden = true; return } if (p.lastElementChild.textContent !== t) p.lastElementChild.textContent = t; p.hidden = false },
    act() { promptAct?.() },
    // 第一次来的人在电脑上先看到整张心愿单，打开面板或完成第一件后收起
    showQuests(v) { $('questlist').hidden = !v; $('quest').setAttribute('aria-expanded', v) },
    quests(list, done) { const n = list.find(q => !done.has(q[0])); $('questnow').textContent = n ? n[1] : '今晚的心愿都完成了'; $('questn').textContent = `${done.size}/${list.length}`; $('questlist').replaceChildren(...list.map(q => h('li', { class: done.has(q[0]) ? 'done' : '' }, q[1]))) },
    deco(on) { $('deco').hidden = !on; document.body.classList.toggle('deco', on) },
    decoState({ hint, ok, near }) { if ($('decohint').textContent !== hint) $('decohint').textContent = hint; bPlace.disabled = !ok; bTake.hidden = !near; if (near && bTake.textContent !== `收起${near}`) bTake.textContent = `收起${near}` }
  }
}
