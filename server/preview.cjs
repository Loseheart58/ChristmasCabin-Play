'use strict'
const crypto = require('node:crypto')
const http = require('node:http')
const zlib = require('node:zlib')
const fs = require('node:fs')
const path = require('node:path')
const { attachWebSocketServer } = require('./ws.cjs')
const { CabinStore, cleanText } = require('./storage.cjs')

const CLIENT_ROOT = path.join(__dirname, '..', 'client')
const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  bin: 'application/octet-stream',
  json: 'application/json; charset=utf-8',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  png: 'image/png',
  svg: 'image/svg+xml',
  gltf: 'model/gltf+json',
  woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8'
}

function readJsonBody(req, maxBytes = 384 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', chunk => {
      size += chunk.length
      if (size > maxBytes) {
        reject(Object.assign(new Error('payload_too_large'), { status: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (!chunks.length) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(Object.assign(new Error('invalid_json'), { status: 400 }))
      }
    })
    req.on('error', () => reject(Object.assign(new Error('read_error'), { status: 400 })))
  })
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data), 'utf8')
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  })
  res.end(body)
}

function extractToken(req, url) {
  const auth = req.headers.authorization || ''
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim()
  return url.searchParams.get('token') || ''
}

function createCabinServer(options = {}) {
  const store = new CabinStore(options.dataFile || process.env.CABIN_DATA_FILE)
  const hostKey = crypto.randomBytes(18).toString('base64url')
  const online = new Map() // memberId -> { ws, member, pose, voice }

  function broadcastAll(payload, excludeId = null) {
    for (const [id, entry] of online) {
      if (id === excludeId) continue
      entry.ws.sendJson(payload)
    }
  }

  function broadcastFilteredSnapshots() {
    for (const [id, entry] of online) {
      const fresh = store.state.members[id]
      if (!fresh) {
        entry.ws.close(4003, 'removed from room')
        online.delete(id)
        continue
      }
      entry.ws.sendJson({
        type: 'room_snapshot',
        state: store.projectStateForMember(fresh),
        presence: getPresenceList()
      })
    }
  }

  function getPresenceList() {
    const list = []
    for (const [id, entry] of online) {
      const m = store.state.members[id]
      if (!m) continue
      list.push({
        id,
        name: m.name,
        role: m.role,
        outfit: m.outfit,
        pose: entry.pose,
        voice: entry.voice
      })
    }
    return list
  }

  function notifyHostPending() {
    const hostId = store.state.room.hostId
    if (!hostId || !online.has(hostId)) return
    const host = store.state.members[hostId]
    if (!host) return
    const pending = Object.values(store.state.pending)
      .filter(r => r.status === 'pending')
      .map(r => ({ requestId: r.requestId, name: r.name, outfit: r.outfit, requestedAt: r.requestedAt }))
    online.get(hostId).ws.sendJson({ type: 'pending_update', pending })
  }

  function sendToMember(memberId, payload) {
    const entry = online.get(memberId)
    if (entry) entry.ws.sendJson(payload)
  }

  // 双人动作：先邀请，对方答应后才开始。邀请 20 秒内有效，两人要站得够近
  const SOCIAL = ['highfive', 'hug', 'hold', 'lantern']
  const asks = new Map() // `${from}>${to}` -> { kind, text, at }
  const nearby = (a, b, d) => Math.hypot(a.pose.x - b.pose.x, a.pose.z - b.pose.z) <= d
  // 限制同一类消息的频率，避免刷屏
  const tooSoon = (entry, key, ms) => {
    const now = Date.now()
    entry.sent ??= {}
    if (now - (entry.sent[key] || 0) < ms) return true
    entry.sent[key] = now
    return false
  }
  const vec3 = (v, fallback, limit) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v.map(n => Math.max(-limit, Math.min(limit, n))) : fallback
  function endHold(id) {
    const other = online.get(id)?.holding
    if (!other) return
    online.get(id).holding = null
    if (online.get(other)?.holding === id) online.get(other).holding = null
    broadcastAll({ type: 'social_end', a: id, b: other })
  }

  function requireAuth(req, url, res) {
    const token = extractToken(req, url)
    const member = store.getMemberByToken(token)
    if (!member) {
      sendJson(res, 401, { error: 'unauthorized' })
      return null
    }
    return member
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const pathname = url.pathname
    const method = req.method || 'GET'

    if (pathname.startsWith('/api/')) {
      try {
        if (method === 'GET' && pathname === '/api/status') {
          return sendJson(res, 200, {
            hasRoom: store.hasHost(),
            roomName: store.state.room.name,
            memberCount: Object.keys(store.state.members).length,
            onlineCount: online.size,
            maxMembers: store.state.room.maxMembers
          })
        }

        if (method === 'POST' && pathname === '/api/room/create') {
          const body = await readJsonBody(req)
          const r = store.createRoom(body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          return sendJson(res, 201, {
            ...r,
            state: store.projectStateForMember(store.state.members[r.member.id])
          })
        }

        if (method === 'POST' && pathname === '/api/room/reclaim') {
          const body = await readJsonBody(req)
          const given = Buffer.from(String(body.key || '')), want = Buffer.from(hostKey)
          if (given.length !== want.length || !crypto.timingSafeEqual(given, want)) return sendJson(res, 403, { error: 'invalid_host_key' })
          const host = store.hostCredentials()
          if (!host) return sendJson(res, 404, { error: 'no_room' })
          return sendJson(res, 200, { token: host.token, member: store.safeMember(host), state: store.projectStateForMember(host) })
        }

        if (method === 'POST' && pathname === '/api/room/join') {
          const body = await readJsonBody(req)
          const r = store.requestJoin(body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          notifyHostPending()
          return sendJson(res, 202, r)
        }

        const pollMatch = pathname.match(/^\/api\/room\/join\/([a-zA-Z0-9_-]+)$/)
        if (method === 'GET' && pollMatch) {
          const secret = req.headers['x-poll-secret'] || url.searchParams.get('secret') || ''
          const r = store.pollJoin(pollMatch[1], secret)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          return sendJson(res, 200, r)
        }

        // Everything below requires an approved room member token
        const actor = requireAuth(req, url, res)
        if (!actor) return

        if (method === 'GET' && pathname === '/api/room/state') {
          return sendJson(res, 200, {
            state: store.projectStateForMember(actor),
            presence: getPresenceList()
          })
        }

        if (method === 'POST' && pathname === '/api/room/invite/rotate') {
          const r = store.rotateInviteCode(actor)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/room/approve') {
          const body = await readJsonBody(req)
          const r = store.approveJoin(actor, body.requestId)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastFilteredSnapshots()
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/room/reject') {
          const body = await readJsonBody(req)
          const r = store.rejectJoin(actor, body.requestId)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          notifyHostPending()
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/room/kick') {
          const body = await readJsonBody(req)
          const r = store.removeMember(actor, body.memberId)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          const kicked = online.get(body.memberId)
          if (kicked) {
            kicked.ws.close(4003, 'removed by host')
            online.delete(body.memberId)
          }
          broadcastFilteredSnapshots()
          return sendJson(res, 200, r)
        }

        if (method === 'PATCH' && pathname === '/api/profile') {
          const body = await readJsonBody(req)
          const r = store.updateMemberProfile(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'member_updated', member: r.member })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/world/tree') {
          const body = await readJsonBody(req)
          const r = store.updateWorldTree(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'world_update', key: 'tree', value: r.tree, by: actor.name })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/tree/ornaments') {
          const body = await readJsonBody(req)
          const r = store.addTreeOrnament(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'world_update', key: 'tree', value: store.state.world.tree, by: actor.name })
          return sendJson(res, 201, r)
        }

        if (method === 'POST' && pathname === '/api/world/fire') {
          const body = await readJsonBody(req)
          const r = store.updateFire(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'world_update', key: 'fire', value: r.fire, by: actor.name })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/world/music') {
          const body = await readJsonBody(req)
          const r = store.updateMusic(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'world_update', key: 'music', value: r.music, by: actor.name })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/decor') {
          const body = await readJsonBody(req)
          const r = store.updateDecor(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'world_update', key: 'decor', value: r.decor, by: actor.name })
          return sendJson(res, 200, r)
        }

        if (method === 'GET' && pathname === '/api/gifts') {
          return sendJson(res, 200, {
            gifts: store.state.gifts.map(g => store.projectGiftForViewer(g, actor.id))
          })
        }

        if (method === 'POST' && pathname === '/api/gifts') {
          const body = await readJsonBody(req)
          const r = store.createGift(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          // Send per-viewer projected gift update so non-recipients never receive private content
          for (const [id, entry] of online) {
            entry.ws.sendJson({
              type: 'gift_added',
              gift: store.projectGiftForViewer(r.gift, id)
            })
          }
          return sendJson(res, 201, { gift: store.projectGiftForViewer(r.gift, actor.id) })
        }

        const giftReadMatch = pathname.match(/^\/api\/gifts\/([a-zA-Z0-9_-]+)$/)
        if (method === 'GET' && giftReadMatch) {
          const r = store.getGiftForViewer(actor, giftReadMatch[1])
          if (r.error) return sendJson(res, r.status, { error: r.error })
          return sendJson(res, 200, r)
        }

        const giftClaimMatch = pathname.match(/^\/api\/gifts\/([a-zA-Z0-9_-]+)\/claim$/)
        if (method === 'POST' && giftClaimMatch) {
          const r = store.claimGift(actor, giftClaimMatch[1])
          if (r.error) return sendJson(res, r.status, { error: r.error })
          const raw = store.state.gifts.find(g => g.id === giftClaimMatch[1])
          for (const [id, entry] of online) {
            entry.ws.sendJson({
              type: 'gift_updated',
              gift: store.projectGiftForViewer(raw, id)
            })
          }
          return sendJson(res, 200, r)
        }

        if (method === 'GET' && pathname === '/api/letters') {
          const visible = store.state.letters.filter(
            l => !l.isPrivate || l.recipientId === actor.id || l.senderId === actor.id
          )
          return sendJson(res, 200, { letters: visible })
        }

        if (method === 'POST' && pathname === '/api/letters') {
          const body = await readJsonBody(req)
          const r = store.createLetter(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          for (const [id, entry] of online) {
            if (!r.letter.isPrivate || id === r.letter.recipientId || id === r.letter.senderId) {
              entry.ws.sendJson({ type: 'letter_added', letter: r.letter })
            }
          }
          return sendJson(res, 201, r)
        }

        const letterMatch = pathname.match(/^\/api\/letters\/([a-zA-Z0-9_-]+)$/)
        if (method === 'GET' && letterMatch) {
          const r = store.getLetterForViewer(actor, letterMatch[1])
          if (r.error) return sendJson(res, r.status, { error: r.error })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/album') {
          const body = await readJsonBody(req)
          const r = store.addAlbumPhoto(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'album_added', photo: r.photo })
          return sendJson(res, 201, r)
        }

        const likeMatch = pathname.match(/^\/api\/album\/([a-zA-Z0-9_-]+)\/like$/)
        if (method === 'POST' && likeMatch) {
          const r = store.toggleAlbumLike(actor, likeMatch[1])
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'album_updated', photo: r.photo, liked: r.liked })
          return sendJson(res, 200, r)
        }

        const photoMatch = pathname.match(/^\/api\/album\/([a-zA-Z0-9_-]+)$/)
        if (method === 'DELETE' && photoMatch) {
          const r = store.removeAlbumPhoto(actor, photoMatch[1])
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'album_removed', id: r.id })
          return sendJson(res, 200, r)
        }

        if (method === 'POST' && pathname === '/api/chat') {
          const body = await readJsonBody(req)
          const r = store.addChatMessage(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          for (const [id, entry] of online) {
            if (!r.message.isPrivate || id === r.message.recipientId || id === r.message.senderId) {
              entry.ws.sendJson({ type: 'chat_message', message: r.message })
            }
          }
          return sendJson(res, 201, r)
        }

        if (method === 'POST' && pathname === '/api/scores') {
          const body = await readJsonBody(req)
          const r = store.recordScore(actor, body)
          if (r.error) return sendJson(res, r.status, { error: r.error })
          broadcastAll({ type: 'scores_update', scores: r.scores })
          return sendJson(res, 200, r)
        }

        return sendJson(res, 404, { error: 'not_found' })
      } catch (err) {
        return sendJson(res, err.status || 500, { error: err.message || 'internal_error' })
      }
    }

    // 静态文件只来自 client/，最多一层子目录，其余路径一律 404
    const key = pathname.slice(1) || 'index.html'
    if (!/^(?:(?:src|vendor|textures|models|fonts)\/)?[\w-]+(?:\.bundle)?\.(html|bin|js|css|json|jpg|png|webp|svg|gltf|woff2|txt)$/.test(key)) {
      res.writeHead(404)
      return res.end()
    }
    const f = path.join(CLIENT_ROOT, key), ext = key.split('.').pop()
    fs.stat(f, (err, s) => {
      if (err || !s.isFile()) {
        res.writeHead(404)
        return res.end()
      }
      const etag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`
      const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache', ETag: etag }
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, headers)
        return res.end()
      }
      const stream = fs.createReadStream(f).on('error', () => res.destroy())
      if (/^(html|js|css|json|gltf|bin|svg)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' })
        stream.pipe(zlib.createGzip({ level: 6 })).pipe(res)
      } else {
        res.writeHead(200, { ...headers, 'Content-Length': s.size })
        stream.pipe(res)
      }
    })
  })

  const wss = attachWebSocketServer(server, {
    path: '/ws',
    onUpgrade(req, url) {
      const token = extractToken(req, url)
      const member = store.getMemberByToken(token)
      if (!member) {
        return { ok: false, status: 403, message: 'Forbidden' }
      }
      return {
        ok: true,
        onConnect(ws) {
          // Replace previous socket for the same member on reconnect
          const prev = online.get(member.id)
          if (prev && prev.ws !== ws) {
            prev.ws.close(4000, 'reconnected elsewhere')
          }
          const entry = {
            ws,
            member,
            pose: prev?.pose || { x: 12.2, y: 0.05, z: 2.4, yaw: -1.8, pitch: 0, state: 'idle', emote: '', prop: '' },
            voice: false
          }
          online.set(member.id, entry)

          // Send authoritative filtered room snapshot on connect / reconnect
          ws.sendJson({
            type: 'room_snapshot',
            state: store.projectStateForMember(store.state.members[member.id]),
            presence: getPresenceList()
          })

          broadcastAll({
            type: 'player_joined',
            player: {
              id: member.id,
              name: store.state.members[member.id].name,
              role: member.role,
              outfit: store.state.members[member.id].outfit,
              pose: entry.pose,
              voice: entry.voice
            }
          }, member.id)

          ws.on('message', raw => {
            let msg
            try { msg = JSON.parse(raw) } catch { return }
            const fresh = store.state.members[member.id]
            if (!fresh) {
              ws.close(4003, 'unauthorized')
              return
            }

            switch (msg.type) {
              case 'pose': {
                const p = msg.pose || {}
                entry.pose = {
                  x: Number.isFinite(p.x) ? Math.max(-46, Math.min(46, p.x)) : entry.pose.x,
                  y: Number.isFinite(p.y) ? Math.max(-10, Math.min(20, p.y)) : entry.pose.y,
                  z: Number.isFinite(p.z) ? Math.max(-46, Math.min(46, p.z)) : entry.pose.z,
                  yaw: Number.isFinite(p.yaw) ? p.yaw : entry.pose.yaw,
                  pitch: Number.isFinite(p.pitch) ? Math.max(-1.5, Math.min(1.5, p.pitch)) : entry.pose.pitch,
                  state: ['idle', 'walk', 'run', 'sit', 'stairs'].includes(p.state) ? p.state : 'idle',
                  emote: typeof p.emote === 'string' ? p.emote.slice(0, 24) : '',
                  prop: ['', 'cocoa', 'wand', 'snowball'].includes(p.prop) ? p.prop : ''
                }
                broadcastAll({ type: 'player_pose', id: member.id, pose: entry.pose }, member.id)
                break
              }
              case 'magic_cast': {
                const spell = ['starburst', 'snow', 'hearth', 'aurora', 'reindeer'].includes(msg.spell) ? msg.spell : 'starburst'
                const at = Array.isArray(msg.at) && msg.at.length === 3 ? msg.at.map(Number) : [entry.pose.x, entry.pose.y, entry.pose.z + 1.3]
                if (spell === 'hearth' && !store.state.world.fire.lit) {
                  store.updateFire(fresh, { lit: true })
                  broadcastAll({ type: 'world_update', key: 'fire', value: store.state.world.fire, by: fresh.name })
                }
                broadcastAll({ type: 'magic_cast', by: member.id, name: fresh.name, spell, at })
                break
              }
              case 'snowball_throw': {
                if (tooSoon(entry, 'snowball', 200)) break
                const from = vec3(msg.from, [entry.pose.x, entry.pose.y + 1.35, entry.pose.z], 60)
                const vel = vec3(msg.vel, [4, 3, 2], 24)
                broadcastAll({ type: 'snowball_throw', by: member.id, name: fresh.name, from, vel }, member.id)
                break
              }
              case 'lantern': {
                if (tooSoon(entry, 'lantern', 2500)) break
                broadcastAll({ type: 'lantern', by: member.id, name: fresh.name, text: cleanText(msg.text, 20), at: vec3(msg.at, [entry.pose.x, entry.pose.y + 1, entry.pose.z], 60) }, member.id)
                break
              }
              case 'social_ask': {
                const other = typeof msg.to === 'string' && msg.to !== member.id ? online.get(msg.to) : null
                if (!other || !SOCIAL.includes(msg.kind) || !nearby(entry, other, 5) || tooSoon(entry, 'social', 800)) break
                asks.set(`${member.id}>${msg.to}`, { kind: msg.kind, text: cleanText(msg.text, 20), at: Date.now() })
                sendToMember(msg.to, { type: 'social_ask', from: member.id, name: fresh.name, kind: msg.kind })
                break
              }
              case 'social_reply': {
                const key = `${msg.to}>${member.id}`, ask = asks.get(key), other = online.get(msg.to)
                asks.delete(key)
                if (!ask || !other || Date.now() - ask.at > 20000) break
                if (!msg.ok || !nearby(entry, other, 6)) {
                  sendToMember(msg.to, { type: 'social_declined', by: member.id, name: fresh.name, kind: ask.kind })
                  break
                }
                endHold(member.id)
                endHold(msg.to)
                if (ask.kind === 'hold') {
                  entry.holding = msg.to
                  other.holding = member.id
                }
                broadcastAll({ type: 'social_start', kind: ask.kind, a: msg.to, b: member.id, text: ask.text })
                break
              }
              case 'social_end': {
                endHold(member.id)
                break
              }
              case 'chime_note': {
                const note = Number.isInteger(msg.note) && msg.note >= 0 && msg.note <= 7 ? msg.note : 0
                broadcastAll({ type: 'chime_note', by: member.id, name: fresh.name, note }, member.id)
                break
              }
              case 'voice_state': {
                entry.voice = !!msg.enabled
                broadcastAll({ type: 'voice_state', id: member.id, enabled: entry.voice })
                break
              }
              case 'rtc_offer':
              case 'rtc_answer':
              case 'rtc_ice': {
                if (typeof msg.to === 'string' && online.has(msg.to)) {
                  sendToMember(msg.to, { type: msg.type, from: member.id, payload: msg.payload })
                }
                break
              }
              default:
                break
            }
          })

          ws.on('close', () => {
            if (online.get(member.id)?.ws === ws) {
              endHold(member.id)
              for (const k of asks.keys()) if (k.split('>').includes(member.id)) asks.delete(k)
              online.delete(member.id)
              broadcastAll({ type: 'player_left', id: member.id })
            }
          })
        }
      }
    }
  })

  return { server, store, wss, online, hostKey }
}

if (require.main === module) {
  const { server, store, hostKey } = createCabinServer()
  const portArgIdx = process.argv.indexOf('--port')
  const explicitPort = portArgIdx >= 0 ? Number(process.argv[portArgIdx + 1]) : Number(process.env.CABIN_PORT || 0)
  const lan = process.argv.includes('--lan')
  const host = process.env.CABIN_HOST || (lan ? '0.0.0.0' : '127.0.0.1')
  // 固定端口：浏览器按“地址加端口”保存登录身份，端口一变就认不出房主
  const desiredPort = explicitPort || 8744

  server.once('error', err => {
    if (err.code !== 'EADDRINUSE') throw err
    console.log(`端口 ${desiredPort} 已被占用，改用临时端口。小屋可能已经在另一个窗口里开着。`)
    server.listen(0, host)
  })
  server.listen(desiredPort, host, () => {
    const { port } = server.address()
    const url = `http://${host === '0.0.0.0' ? '127.0.0.1' : host}:${port}/`
    console.log(`雪松小屋已点灯：${url}`)
    if (lan) {
      for (const list of Object.values(require('node:os').networkInterfaces())) {
        for (const a of list) if (a.family === 'IPv4' && !a.internal) console.log(`同一网络的朋友打开：http://${a.address}:${port}/`)
      }
    }
    if (store.hasHost()) console.log(`房主找回身份（只给自己用，不要转发）：${url}#host=${hostKey}`)
    if (process.argv.includes('--open')) {
      const [cmd, args] = process.platform === 'win32' ? ['rundll32.exe', ['url.dll,FileProtocolHandler', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]]
      require('node:child_process').spawn(cmd, args, { windowsHide: true, stdio: 'ignore' }).on('error', () => {})
    }
  })
}

module.exports = { createCabinServer }
