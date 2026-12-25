'use strict'
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_OUTFIT = Object.freeze({
  coat: '#b52538',
  scarf: '#f3dec0',
  hat: 'beanie',
  hairStyle: 'wavy',
  hairColor: '#3a241b'
})

const VALID_HATS = new Set(['beanie', 'santa', 'antlers', 'earmuffs', 'none'])
const VALID_HAIR_STYLES = new Set(['wavy', 'bob', 'fringe', 'tied', 'short', 'curls', 'dark', 'beard'])
const VALID_TREE_MODES = new Set(['twinkle', 'breath', 'wave', 'steady'])
const VALID_PILLOW_THEMES = new Set(['classic', 'nordic', 'velvet', 'pine'])
const VALID_WREATH_RIBBONS = new Set(['wine', 'gold', 'ice', 'pine'])
const VALID_ITEMS = new Set(['deer', 'crystal', 'snowman', 'minitree', 'nutcracker', 'poinsettia', 'globe', 'ginger', 'candles', 'lantern', 'candelabra', 'box'])
const MAX_PLACED = 60
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/

function uid(prefix = 'id') {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`
}

function secretToken() {
  return crypto.randomBytes(24).toString('base64url')
}

function generateInviteCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const bytes = crypto.randomBytes(6)
  let code = ''
  for (let i = 0; i < 6; i++) code += alphabet[bytes[i] % alphabet.length]
  return `CEDAR-${code}`
}

function cleanText(value, maxLen = 200) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen)
}

function cleanMultiline(value, maxLen = 800) {
  return String(value ?? '').replace(/\r\n/g, '\n').trim().slice(0, maxLen)
}

function sanitizeOutfit(input, fallback = DEFAULT_OUTFIT) {
  const src = input && typeof input === 'object' ? input : {}
  const base = fallback || DEFAULT_OUTFIT
  return {
    coat: HEX_COLOR.test(src.coat) ? src.coat : base.coat,
    scarf: HEX_COLOR.test(src.scarf) ? src.scarf : base.scarf,
    hat: VALID_HATS.has(src.hat) ? src.hat : base.hat,
    hairStyle: VALID_HAIR_STYLES.has(src.hairStyle) ? src.hairStyle : base.hairStyle,
    hairColor: HEX_COLOR.test(src.hairColor) ? src.hairColor : base.hairColor
  }
}

// 与 client/src/items.js 的 DEFAULT_PLACED 保持一致
const DEFAULT_PLACED = Object.freeze([
  { id: 'd1', t: 'deer', x: 7.2, y: 0, z: 6.4, r: 0.9 }, { id: 'd2', t: 'deer', x: 8.9, y: 0, z: 5.0, r: -0.4 },
  { id: 'd3', t: 'snowman', x: 15.4, y: 0.33, z: -4.9, r: -1.2 }, { id: 'd4', t: 'globe', x: 25.12, y: 0.942, z: 0.2, r: 0 },
  { id: 'd5', t: 'nutcracker', x: 27.0, y: 0.5, z: 1.72, r: -1.4 }, { id: 'd6', t: 'poinsettia', x: 19.75, y: 0.5, z: 1.35, r: 0 },
  { id: 'd7', t: 'crystal', x: 11.0, y: 0, z: -5.4, r: 0.4 }, { id: 'd8', t: 'ginger', x: 24.65, y: 0.942, z: 0.12, r: 0.6 }
])

function sanitizePlaced(p) {
  if (!p || typeof p !== 'object' || !VALID_ITEMS.has(p.t)) return null
  const num = (v, lo, hi) => (Number.isFinite(v) ? Math.round(Math.max(lo, Math.min(hi, v)) * 1000) / 1000 : null)
  const x = num(p.x, -45, 45), y = num(p.y, -1, 12), z = num(p.z, -45, 45), r = num(p.r, -100, 100)
  if (x === null || y === null || z === null) return null
  return { t: p.t, x, y, z, r: r ?? 0 }
}

function createDefaultState() {
  const now = Date.now()
  return {
    version: 2,
    room: {
      name: '雪松小屋',
      hostId: null,
      inviteCode: null,
      maxMembers: 4,
      createdAt: null
    },
    members: {},
    pending: {},
    world: {
      tree: {
        hue: 0,
        mode: 'twinkle',
        ornaments: [
          { id: 'orn_seed_1', text: '愿冬夜温暖常伴', color: '#f3c15f', x: -1.32, y: 1.54, z: 1.82, authorId: 'system', authorName: '雪松小屋', createdAt: now },
          { id: 'orn_seed_2', text: '平安喜乐', color: '#d43a49', x: -2.42, y: 1.38, z: 2.34, authorId: 'system', authorName: '雪松小屋', createdAt: now }
        ]
      },
      fire: {
        lit: true,
        intensity: 1.0
      },
      music: {
        playing: false,
        track: 0,
        volume: 0.72
      },
      decor: {
        snowGlobe: true,
        gingerbread: true,
        miniTree: true,
        extraLanterns: true,
        pillowTheme: 'classic',
        wreathRibbon: 'wine',
        stockingNames: ['松果', '雪花', '星光', '暖炉'],
        placed: DEFAULT_PLACED.map(p => ({ ...p }))
      }
    },
    gifts: [
      {
        id: 'gift_welcome',
        title: '来自雪松小屋的第一份礼物',
        boxColor: '#a61e32',
        ribbonColor: '#f0c46c',
        giftType: 'card',
        message: '愿你每个寒冷的冬夜，都有灯火可归，有朋友相伴。你可以留下公开礼物，也可以把秘密礼物只寄给某一位朋友。',
        senderId: 'system',
        senderName: '雪松小屋',
        recipientId: null,
        recipientName: '所有人',
        isPrivate: false,
        claimedBy: [],
        createdAt: now
      }
    ],
    letters: [
      {
        id: 'letter_welcome',
        title: '冬夜来信 · 欢迎回家',
        body: '推开门的时候，雪花正好落在门廊上。壁炉已经生好火，茶几上的热可可还在冒气。\n\n无论你们隔着多少公里，离开后再回到这里，树上的灯、挂上的心愿、写给彼此的信，都会一直留着。',
        senderId: 'system',
        senderName: '小屋守夜人',
        recipientId: null,
        recipientName: '小屋的每一位朋友',
        isPrivate: false,
        createdAt: now
      }
    ],
    album: [],
    chat: [],
    scores: {
      snowball: [],
      chime: []
    }
  }
}

class CabinStore {
  constructor(filePath) {
    this.filePath = filePath || path.join(__dirname, '..', 'work', 'room-state.json')
    this.state = createDefaultState()
    this.load()
  }

  load() {
    try {
      if (!fs.existsSync(this.filePath)) return
      const raw = fs.readFileSync(this.filePath, 'utf8')
      const parsed = JSON.parse(raw)
      if (!parsed || typeof parsed !== 'object') return
      const base = createDefaultState()
      this.state = {
        ...base,
        ...parsed,
        room: { ...base.room, ...(parsed.room || {}) },
        world: {
          tree: { ...base.world.tree, ...(parsed.world?.tree || {}) },
          fire: { ...base.world.fire, ...(parsed.world?.fire || {}) },
          music: { ...base.world.music, ...(parsed.world?.music || {}) },
          decor: { ...base.world.decor, ...(parsed.world?.decor || {}) }
        },
        scores: {
          snowball: Array.isArray(parsed.scores?.snowball) ? parsed.scores.snowball : [],
          chime: Array.isArray(parsed.scores?.chime) ? parsed.scores.chime : []
        }
      }
      if (!this.state.members || typeof this.state.members !== 'object') this.state.members = {}
      if (!this.state.pending || typeof this.state.pending !== 'object') this.state.pending = {}
      if (!Array.isArray(this.state.gifts)) this.state.gifts = base.gifts
      if (!Array.isArray(this.state.letters)) this.state.letters = base.letters
      if (!Array.isArray(this.state.album)) this.state.album = []
      if (!Array.isArray(this.state.chat)) this.state.chat = []
    } catch (err) {
      console.error('[CabinStore] failed to load state, starting fresh:', err.message)
      this.state = createDefaultState()
    }
  }

  save() {
    const dir = path.dirname(this.filePath)
    fs.mkdirSync(dir, { recursive: true })
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.tmp`
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2), 'utf8')
    fs.renameSync(tmp, this.filePath)
  }

  hasHost() {
    return !!(this.state.room.hostId && this.state.members[this.state.room.hostId])
  }

  getMemberByToken(token) {
    if (!token || typeof token !== 'string') return null
    for (const m of Object.values(this.state.members)) {
      if (m.token && m.token.length === token.length) {
        try {
          if (crypto.timingSafeEqual(Buffer.from(m.token), Buffer.from(token))) return m
        } catch {}
      }
    }
    return null
  }

  createRoom({ hostName, roomName, outfit }) {
    if (this.hasHost()) return { error: 'room_exists', status: 409 }
    const name = cleanText(hostName || '小屋房主', 24) || '小屋房主'
    const memberId = uid('mem')
    const token = secretToken()
    const now = Date.now()
    this.state.room = {
      name: cleanText(roomName || '雪松小屋', 32) || '雪松小屋',
      hostId: memberId,
      inviteCode: generateInviteCode(),
      maxMembers: 4,
      createdAt: now
    }
    this.state.members[memberId] = {
      id: memberId,
      name,
      role: 'host',
      token,
      outfit: sanitizeOutfit(outfit),
      joinedAt: now,
      lastSeenAt: now
    }
    this.save()
    return {
      member: this.safeMember(this.state.members[memberId]),
      token,
      inviteCode: this.state.room.inviteCode
    }
  }

  // 房主凭证丢失时找回。密钥只在本次进程内有效，由启动者从终端取得
  hostCredentials() {
    return this.hasHost() ? this.state.members[this.state.room.hostId] : null
  }

  rotateInviteCode(actor) {
    if (!actor || actor.role !== 'host') return { error: 'host_only', status: 403 }
    this.state.room.inviteCode = generateInviteCode()
    this.save()
    return { inviteCode: this.state.room.inviteCode }
  }

  requestJoin({ name, inviteCode, outfit }) {
    if (!this.hasHost()) return { error: 'no_room', status: 404 }
    const code = cleanText(inviteCode, 32).toUpperCase()
    if (!code || code !== this.state.room.inviteCode) {
      return { error: 'invalid_invite_code', status: 403 }
    }
    const memberCount = Object.keys(this.state.members).length
    if (memberCount >= this.state.room.maxMembers) {
      return { error: 'room_full', status: 409 }
    }
    const cleanName = cleanText(name || '冬夜来客', 24) || '冬夜来客'
    const requestId = uid('req')
    const pollSecret = secretToken()
    this.state.pending[requestId] = {
      requestId,
      name: cleanName,
      outfit: sanitizeOutfit(outfit),
      pollSecret,
      requestedAt: Date.now(),
      status: 'pending',
      memberId: null,
      token: null
    }
    this.save()
    return { requestId, pollSecret, status: 'pending', roomName: this.state.room.name }
  }

  pollJoin(requestId, pollSecret) {
    const req = this.state.pending[requestId]
    if (!req || !pollSecret || req.pollSecret !== pollSecret) {
      return { error: 'invalid_request', status: 403 }
    }
    if (req.status === 'pending') return { status: 'pending' }
    if (req.status === 'rejected') return { status: 'rejected' }
    if (req.status === 'approved') {
      const token = req.token
      const member = this.state.members[req.memberId]
      if (!member) return { status: 'rejected' }
      // One-time retrieval of issued session token from pending record
      if (req.token) {
        req.token = null
        this.save()
      }
      return {
        status: 'approved',
        token,
        member: this.safeMember(member)
      }
    }
    return { status: 'rejected' }
  }

  approveJoin(actor, requestId) {
    if (!actor || actor.role !== 'host') return { error: 'host_only', status: 403 }
    const req = this.state.pending[requestId]
    if (!req || req.status !== 'pending') return { error: 'request_not_found', status: 404 }
    if (Object.keys(this.state.members).length >= this.state.room.maxMembers) {
      return { error: 'room_full', status: 409 }
    }
    const memberId = uid('mem')
    const token = secretToken()
    const now = Date.now()
    const member = {
      id: memberId,
      name: req.name,
      role: 'member',
      token,
      outfit: sanitizeOutfit(req.outfit),
      joinedAt: now,
      lastSeenAt: now
    }
    this.state.members[memberId] = member
    req.status = 'approved'
    req.memberId = memberId
    req.token = token
    this.save()
    return { member: this.safeMember(member) }
  }

  rejectJoin(actor, requestId) {
    if (!actor || actor.role !== 'host') return { error: 'host_only', status: 403 }
    const req = this.state.pending[requestId]
    if (!req || req.status !== 'pending') return { error: 'request_not_found', status: 404 }
    req.status = 'rejected'
    req.token = null
    this.save()
    return { ok: true }
  }

  removeMember(actor, targetId) {
    if (!actor || actor.role !== 'host') return { error: 'host_only', status: 403 }
    if (targetId === actor.id) return { error: 'cannot_remove_host', status: 400 }
    if (!this.state.members[targetId]) return { error: 'member_not_found', status: 404 }
    delete this.state.members[targetId]
    this.save()
    return { ok: true }
  }

  updateMemberProfile(actor, { name, outfit }) {
    if (!actor || !this.state.members[actor.id]) return { error: 'unauthorized', status: 401 }
    const m = this.state.members[actor.id]
    if (typeof name === 'string') {
      const cleaned = cleanText(name, 24)
      if (cleaned) m.name = cleaned
    }
    if (outfit && typeof outfit === 'object') {
      m.outfit = sanitizeOutfit(outfit, m.outfit)
    }
    m.lastSeenAt = Date.now()
    this.save()
    return { member: this.safeMember(m) }
  }

  updateWorldTree(actor, { hue, mode }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    if (Number.isInteger(hue) && hue >= 0 && hue <= 5) this.state.world.tree.hue = hue
    if (typeof mode === 'string' && VALID_TREE_MODES.has(mode)) this.state.world.tree.mode = mode
    this.save()
    return { tree: this.state.world.tree }
  }

  addTreeOrnament(actor, { text, color, x, y, z }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const clean = cleanText(text, 40)
    if (!clean) return { error: 'empty_wish', status: 400 }
    const orn = {
      id: uid('orn'),
      text: clean,
      color: HEX_COLOR.test(color) ? color : '#f3c15f',
      x: Number.isFinite(x) ? Math.max(-3.3, Math.min(-0.6, x)) : -1.94 + (Math.random() - 0.5) * 1.4,
      y: Number.isFinite(y) ? Math.max(0.6, Math.min(3.2, y)) : 1.96 + (Math.random() - 0.5) * 1.4,
      z: Number.isFinite(z) ? Math.max(0.85, Math.min(3.55, z)) : 1.2 + Math.random() * 2.1,
      authorId: actor.id,
      authorName: actor.name,
      createdAt: Date.now()
    }
    this.state.world.tree.ornaments.push(orn)
    if (this.state.world.tree.ornaments.length > 36) {
      this.state.world.tree.ornaments = this.state.world.tree.ornaments.slice(-36)
    }
    this.save()
    return { ornament: orn, ornaments: this.state.world.tree.ornaments }
  }

  updateFire(actor, { lit, intensity }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    if (typeof lit === 'boolean') this.state.world.fire.lit = lit
    if (Number.isFinite(intensity)) {
      this.state.world.fire.intensity = Math.max(0.4, Math.min(1.5, Number(intensity)))
    }
    this.save()
    return { fire: this.state.world.fire }
  }

  updateMusic(actor, { playing, track, volume }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    if (typeof playing === 'boolean') this.state.world.music.playing = playing
    if (Number.isInteger(track) && track >= 0 && track <= 3) this.state.world.music.track = track
    if (Number.isFinite(volume)) {
      this.state.world.music.volume = Math.max(0, Math.min(1, Number(volume)))
    }
    this.save()
    return { music: this.state.world.music }
  }

  updateDecor(actor, patch) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const d = this.state.world.decor
    for (const key of ['snowGlobe', 'gingerbread', 'miniTree', 'extraLanterns']) {
      if (typeof patch[key] === 'boolean') d[key] = patch[key]
    }
    if (VALID_PILLOW_THEMES.has(patch.pillowTheme)) d.pillowTheme = patch.pillowTheme
    if (VALID_WREATH_RIBBONS.has(patch.wreathRibbon)) d.wreathRibbon = patch.wreathRibbon
    if (Array.isArray(patch.stockingNames) && patch.stockingNames.length === 4) {
      d.stockingNames = patch.stockingNames.map((s, i) => cleanText(s, 10) || `袜${i + 1}`)
    }
    if (patch.place !== undefined) {
      const item = sanitizePlaced(patch.place)
      if (!item) return { error: 'invalid_item', status: 400 }
      const i = d.placed.findIndex(p => p.id === patch.place.id)
      if (i >= 0) d.placed[i] = { ...item, id: d.placed[i].id }
      else if (d.placed.length >= MAX_PLACED) return { error: 'too_many_items', status: 409 }
      else d.placed.push({ ...item, id: uid('dec') })
    }
    if (typeof patch.remove === 'string') d.placed = d.placed.filter(p => p.id !== patch.remove)
    this.save()
    return { decor: d }
  }

  createGift(actor, { title, message, boxColor, ribbonColor, giftType, recipientId }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const cleanTitle = cleanText(title || '圣诞礼物', 40)
    const cleanMsg = cleanMultiline(message, 500)
    if (!cleanMsg) return { error: 'empty_message', status: 400 }
    let target = null
    if (recipientId) {
      target = this.state.members[recipientId]
      if (!target) return { error: 'recipient_not_found', status: 404 }
    }
    const gift = {
      id: uid('gift'),
      title: cleanTitle || '圣诞礼物',
      boxColor: HEX_COLOR.test(boxColor) ? boxColor : '#a61e32',
      ribbonColor: HEX_COLOR.test(ribbonColor) ? ribbonColor : '#f0c46c',
      giftType: ['card', 'cocoa', 'scarf', 'musicbox', 'star'].includes(giftType) ? giftType : 'card',
      message: cleanMsg,
      senderId: actor.id,
      senderName: actor.name,
      recipientId: target ? target.id : null,
      recipientName: target ? target.name : '所有人',
      isPrivate: !!target,
      claimedBy: [],
      createdAt: Date.now()
    }
    this.state.gifts.unshift(gift)
    if (this.state.gifts.length > 40) this.state.gifts.length = 40
    this.save()
    return { gift }
  }

  claimGift(actor, giftId) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const gift = this.state.gifts.find(g => g.id === giftId)
    if (!gift) return { error: 'gift_not_found', status: 404 }
    if (gift.isPrivate && gift.recipientId !== actor.id) {
      return { error: 'forbidden_recipient_only', status: 403 }
    }
    if (gift.isPrivate && gift.claimedBy.length > 0) {
      return { error: 'already_claimed', status: 409 }
    }
    if (!gift.isPrivate && gift.claimedBy.includes(actor.id)) {
      return { error: 'already_claimed', status: 409 }
    }
    gift.claimedBy.push(actor.id)
    this.save()
    return { gift: this.projectGiftForViewer(gift, actor.id) }
  }

  getGiftForViewer(actor, giftId) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const gift = this.state.gifts.find(g => g.id === giftId)
    if (!gift) return { error: 'gift_not_found', status: 404 }
    if (gift.isPrivate && gift.recipientId !== actor.id && gift.senderId !== actor.id) {
      return { error: 'forbidden_private_gift', status: 403 }
    }
    return { gift: this.projectGiftForViewer(gift, actor.id) }
  }

  createLetter(actor, { title, body, recipientId }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const cleanBody = cleanMultiline(body, 1000)
    if (!cleanBody) return { error: 'empty_body', status: 400 }
    let target = null
    if (recipientId) {
      target = this.state.members[recipientId]
      if (!target) return { error: 'recipient_not_found', status: 404 }
    }
    const letter = {
      id: uid('let'),
      title: cleanText(title || '冬夜来信', 48) || '冬夜来信',
      body: cleanBody,
      senderId: actor.id,
      senderName: actor.name,
      recipientId: target ? target.id : null,
      recipientName: target ? target.name : '小屋的每一位朋友',
      isPrivate: !!target,
      createdAt: Date.now()
    }
    this.state.letters.unshift(letter)
    if (this.state.letters.length > 60) this.state.letters.length = 60
    this.save()
    return { letter }
  }

  getLetterForViewer(actor, letterId) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const letter = this.state.letters.find(l => l.id === letterId)
    if (!letter) return { error: 'letter_not_found', status: 404 }
    if (letter.isPrivate && letter.recipientId !== actor.id && letter.senderId !== actor.id) {
      return { error: 'forbidden_private_letter', status: 403 }
    }
    return { letter }
  }

  addAlbumPhoto(actor, { title, caption, imageData }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const cleanImg = typeof imageData === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(imageData)
      ? imageData
      : null
    if (!cleanImg || cleanImg.length > 260000) {
      return { error: 'invalid_or_large_image', status: 400 }
    }
    const entry = {
      id: uid('pho'),
      title: cleanText(title || '小屋冬夜瞬间', 40) || '小屋冬夜瞬间',
      caption: cleanText(caption || '', 120),
      imageData: cleanImg,
      authorId: actor.id,
      authorName: actor.name,
      likes: [],
      createdAt: Date.now()
    }
    this.state.album.unshift(entry)
    if (this.state.album.length > 24) this.state.album.length = 24
    this.save()
    return { photo: entry }
  }

  // 每人对一张照片只算一颗心，再点一次收回
  toggleAlbumLike(actor, id) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const photo = this.state.album.find(p => p.id === id)
    if (!photo) return { error: 'photo_not_found', status: 404 }
    const likes = Array.isArray(photo.likes) ? photo.likes : []
    const liked = !likes.includes(actor.id)
    photo.likes = liked ? [...likes, actor.id] : likes.filter(x => x !== actor.id)
    this.save()
    return { photo, liked }
  }

  // 只有照片的主人和房主能取下照片
  removeAlbumPhoto(actor, id) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const photo = this.state.album.find(p => p.id === id)
    if (!photo) return { error: 'photo_not_found', status: 404 }
    if (photo.authorId !== actor.id && actor.role !== 'host') return { error: 'forbidden_author_only', status: 403 }
    this.state.album = this.state.album.filter(p => p.id !== id)
    this.save()
    return { ok: true, id }
  }

  addChatMessage(actor, { text, recipientId, kind = 'chat' }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    const clean = cleanText(text, 280)
    if (!clean) return { error: 'empty_message', status: 400 }
    let target = null
    if (recipientId) {
      target = this.state.members[recipientId]
      if (!target) return { error: 'recipient_not_found', status: 404 }
    }
    const msg = {
      id: uid('msg'),
      senderId: actor.id,
      senderName: actor.name,
      recipientId: target ? target.id : null,
      recipientName: target ? target.name : null,
      isPrivate: !!target,
      text: clean,
      kind: ['chat', 'fortune', 'system'].includes(kind) ? kind : 'chat',
      createdAt: Date.now()
    }
    this.state.chat.push(msg)
    if (this.state.chat.length > 120) this.state.chat = this.state.chat.slice(-120)
    this.save()
    return { message: msg }
  }

  recordScore(actor, { game, score }) {
    if (!actor) return { error: 'unauthorized', status: 401 }
    if (!['snowball', 'chime'].includes(game)) return { error: 'invalid_game', status: 400 }
    const n = Math.floor(Number(score))
    if (!Number.isFinite(n) || n < 0 || n > 100000) return { error: 'invalid_score', status: 400 }
    const board = this.state.scores[game]
    const existing = board.find(r => r.memberId === actor.id)
    if (existing) {
      if (n > existing.score) {
        existing.score = n
        existing.name = actor.name
        existing.at = Date.now()
      }
    } else {
      board.push({ memberId: actor.id, name: actor.name, score: n, at: Date.now() })
    }
    board.sort((a, b) => b.score - a.score)
    if (board.length > 10) board.length = 10
    this.save()
    return { scores: this.state.scores }
  }

  safeMember(m) {
    return {
      id: m.id,
      name: m.name,
      role: m.role,
      outfit: m.outfit,
      joinedAt: m.joinedAt
    }
  }

  projectGiftForViewer(g, viewerId) {
    const canRead = !g.isPrivate || g.recipientId === viewerId || g.senderId === viewerId
    const claimedByMe = g.claimedBy.includes(viewerId)
    const claimed = g.isPrivate ? g.claimedBy.length > 0 : claimedByMe
    if (!canRead) {
      return {
        id: g.id,
        boxColor: g.boxColor,
        ribbonColor: g.ribbonColor,
        senderName: g.senderName,
        recipientName: g.recipientName,
        isPrivate: true,
        locked: true,
        claimed,
        createdAt: g.createdAt
      }
    }
    return {
      id: g.id,
      title: g.title,
      boxColor: g.boxColor,
      ribbonColor: g.ribbonColor,
      giftType: g.giftType,
      message: g.message,
      senderId: g.senderId,
      senderName: g.senderName,
      recipientId: g.recipientId,
      recipientName: g.recipientName,
      isPrivate: g.isPrivate,
      locked: false,
      claimed,
      claimedCount: g.claimedBy.length,
      canClaim: g.isPrivate ? (g.recipientId === viewerId && !claimed) : !claimedByMe,
      createdAt: g.createdAt
    }
  }

  projectStateForMember(viewer) {
    const viewerId = viewer.id
    const isHost = viewer.role === 'host'
    const pendingList = isHost
      ? Object.values(this.state.pending)
          .filter(r => r.status === 'pending')
          .map(r => ({
            requestId: r.requestId,
            name: r.name,
            outfit: r.outfit,
            requestedAt: r.requestedAt
          }))
      : []

    return {
      room: {
        name: this.state.room.name,
        hostId: this.state.room.hostId,
        maxMembers: this.state.room.maxMembers,
        inviteCode: isHost ? this.state.room.inviteCode : undefined
      },
      me: this.safeMember(viewer),
      members: Object.values(this.state.members).map(m => this.safeMember(m)),
      pending: pendingList,
      world: this.state.world,
      gifts: this.state.gifts.map(g => this.projectGiftForViewer(g, viewerId)),
      letters: this.state.letters.filter(l => !l.isPrivate || l.recipientId === viewerId || l.senderId === viewerId),
      album: this.state.album,
      chat: this.state.chat.filter(m => !m.isPrivate || m.recipientId === viewerId || m.senderId === viewerId),
      scores: this.state.scores
    }
  }
}

module.exports = { CabinStore, DEFAULT_OUTFIT, sanitizeOutfit, cleanText }
