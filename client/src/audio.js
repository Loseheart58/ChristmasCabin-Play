// 全部实时合成：八音盒、弦乐铺底、混响、风声、炉火、踏雪声。曲目均为公有领域旋律
import { clamp } from './core.js'

const bar = (s) => s.trim().split(/\s+/).map(x => { const [n, b] = x.split(':'); return [n === '-' ? 0 : Number(n), Number(b)] })
export const TRACKS = [
  { name: '平安夜', bpm: 84, beats: 3, notes: bar('67:1.5 69:.5 67:1 64:3 67:1.5 69:.5 67:1 64:3 74:2 74:1 71:3 72:2 72:1 67:3 69:2 69:1 72:1.5 71:.5 69:1 67:1.5 69:.5 67:1 64:3 69:2 69:1 72:1.5 71:.5 69:1 67:1.5 69:.5 67:1 64:3 74:2 74:1 77:1.5 74:.5 71:1 72:3 76:3 72:1 67:1 64:1 67:1.5 65:.5 62:1 60:6'), chords: 'C C C C G G C C F F C C F F C C G G C C C G C C' },
  { name: '铃儿响叮当', bpm: 132, beats: 4, notes: bar('64:1 64:1 64:2 64:1 64:1 64:2 64:1 67:1 60:1.5 62:.5 64:4 65:1 65:1 65:1.5 65:.5 65:1 64:1 64:1 64:1 64:1 62:1 62:1 64:1 62:2 67:2 64:1 64:1 64:2 64:1 64:1 64:2 64:1 67:1 60:1.5 62:.5 64:4 65:1 65:1 65:1.5 65:.5 65:1 64:1 64:1 64:1 67:1 67:1 65:1 62:1 60:4'), chords: 'C C C C F C D G C C C C F C G C', sleigh: true },
  { name: '钟声颂歌', bpm: 150, beats: 3, notes: Array.from({ length: 16 }, (_, i) => { const u = i >= 8 ? 3 : 0, o = i >= 12 ? 12 : 0; return [[70 + u + o, 1], [69 + u + o - (u ? 0 : 0), 0.5], [70 + u + o, 0.5], [67 + u + o, 1]] }).flat(), chords: 'Gm F Eb D Gm F Eb D Bb F Eb D Gm F Eb D' },
  { name: '极光', bpm: 56, beats: 4, ambient: true, chords: 'Am F C G Am F Em G' }
]
const CH = { C: [48, 60, 64, 67], G: [43, 59, 62, 67], F: [41, 57, 60, 65], D: [50, 57, 62, 66], Am: [45, 57, 60, 64], Em: [40, 55, 59, 64], Gm: [43, 58, 62, 67], Eb: [39, 58, 63, 67], Bb: [46, 58, 62, 65] }
const hz = m => 440 * Math.pow(2, (m - 69) / 12)

export function createAudio() {
  let ctx = null, master, music, wet, fx, fireG, windG, noise, playing = false, track = 0, volume = 0.7, timer = null
  let at = 0, ni = 0, ci = 0, chordAt = 0
  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null
      ctx = new AC(); master = ctx.createGain(); master.gain.value = volume
      const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination)
      const len = ctx.sampleRate * 3.2, ir = ctx.createBuffer(2, len, ctx.sampleRate)
      for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - t * 0.42); d[i] = lp * Math.pow(1 - t, 3.2) } }
      const conv = ctx.createConvolver(); conv.buffer = ir; wet = ctx.createGain(); wet.gain.value = 0.55; wet.connect(conv); conv.connect(master)
      music = ctx.createGain(); music.gain.value = 0.8; music.connect(master); music.connect(wet)
      fx = ctx.createGain(); fx.connect(master); const fs = ctx.createGain(); fs.gain.value = 0.35; fx.connect(fs); fs.connect(wet)
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const n = noise.getChannelData(0); for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1
      const bed = (type, f, q) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(master); s.start(); return [g, b] }
      const [wg, wb] = bed('bandpass', 340, 0.9); windG = wg; const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 170; lfo.connect(lg); lg.connect(wb.frequency); lfo.start()
      fireG = bed('lowpass', 210, 0.4)[0]
      setInterval(() => { if (ctx.state !== 'running' || fireG.gain.value < 0.02 || Math.random() > 0.5) return; puff(1500 + Math.random() * 3000, 3, 0.02 + Math.random() * 0.025, 0.1 * fireG.gain.value * 3, 'bandpass', master) }, 110)
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }
  function puff(freq, q, dur, amp, type = 'bandpass', dest = fx, when = 0) {
    const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + dur * 0.15); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 2, dur + 0.05)
  }
  function bell(m, t, amp = 0.11, dur = 2.4, dest = music) {
    for (const [k, a, d] of [[1, 1, 1], [2, 0.32, 0.7], [3.01, 0.12, 0.42], [5.42, 0.07, 0.2]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz(m) * k; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp * a, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d); o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur * d + 0.05) }
  }
  function pad(ms, t, dur, amp = 0.022) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1100, t + dur * 0.5); f.frequency.linearRampToValueAtTime(450, t + dur + 0.6); f.connect(music)
    ms.forEach((m, i) => { for (const dt of [-5, 6]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = i ? 'sawtooth' : 'triangle'; o.detune.value = dt; o.frequency.value = hz(m); const a = i ? amp : amp * 2.6; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + Math.min(0.5, dur * 0.35)); g.gain.setValueAtTime(a, t + dur * 0.8); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.55); o.connect(g); g.connect(f); o.start(t); o.stop(t + dur + 0.6) } })
  }
  function schedule() {
    if (!playing || !ctx || ctx.state !== 'running') return
    const T = TRACKS[track], spb = 60 / T.bpm, now = ctx.currentTime, ch = T.chords.split(' ')
    if (chordAt < now - 1) { at = chordAt = now + 0.12; ni = ci = 0 }
    while (chordAt < now + 0.5) {
      const c = CH[ch[ci % ch.length]], L = T.beats * spb
      pad(c, chordAt, L, T.ambient ? 0.026 : 0.018)
      const arp = T.ambient ? 0 : T.beats === 3 ? 3 : 4
      for (let i = 0; i < arp; i++) bell(c[1 + (i % 3)] , chordAt + i * spb, 0.028, 1.4)
      if (T.sleigh) for (let i = 0; i < T.beats * 2; i++) puff(7800, 2.5, 0.07, i % 2 ? 0.008 : 0.018, 'bandpass', music, chordAt - now + i * spb / 2)
      if (T.ambient) for (let i = 0; i < 4; i++) if (Math.random() < 0.62) bell(c[1 + Math.floor(Math.random() * 3)] + (Math.random() < 0.6 ? 12 : 24), chordAt + (i + Math.random() * 0.3) * spb, 0.055, 4)
      chordAt += L; ci++
      if (ci % ch.length === 0 && !T.ambient) { chordAt += spb * T.beats; }
    }
    if (T.notes) while (at < now + 0.5) { const [m, b] = T.notes[ni]; if (m) { bell(m + 12, at + Math.random() * 0.008, 0.085, 2.6); bell(m, at, 0.035, 2) } at += b * spb; ni++; if (ni >= T.notes.length) { ni = 0; at += spb * T.beats } }
  }
  function restart() { at = chordAt = (ctx?.currentTime || 0) + 0.15; ni = ci = 0 }
  return {
    ensure, TRACKS,
    setMusicState({ playing: p, track: tr, volume: v }) {
      if (Number.isFinite(v)) { volume = clamp(v, 0, 1); if (master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05) }
      if (Number.isInteger(tr) && TRACKS[tr] && tr !== track) { track = tr; restart() }
      if (typeof p === 'boolean' && p !== playing) { playing = p; if (p) { restart(); timer ??= setInterval(schedule, 80) } else { clearInterval(timer); timer = null } }
    },
    get playing() { return playing },
    step(surface, run) { if (!ensure()) return; if (surface === 'ice') { puff(2600, 1.2, 0.07, 0.045); puff(700, 1, 0.09, 0.05) } else if (surface === 'wood') { puff(230, 2.2, 0.09, 0.3); puff(900, 1.5, 0.04, 0.04) } else { puff(1500, 0.7, 0.13, 0.085 * (run ? 1.3 : 1)); puff(3600, 0.9, 0.1, 0.04, 'bandpass', fx, 0.05) } },
    playCue(kind) {
      if (!ensure()) return; const t = ctx.currentTime, seq = (a, d, amp = 0.09, dur = 1.8) => a.forEach((m, i) => bell(m, t + i * d, amp, dur, fx))
      if (kind === 'magic') { seq([84, 88, 91, 96, 100, 103], 0.055, 0.06); puff(500, 0.8, 0.9, 0.12, 'lowpass', fx, 0.35) }
      else if (kind === 'gift') seq([72, 76, 79, 84, 88], 0.08); else if (kind === 'place') seq([79, 86], 0.06, 0.06, 1); else if (kind === 'star') seq([88, 95, 100], 0.07, 0.07)
      else if (kind === 'clap') { puff(1900, 0.7, 0.05, 0.3); puff(900, 0.8, 0.08, 0.2); seq([84, 91, 96], 0.06, 0.05) } else if (kind === 'throw') puff(700, 0.7, 0.16, 0.05); else if (kind === 'splat') { puff(1400, 0.6, 0.12, 0.16, 'lowpass'); puff(420, 0.8, 0.14, 0.14, 'lowpass') } else if (kind === 'light') { seq([60, 67, 72, 76, 79, 84, 88, 91, 96], 0.11, 0.075, 3) } else if (kind === 'paper') { puff(4200, 0.8, 0.16, 0.05); puff(3000, 0.8, 0.12, 0.05, 'bandpass', fx, 0.12) } else if (kind === 'notify') seq([83, 88], 0.12, 0.05, 1); else if (kind === 'ui') bell(91, t, 0.018, 0.4, fx)
    },
    ambience(inside, fireDist, lit) { if (!ctx) return; const t = ctx.currentTime; windG.gain.setTargetAtTime(inside ? 0.012 : 0.06, t, 0.6); fireG.gain.setTargetAtTime(lit * clamp(1 - fireDist / 9, 0, 1) ** 2 * 0.3, t, 0.3) },
    playChimeNote(i) { if (ensure()) bell([72, 74, 76, 79, 81, 84, 86, 88][i % 8], ctx.currentTime, 0.1, 2, fx) }
  }
}
