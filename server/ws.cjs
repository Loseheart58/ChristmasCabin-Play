'use strict'
const crypto = require('node:crypto')
const { EventEmitter } = require('node:events')

const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
const MAX_FRAME_BYTES = 512 * 1024

class WsClient extends EventEmitter {
  constructor(socket) {
    super()
    this.socket = socket
    this.closed = false
    this.alive = true
    this._buf = Buffer.alloc(0)
    this._fragments = []
    this._fragOpcode = 0

    socket.on('data', chunk => this._onData(chunk))
    socket.on('close', () => this._cleanup(1006, 'connection closed'))
    socket.on('error', () => this._cleanup(1006, 'socket error'))
  }

  isOpen() {
    return !this.closed && !this.socket.destroyed && this.socket.writable
  }

  send(data) {
    if (!this.isOpen()) return false
    const payload = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8')
    return this._writeFrame(0x1, payload)
  }

  sendJson(obj) {
    return this.send(JSON.stringify(obj))
  }

  ping() {
    if (!this.isOpen()) return false
    return this._writeFrame(0x9, Buffer.alloc(0))
  }

  close(code = 1000, reason = '') {
    if (this.closed) return
    const reasonBuf = Buffer.from(String(reason || ''), 'utf8').subarray(0, 120)
    const payload = Buffer.alloc(2 + reasonBuf.length)
    payload.writeUInt16BE(code, 0)
    reasonBuf.copy(payload, 2)
    this._writeFrame(0x8, payload)
    this._cleanup(code, reason)
    try { this.socket.end() } catch {}
  }

  _writeFrame(opcode, payload) {
    if (!this.isOpen()) return false
    const len = payload.length
    let header
    if (len < 126) {
      header = Buffer.alloc(2)
      header[0] = 0x80 | (opcode & 0x0f)
      header[1] = len
    } else if (len < 65536) {
      header = Buffer.alloc(4)
      header[0] = 0x80 | (opcode & 0x0f)
      header[1] = 126
      header.writeUInt16BE(len, 2)
    } else {
      header = Buffer.alloc(10)
      header[0] = 0x80 | (opcode & 0x0f)
      header[1] = 127
      header.writeBigUInt64BE(BigInt(len), 2)
    }
    try {
      this.socket.write(Buffer.concat([header, payload]))
      return true
    } catch {
      this._cleanup(1006, 'write error')
      return false
    }
  }

  _onData(chunk) {
    if (this.closed) return
    this._buf = this._buf.length ? Buffer.concat([this._buf, chunk]) : chunk
    while (this._buf.length >= 2) {
      const b0 = this._buf[0]
      const b1 = this._buf[1]
      const fin = (b0 & 0x80) !== 0
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let payloadLen = b1 & 0x7f
      let offset = 2

      if (payloadLen === 126) {
        if (this._buf.length < 4) return
        payloadLen = this._buf.readUInt16BE(2)
        offset = 4
      } else if (payloadLen === 127) {
        if (this._buf.length < 10) return
        const big = this._buf.readBigUInt64BE(2)
        if (big > BigInt(MAX_FRAME_BYTES)) {
          this.close(1009, 'frame too large')
          return
        }
        payloadLen = Number(big)
        offset = 10
      }

      if (payloadLen > MAX_FRAME_BYTES) {
        this.close(1009, 'frame too large')
        return
      }
      if (!masked) {
        this.close(1002, 'client frames must be masked')
        return
      }

      const totalLen = offset + 4 + payloadLen
      if (this._buf.length < totalLen) return

      const maskKey = this._buf.subarray(offset, offset + 4)
      const payload = Buffer.allocUnsafe(payloadLen)
      const dataStart = offset + 4
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = this._buf[dataStart + i] ^ maskKey[i & 3]
      }
      this._buf = this._buf.subarray(totalLen)
      this.alive = true

      if (opcode === 0x8) {
        const code = payload.length >= 2 ? payload.readUInt16BE(0) : 1000
        const reason = payload.length > 2 ? payload.subarray(2).toString('utf8') : ''
        this.close(code, reason)
        return
      }
      if (opcode === 0x9) {
        this._writeFrame(0xA, payload)
        continue
      }
      if (opcode === 0xA) {
        this.alive = true
        continue
      }

      if (opcode === 0x1 || opcode === 0x2) {
        this._fragOpcode = opcode
        this._fragments = [payload]
      } else if (opcode === 0x0) {
        this._fragments.push(payload)
      } else {
        this.close(1002, 'unsupported opcode')
        return
      }

      const accLen = this._fragments.reduce((n, b) => n + b.length, 0)
      if (accLen > MAX_FRAME_BYTES) {
        this.close(1009, 'message too large')
        return
      }

      if (fin) {
        const full = this._fragments.length === 1 ? this._fragments[0] : Buffer.concat(this._fragments)
        const msgOp = this._fragOpcode
        this._fragments = []
        this._fragOpcode = 0
        if (msgOp === 0x1) {
          this.emit('message', full.toString('utf8'))
        }
      }
    }
  }

  _cleanup(code, reason) {
    if (this.closed) return
    this.closed = true
    this._buf = Buffer.alloc(0)
    this._fragments = []
    this.emit('close', code, reason)
  }
}

function attachWebSocketServer(httpServer, { path = '/ws', onUpgrade }) {
  const clients = new Set()

  httpServer.on('upgrade', (req, socket) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    if (url.pathname !== path) {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }
    const key = req.headers['sec-websocket-key']
    const upgrade = String(req.headers.upgrade || '').toLowerCase()
    if (!key || upgrade !== 'websocket') {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
      socket.destroy()
      return
    }

    const auth = onUpgrade ? onUpgrade(req, url) : { ok: true }
    if (!auth || !auth.ok) {
      const status = auth?.status || 401
      const text = auth?.message || 'Unauthorized'
      socket.write(`HTTP/1.1 ${status} ${text}\r\nConnection: close\r\n\r\n`)
      socket.destroy()
      return
    }

    const accept = crypto.createHash('sha1').update(key + WS_MAGIC).digest('base64')
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`
    )
    socket.setNoDelay(true)

    const ws = new WsClient(socket)
    clients.add(ws)
    ws.on('close', () => clients.delete(ws))
    if (auth.onConnect) auth.onConnect(ws)
  })

  const heartbeat = setInterval(() => {
    for (const ws of clients) {
      if (!ws.alive) {
        ws.close(1001, 'heartbeat timeout')
        continue
      }
      ws.alive = false
      ws.ping()
    }
  }, 25000)
  heartbeat.unref()

  return {
    clients,
    closeAll() {
      clearInterval(heartbeat)
      for (const ws of clients) ws.close(1001, 'server shutting down')
      clients.clear()
    }
  }
}

module.exports = { attachWebSocketServer, WsClient }
