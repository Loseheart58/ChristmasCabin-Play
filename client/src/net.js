import { DEFAULT_PLACED } from './items.js'
import { damp } from './core.js'
import { DEFAULT_OUTFIT } from './avatar.js'

// Multiplayer networking, host approval flow, auto-reconnect, remote avatar sync,
// solo offline persistence fallback, and optional WebRTC peer mesh voice chat.
export function createCabinNet({ audio, world, onStateChange }) {
  const SESSION_KEY = 'lodge.session.v2'
  const LAST_KEY = 'lodge.session.last'
  const SOLO_KEY = 'lodge.soloState.v3'

  const DEFAULT = () => { let o = {}; try { o = JSON.parse(localStorage.getItem('lodge.outfit') || '{}') } catch {} return { ...DEFAULT_OUTFIT, ...o } }

  function loadSoloState() {
    try {
      const raw = localStorage.getItem(SOLO_KEY)
      if (raw) return JSON.parse(raw)
    } catch {}
    return {
      me: { id: 'local', name: '雪夜旅人', role: 'solo', outfit: DEFAULT() },
      room: { name: '雪松小屋', hostId: null, maxMembers: 4 },
      members: [],
      pending: [],
      world: {
        tree: {
          hue: 0,
          mode: 'twinkle',
          ornaments: [
            { id: 'orn_1', text: '愿冬夜温暖常伴', color: '#f3c15f', x: -1.32, y: 1.54, z: 1.82, authorName: '雪松小屋' },
            { id: 'orn_2', text: '平安喜乐', color: '#d43a49', x: -2.42, y: 1.38, z: 2.34, authorName: '雪松小屋' }
          ]
        },
        fire: { lit: false, intensity: 1.0 },
        music: { playing: true, track: 0, volume: 0.7 },
        decor: { placed: DEFAULT_PLACED.map(p => ({ ...p })) }
      },
      gifts: [
        {
          id: 'gift_welcome',
          title: '来自雪松小屋的第一份礼物',
          boxColor: '#a61e32',
          ribbonColor: '#f0c46c',
          giftType: 'card',
          message: '愿你每个寒冷的冬夜，都有灯火可归，有朋友相伴。开启多人小屋后，还可以给指定朋友留下仅 TA 可见的私密礼物。',
          senderId: 'system',
          senderName: '雪松小屋',
          recipientId: null,
          recipientName: '所有人',
          isPrivate: false,
          locked: false,
          claimed: false,
          canClaim: true,
          createdAt: Date.now()
        }
      ],
      letters: [
        {
          id: 'letter_welcome',
          title: '冬夜来信 · 欢迎回家',
          body: '推开门的时候，雪花正好落在门廊上。壁炉已经生好火，茶几上的热可可还在冒气。\n\n开启多人小屋后，你可以把定向信件投进红邮筒，非收件人无法读取私密信件。',
          senderId: 'system',
          senderName: '小屋守夜人',
          recipientId: null,
          recipientName: '小屋的每一位朋友',
          isPrivate: false,
          createdAt: Date.now()
        }
      ],
      album: [],
      chat: [],
      scores: { snowball: [], chime: [] }
    }
  }

  let session = null
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') } catch {}

  let state = loadSoloState()
  let connected = false
  let reconnecting = false
  let ws = null
  let reconnectTimer = null
  let reconnectDelay = 900
  let poseAccum = 0

  // Remote avatars: memberId -> { avatar, info, target, cur, voice }
  const remotes = new Map()

  // WebRTC Peer Mesh Voice Chat (up to 4 friends)
  let localStream = null
  let voiceEnabled = false
  const peers = new Map() // memberId -> { pc, audioEl }

  function saveSolo() {
    if (session?.token) return
    // 浏览器给单机存档的空间有限，满了就从最旧的照片开始让位，其他内容不丢
    const album = [...(state.album || [])]
    for (;;) {
      try { localStorage.setItem(SOLO_KEY, JSON.stringify({ ...state, album })); break } catch { if (!album.length) break; album.pop() }
    }
    if (album.length < (state.album || []).length) { state.album = album; world.showToast('浏览器的存储空间满了，最旧的照片已移除'); applyWorldToScene() }
  }

  function saveSession(next) {
    session = next
    try {
      if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next))
      else localStorage.removeItem(SESSION_KEY)
    } catch {}
  }

  function applyWorldToScene() {
    const w = state.world
    if (!w) return
    world.applyTreeVisuals(w.tree?.hue || 0, w.tree?.mode || 'twinkle')
    world.applyFireVisuals(!!w.fire?.lit, w.fire?.intensity || 1)
    if (audio && w.music) audio.setMusicState({ playing: !!w.music.playing, track: w.music.track || 0, volume: w.music.volume ?? 0.7 })
    world.applyDecor(w.decor?.placed || [], w.tree?.ornaments || [], state.gifts || [], state.album || [])
  }

  function syncRemotePresence(list = []) {
    const myId = state.me?.id
    const seen = new Set()
    for (const p of list) {
      if (!p || p.id === myId) continue
      seen.add(p.id)
      upsertRemote(p)
    }
    for (const [id, r] of remotes) {
      if (!seen.has(id)) {
        r.avatar.dispose()
        remotes.delete(id)
        closePeer(id)
      }
    }
  }

  function upsertRemote(p) {
    let r = remotes.get(p.id)
    const pose = p.pose || { x: 12, y: 0, z: 2, yaw: 0, pitch: 0, state: 'idle', emote: '', prop: '' }
    if (!r) {
      const avatar = world.makeAvatar(p.outfit || DEFAULT_OUTFIT, p.name || '朋友')
      avatar.root.position.set(pose.x, pose.y, pose.z)
      avatar.root.rotation.y = pose.yaw
      r = {
        avatar,
        info: p,
        target: { ...pose },
        cur: { ...pose },
        voice: !!p.voice
      }
      remotes.set(p.id, r)
    } else {
      r.info = { ...r.info, ...p }
      if (p.outfit) r.avatar.applyOutfit(p.outfit)
      if (p.name) r.avatar.setName(p.name, !!p.voice)
      if (p.pose) r.target = { ...r.target, ...p.pose }
      if (typeof p.voice === 'boolean') {
        r.voice = p.voice
        r.avatar.setName(r.info.name, r.voice)
      }
    }
  }

  async function api(url, method = 'GET', body = null, extraHeaders = {}) {
    const headers = { ...extraHeaders }
    if (session?.token) headers.Authorization = 'Bearer ' + session.token
    if (body !== null) headers['Content-Type'] = 'application/json'
    const res = await fetch(url, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined
    })
    let data = {}
    try { data = await res.json() } catch {}
    if (!res.ok) {
      const err = new Error(data.error || `HTTP ${res.status}`)
      err.status = res.status
      err.code = data.error
      throw err
    }
    return data
  }

  function connectWs() {
    if (!session?.token) return
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return
    clearTimeout(reconnectTimer)
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${proto}//${location.host}/ws?token=${encodeURIComponent(session.token)}`
    ws = new WebSocket(url)

    ws.onopen = () => {
      connected = true
      reconnecting = false
      reconnectDelay = 900
      world.showToast(`已连接多人小屋 · ${state.room?.name || '雪松小屋'}`)
      onStateChange?.()
    }

    ws.onmessage = ev => {
      let msg
      try { msg = JSON.parse(ev.data) } catch { return }
      handleWsMessage(msg)
    }

    ws.onclose = ev => {
      connected = false
      if (ev.code === 4003) {
        saveSession(null)
        world.showToast('当前会话已失效，已切回本机模式')
        syncRemotePresence([])
        onStateChange?.()
        return
      }
      if (session?.token) {
        reconnecting = true
        onStateChange?.()
        reconnectTimer = setTimeout(() => {
          reconnectDelay = Math.min(8000, Math.round(reconnectDelay * 1.5))
          connectWs()
        }, reconnectDelay)
      }
    }

    ws.onerror = () => {}
  }

  function handleWsMessage(msg) {
    switch (msg.type) {
      case 'room_snapshot':
        state = msg.state
        applyWorldToScene()
        syncRemotePresence(msg.presence || [])
        if (voiceEnabled) {
          wsSend({ type: 'voice_state', enabled: true })
          for (const id of remotes.keys()) initiatePeerOffer(id)
        }
        onStateChange?.()
        break
      case 'player_joined':
        upsertRemote(msg.player)
        world.showToast(`${msg.player.name} 推门走进了雪松小屋`)
        audio?.playCue('notify')
        if (voiceEnabled) { closePeer(msg.player.id); initiatePeerOffer(msg.player.id) }
        onStateChange?.()
        break
      case 'player_left': {
        const r = remotes.get(msg.id)
        if (r) {
          world.showToast(`${r.info.name} 暂时离开了小屋`)
          r.avatar.dispose()
          remotes.delete(msg.id)
        }
        closePeer(msg.id)
        onStateChange?.()
        break
      }
      case 'player_pose': {
        const r = remotes.get(msg.id)
        if (r && msg.pose) r.target = { ...r.target, ...msg.pose }
        break
      }
      case 'member_updated': {
        const m = msg.member
        if (!m) break
        const idx = state.members.findIndex(x => x.id === m.id)
        if (idx >= 0) state.members[idx] = m
        if (state.me?.id === m.id) state.me = m
        const r = remotes.get(m.id)
        if (r) {
          r.info = { ...r.info, ...m }
          r.avatar.applyOutfit(m.outfit)
          r.avatar.setName(m.name, r.voice)
        }
        onStateChange?.()
        break
      }
      case 'pending_update':
        state.pending = msg.pending || []
        if (state.pending.length > 0) {
          world.showToast(`有 ${state.pending.length} 位新朋友在门外敲门，请打开「多人小屋」审批`)
          audio?.playCue('notify')
        }
        onStateChange?.()
        break
      case 'world_update':
        if (state.world && msg.key) {
          state.world[msg.key] = msg.value
          applyWorldToScene()
          onStateChange?.()
        }
        break
      case 'gift_added':
        state.gifts = [msg.gift, ...(state.gifts || []).filter(g => g.id !== msg.gift.id)]
        world.showToast(`${msg.gift.senderName} 在圣诞树下放了一件新礼物`)
        applyWorldToScene()
        audio?.playCue('notify')
        onStateChange?.()
        break
      case 'gift_updated':
        state.gifts = (state.gifts || []).map(g => g.id === msg.gift.id ? msg.gift : g)
        applyWorldToScene()
        onStateChange?.()
        break
      case 'letter_added':
        state.letters = [msg.letter, ...(state.letters || []).filter(l => l.id !== msg.letter.id)]
        world.showToast(`红邮筒收到来自 ${msg.letter.senderName} 的冬夜来信`)
        audio?.playCue('notify')
        onStateChange?.()
        break
      case 'album_added':
        state.album = [msg.photo, ...(state.album || []).filter(p => p.id !== msg.photo.id)].slice(0, 24)
        applyWorldToScene()
        world.showToast(`${msg.photo.authorName} 往圣诞树上挂了一张照片`)
        onStateChange?.()
        break
      case 'album_updated':
        state.album = (state.album || []).map(p => p.id === msg.photo.id ? msg.photo : p)
        if (msg.liked) world.photoHeart?.(msg.photo.id)
        onStateChange?.()
        break
      case 'album_removed':
        state.album = (state.album || []).filter(p => p.id !== msg.id)
        applyWorldToScene()
        onStateChange?.()
        break
      case 'lantern':
        world.lantern?.(msg)
        break
      case 'social_ask':
      case 'social_start':
      case 'social_end':
      case 'social_declined':
        world.social?.(msg)
        break
      case 'chat_message':
        state.chat = [...(state.chat || []), msg.message].slice(-120)
        onStateChange?.('chat', msg.message)
        break
      case 'scores_update':
        state.scores = msg.scores
        onStateChange?.()
        break
      case 'magic_cast':
        if (msg.by !== state.me?.id) {
          world.castSpell(msg.spell, msg.at)
          audio?.playCue('magic')
          const r = remotes.get(msg.by)
          r?.avatar.triggerEmote('magic_cast', 1.8)
        }
        break
      case 'snowball_throw':
        world.snowball?.(msg.from, msg.vel, msg.by, msg.name)
        break
      case 'chime_note':
        audio?.playChimeNote(msg.note)
        break
      case 'voice_state': {
        const r = remotes.get(msg.id)
        if (r) {
          r.voice = !!msg.enabled
          r.avatar.setName(r.info.name, r.voice)
        }
        onStateChange?.()
        break
      }
      case 'rtc_offer':
        handleRtcOffer(msg.from, msg.payload)
        break
      case 'rtc_answer':
        handleRtcAnswer(msg.from, msg.payload)
        break
      case 'rtc_ice':
        handleRtcIce(msg.from, msg.payload)
        break
      default:
        break
    }
  }

  function wsSend(obj) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(obj))
    }
  }

  // WebRTC 语音网格。任何一方后开麦都会重新协商；两边同时发起时由 id 较小的一方让步
  function ensurePeer(peerId) {
    let entry = peers.get(peerId)
    if (entry) return entry
    const pc = new RTCPeerConnection({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.miwifi.com:3478', 'stun:stun.l.google.com:19302'] }] })
    const audioEl = document.createElement('audio')
    audioEl.autoplay = true
    entry = { pc, audioEl, making: false, ignore: false, ice: [] }
    pc.onicecandidate = e => { if (e.candidate) wsSend({ type: 'rtc_ice', to: peerId, payload: e.candidate }) }
    pc.ontrack = e => {
      audioEl.srcObject = e.streams[0] || new MediaStream([e.track])
      audioEl.play().catch(() => {})
    }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && voiceEnabled) { closePeer(peerId); initiatePeerOffer(peerId) } }
    peers.set(peerId, entry)
    return entry
  }

  function attachMic(pc) {
    if (!localStream) return
    const sending = pc.getSenders().map(s => s.track)
    for (const track of localStream.getTracks()) if (!sending.includes(track)) pc.addTrack(track, localStream)
  }

  function closePeer(peerId) {
    const entry = peers.get(peerId)
    if (!entry) return
    try { entry.pc.close() } catch {}
    entry.audioEl.srcObject = null
    peers.delete(peerId)
  }

  async function initiatePeerOffer(peerId) {
    if (typeof RTCPeerConnection === 'undefined') return
    const entry = ensurePeer(peerId)
    attachMic(entry.pc)
    try {
      entry.making = true
      await entry.pc.setLocalDescription()
      wsSend({ type: 'rtc_offer', to: peerId, payload: entry.pc.localDescription })
    } catch {} finally { entry.making = false }
  }

  async function handleRtcOffer(fromId, offer) {
    if (typeof RTCPeerConnection === 'undefined') return
    const entry = ensurePeer(fromId), { pc } = entry
    const collision = entry.making || pc.signalingState !== 'stable', polite = (state.me?.id || '') < fromId
    entry.ignore = collision && !polite
    if (entry.ignore) return
    try {
      await pc.setRemoteDescription(offer) // 冲突时浏览器会自动回滚本地 offer
      attachMic(pc)
      await flushIce(entry)
      await pc.setLocalDescription()
      wsSend({ type: 'rtc_answer', to: fromId, payload: pc.localDescription })
      // 回滚掉的 offer 里如果带着麦克风，应答里装不下时再补一次协商
      if (localStream && collision && pc.getTransceivers().some(t => t.sender.track && !/send/.test(t.currentDirection || ''))) initiatePeerOffer(fromId)
    } catch {}
  }

  async function flushIce(entry) {
    for (const c of entry.ice.splice(0)) try { await entry.pc.addIceCandidate(c) } catch {}
  }

  async function handleRtcAnswer(fromId, answer) {
    const entry = peers.get(fromId)
    if (!entry) return
    try { await entry.pc.setRemoteDescription(answer); await flushIce(entry) } catch {}
  }

  async function handleRtcIce(fromId, candidate) {
    const entry = peers.get(fromId)
    if (!entry || entry.ignore) return
    if (!entry.pc.remoteDescription) { entry.ice.push(candidate); return }
    try { await entry.pc.addIceCandidate(candidate) } catch {}
  }

  async function toggleVoice() {
    if (!connected) {
      world.showToast('先开一间小屋，或到朋友的小屋做客，再开语音')
      return false
    }
    if (voiceEnabled) {
      voiceEnabled = false
      if (localStream) {
        for (const t of localStream.getTracks()) t.stop()
        localStream = null
      }
      // 只撤掉自己的麦克风，连接保留，仍能听见别人
      for (const [id, { pc }] of peers) { for (const s of pc.getSenders()) if (s.track) pc.removeTrack(s); initiatePeerOffer(id) }
      wsSend({ type: 'voice_state', enabled: false })
      world.showToast('已关闭语音麦克风')
      onStateChange?.()
      return false
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === 'undefined') {
      world.showToast('这个网址不能用麦克风，浏览器只允许 https 或本机地址。可以先用文字聊天')
      return false
    }
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
      voiceEnabled = true
      wsSend({ type: 'voice_state', enabled: true })
      for (const id of remotes.keys()) initiatePeerOffer(id)
      world.showToast('语音通话已开启')
      onStateChange?.()
      return true
    } catch {
      world.showToast('未获得麦克风权限，可继续使用文字聊天')
      return false
    }
  }

  // Public Room & World Actions (transparently work in Online OR Solo mode!)
  async function getStatus() {
    try { return await api('/api/status') } catch { return { hasRoom: false, offline: true } }
  }

  async function createRoom(hostName, roomName) {
    const res = await api('/api/room/create', 'POST', { hostName, roomName, outfit: state.me.outfit })
    saveSession({ token: res.token, memberId: res.member.id, role: 'host' })
    state = res.state
    applyWorldToScene()
    connectWs()
    onStateChange?.()
    return res
  }

  async function requestJoin(name, inviteCode) {
    return api('/api/room/join', 'POST', { name, inviteCode, outfit: state.me.outfit })
  }

  async function pollJoin(requestId, pollSecret) {
    const res = await api(`/api/room/join/${encodeURIComponent(requestId)}`, 'GET', null, { 'X-Poll-Secret': pollSecret })
    if (res.status === 'approved' && res.token) {
      saveSession({ token: res.token, memberId: res.member.id, role: 'member' })
      const snap = await api('/api/room/state')
      state = snap.state
      applyWorldToScene()
      syncRemotePresence(snap.presence || [])
      connectWs()
      onStateChange?.()
    }
    return res
  }

  async function approveJoin(requestId) { return api('/api/room/approve', 'POST', { requestId }) }
  async function rejectJoin(requestId) { return api('/api/room/reject', 'POST', { requestId }) }
  async function rotateInviteCode() {
    const res = await api('/api/room/invite/rotate', 'POST', {})
    if (state.room) state.room.inviteCode = res.inviteCode
    onStateChange?.()
    return res
  }
  async function kickMember(memberId) { return api('/api/room/kick', 'POST', { memberId }) }

  function lastSession() {
    try { return JSON.parse(localStorage.getItem(LAST_KEY) || 'null') } catch { return null }
  }

  // 离开只是暂时出门，凭证留在本机，随时能回来
  async function rejoinLast() {
    const last = lastSession()
    if (!last?.token) return false
    session = last
    try {
      const snap = await api('/api/room/state')
      saveSession(last)
      state = snap.state
      applyWorldToScene()
      connectWs()
      onStateChange?.()
      return true
    } catch (e) {
      session = null
      if (e.status === 401) try { localStorage.removeItem(LAST_KEY) } catch {}
      return false
    }
  }

  // 房主换了端口或清了浏览器数据时，用服务端终端里打印的房主链接找回身份
  async function reclaimHost(key) {
    const res = await api('/api/room/reclaim', 'POST', { key })
    saveSession({ token: res.token, memberId: res.member.id, role: 'host' })
    state = res.state
    applyWorldToScene()
    connectWs()
    onStateChange?.()
    return res
  }

  function leaveRoom() {
    if (voiceEnabled) toggleVoice()
    if (session) try { localStorage.setItem(LAST_KEY, JSON.stringify(session)) } catch {}
    saveSession(null)
    if (ws) { ws.close(1000, 'left'); ws = null }
    connected = false
    reconnecting = false
    syncRemotePresence([])
    state = loadSoloState()
    applyWorldToScene()
    onStateChange?.()
  }

  async function updateProfile(patch) {
    if (patch.outfit) {
      state.me.outfit = { ...state.me.outfit, ...patch.outfit }
      try { localStorage.setItem('lodge.outfit', JSON.stringify(state.me.outfit)) } catch {}
    }
    if (patch.name) state.me.name = patch.name
    if (session?.token) {
      await api('/api/profile', 'PATCH', patch)
    } else {
      saveSolo()
    }
    onStateChange?.()
  }

  async function updateTree(patch) {
    state.world.tree = { ...state.world.tree, ...patch }
    applyWorldToScene()
    if (session?.token) await api('/api/world/tree', 'POST', patch)
    else saveSolo()
    onStateChange?.()
  }

  async function addOrnament(orn) {
    if (session?.token) {
      const r = await api('/api/tree/ornaments', 'POST', orn)
      state.world.tree.ornaments = r.ornaments
    } else {
      state.world.tree.ornaments.push({ id: 'orn_' + Date.now(), authorName: state.me.name, ...orn })
      saveSolo()
    }
    applyWorldToScene()
    onStateChange?.()
  }

  async function updateFire(patch) {
    state.world.fire = { ...state.world.fire, ...patch }
    applyWorldToScene()
    if (session?.token) await api('/api/world/fire', 'POST', patch)
    else saveSolo()
    onStateChange?.()
  }

  async function updateMusic(patch) {
    state.world.music = { ...state.world.music, ...patch }
    applyWorldToScene()
    if (session?.token) await api('/api/world/music', 'POST', patch)
    else saveSolo()
    onStateChange?.()
  }

  // 摆放、挪动、收起装饰。联机时只发单件变化，多人同时布置不会互相覆盖
  async function placeItem(item) {
    if (session?.token) {
      const r = await api('/api/decor', 'POST', { place: item })
      state.world.decor = r.decor
    } else {
      const list = state.world.decor.placed ||= []
      const i = list.findIndex(p => p.id === item.id)
      if (i >= 0) list[i] = item
      else list.push({ ...item, id: item.id || 'dec_' + Date.now().toString(36) + Math.floor(Math.random() * 1e4) })
      saveSolo()
    }
    applyWorldToScene()
    onStateChange?.('decor')
  }

  async function removeItem(id) {
    if (session?.token) {
      const r = await api('/api/decor', 'POST', { remove: id })
      state.world.decor = r.decor
    } else {
      state.world.decor.placed = (state.world.decor.placed || []).filter(p => p.id !== id)
      saveSolo()
    }
    applyWorldToScene()
    onStateChange?.('decor')
  }

  async function createGift(payload) {
    if (session?.token) {
      const r = await api('/api/gifts', 'POST', payload)
      return r.gift
    }
    const g = {
      id: 'gift_' + Date.now(),
      title: payload.title || '圣诞礼物',
      boxColor: payload.boxColor || '#a61e32',
      ribbonColor: payload.ribbonColor || '#f0c46c',
      giftType: payload.giftType || 'card',
      message: payload.message,
      senderId: 'local',
      senderName: state.me.name,
      recipientId: null,
      recipientName: '所有人',
      isPrivate: false,
      locked: false,
      claimed: false,
      canClaim: true,
      createdAt: Date.now()
    }
    state.gifts.unshift(g)
    applyWorldToScene()
    saveSolo()
    onStateChange?.()
    return g
  }

  async function claimGift(id) {
    if (session?.token) {
      const r = await api(`/api/gifts/${encodeURIComponent(id)}/claim`, 'POST', {})
      state.gifts = state.gifts.map(g => g.id === id ? r.gift : g)
      applyWorldToScene()
      onStateChange?.()
      return r.gift
    }
    const g = state.gifts.find(x => x.id === id)
    if (!g) throw new Error('gift_not_found')
    if (g.claimed) throw new Error('already_claimed')
    g.claimed = true
    g.canClaim = false
    applyWorldToScene()
    saveSolo()
    onStateChange?.()
    return g
  }

  async function createLetter(payload) {
    if (session?.token) {
      const r = await api('/api/letters', 'POST', payload)
      return r.letter
    }
    const l = {
      id: 'let_' + Date.now(),
      title: payload.title || '冬夜来信',
      body: payload.body,
      senderId: 'local',
      senderName: state.me.name,
      recipientId: null,
      recipientName: '小屋的每一位朋友',
      isPrivate: false,
      createdAt: Date.now()
    }
    state.letters.unshift(l)
    saveSolo()
    onStateChange?.()
    return l
  }

  async function addAlbumPhoto(payload) {
    if (session?.token) {
      const r = await api('/api/album', 'POST', payload)
      return r.photo
    }
    const p = { id: 'pho_' + Date.now(), authorName: state.me.name, createdAt: Date.now(), ...payload }
    state.album.unshift(p)
    state.album = state.album.slice(0, 24)
    applyWorldToScene()
    saveSolo()
    onStateChange?.()
    return p
  }

  async function likePhoto(id) {
    if (session?.token) return (await api(`/api/album/${encodeURIComponent(id)}/like`, 'POST', {})).photo
    const p = (state.album || []).find(q => q.id === id)
    if (!p) return null
    const liked = !(p.likes || []).includes('local')
    p.likes = liked ? ['local'] : []
    if (liked) world.photoHeart?.(id)
    saveSolo()
    onStateChange?.()
    return p
  }

  async function removePhoto(id) {
    if (session?.token) return api(`/api/album/${encodeURIComponent(id)}`, 'DELETE')
    state.album = (state.album || []).filter(p => p.id !== id)
    applyWorldToScene()
    saveSolo()
    onStateChange?.()
  }

  async function sendChat(text, recipientId = null, kind = 'chat') {
    if (session?.token) {
      return api('/api/chat', 'POST', { text, recipientId, kind })
    }
    const msg = {
      id: 'msg_' + Date.now(),
      senderId: 'local',
      senderName: state.me.name,
      recipientId: null,
      recipientName: null,
      isPrivate: false,
      text,
      kind,
      createdAt: Date.now()
    }
    state.chat.push(msg)
    saveSolo()
    onStateChange?.('chat', msg)
    return { message: msg }
  }

  async function recordScore(game, score) {
    if (session?.token) {
      const r = await api('/api/scores', 'POST', { game, score })
      state.scores = r.scores
      onStateChange?.()
      return r.scores
    }
    const list = state.scores[game] || []
    const cur = list.find(r => r.memberId === 'local')
    if (cur) cur.score = Math.max(cur.score, score)
    else list.push({ memberId: 'local', name: state.me.name, score, at: Date.now() })
    list.sort((a, b) => b.score - a.score)
    state.scores[game] = list
    saveSolo()
    onStateChange?.()
    return state.scores
  }

  function sendPose(pose) {
    wsSend({ type: 'pose', pose })
  }
  function sendMagic(spell, at) {
    wsSend({ type: 'magic_cast', spell, at })
  }
  function sendSnowball(from, vel) {
    wsSend({ type: 'snowball_throw', from, vel })
  }
  function sendChime(note) {
    wsSend({ type: 'chime_note', note })
  }

  function update(dt) {
    // Interpolate all remote player avatars smoothly
    const hideLabels = document.body.classList.contains('clean')
    for (const r of remotes.values()) {
      r.cur.x = damp(r.cur.x, r.target.x, 12, dt)
      r.cur.y = damp(r.cur.y, r.target.y, 14, dt)
      r.cur.z = damp(r.cur.z, r.target.z, 12, dt)
      // Shortest angular interpolation for yaw
      let dyaw = ((r.target.yaw - r.cur.yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      r.cur.yaw += dyaw * Math.min(1, dt * 12)
      r.cur.pitch = damp(r.cur.pitch, r.target.pitch || 0, 12, dt)

      r.avatar.root.position.set(r.cur.x, r.cur.y, r.cur.z)
      r.avatar.root.rotation.y = r.cur.yaw
      r.avatar.update(dt, {
        state: r.target.state || 'idle',
        lookPitch: r.cur.pitch,
        emote: r.target.emote || '',
        prop: r.target.prop || ''
      })
      const sp = r.avatar.getNameSprite()
      if (sp) sp.visible = !hideLabels
    }

    // Throttle outgoing pose updates to ~15 Hz when connected
    if (connected) {
      poseAccum += dt
      if (poseAccum >= 0.066) {
        poseAccum = 0
        const p = world.getPose()
        sendPose({
          x: Number(p.x.toFixed(3)),
          y: Number(p.y.toFixed(3)),
          z: Number(p.z.toFixed(3)),
          yaw: Number(p.yaw.toFixed(3)),
          pitch: Number(p.pitch.toFixed(3)),
          state: p.state,
          emote: p.emote || '',
          prop: ''
        })
      }
    }
  }

  // Initial sync: apply solo visuals immediately, then auto-reconnect if we have a saved session
  applyWorldToScene()
  if (session?.token) connectWs()

  return {
    getState: () => state,
    getSession: () => session,
    isConnected: () => connected,
    isReconnecting: () => reconnecting,
    onlineIds: () => [...remotes.keys()],
    getOnlineCount: () => (connected ? remotes.size + 1 : 1),
    isVoiceEnabled: () => voiceEnabled,
    getStatus,
    createRoom,
    requestJoin,
    pollJoin,
    approveJoin,
    rejectJoin,
    rotateInviteCode,
    kickMember,
    leaveRoom,
    updateProfile,
    updateTree,
    addOrnament,
    updateFire,
    updateMusic,
    placeItem,
    removeItem,
    rejoinLast,
    hasLast: () => !!lastSession(),
    reclaimHost,
    remoteAvatars: () => [...remotes.values()].map(r => r.avatar),
    remotePositions: () => [...remotes.values()].map(r => r.cur),
    createGift,
    claimGift,
    createLetter,
    addAlbumPhoto,
    likePhoto,
    removePhoto,
    remotes: () => [...remotes].map(([id, r]) => ({ id, name: r.info.name, avatar: r.avatar, cur: r.cur, emote: r.target.emote || '' })),
    sendLantern: (text, at) => wsSend({ type: 'lantern', text, at }),
    askSocial: (kind, to, text) => wsSend({ type: 'social_ask', kind, to, text }),
    replySocial: (to, ok) => wsSend({ type: 'social_reply', to, ok }),
    endSocial: () => wsSend({ type: 'social_end' }),
    sendChat,
    recordScore,
    sendMagic,
    sendSnowball,
    sendChime,
    toggleVoice,
    update
  }
}
