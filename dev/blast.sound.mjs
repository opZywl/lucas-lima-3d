import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { LASTS, sheet } from '../src/blast/sound.ts'

const RATE = 44100
const TAU = Math.PI * 2

const dice = (seed) => {
  let state = (seed * 2654435761 + 1013904223) >>> 0
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

const finish = (out, rate, tail, peak = 0.95) => {
  let top = 1e-6
  for (const v of out) top = Math.max(top, Math.abs(v))
  const gain = peak / top
  const last = Math.round(tail * rate)
  for (let i = 0; i < out.length; i++) out[i] *= gain * Math.min(1, (out.length - 1 - i) / last)
  return out
}

const boom = (out, rate, seed) => {
  const any = dice(seed)
  const deep = 32 + seed * 3
  const fall = 118 + seed * 9
  let body = 0
  let punch = 0
  let low = 0
  let lower = 0
  let grit = 0
  let rubble = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    body += (TAU * (deep + fall * Math.exp(-t * 9))) / rate
    punch += (TAU * (64 + 460 * Math.exp(-t * 40))) / rate
    const noise = any() * 2 - 1
    const open = 1 - Math.exp((-TAU * (170 + 5600 * Math.exp(-t * 5.2))) / rate)
    low += (noise - low) * open
    lower += (low - lower) * open
    if (any() < (9 + 60 * Math.exp(-t * 2.6)) / rate && t > 0.12) grit = (any() * 2 - 1) * (0.35 + any() * 0.65)
    grit *= Math.exp(-190 / rate)
    rubble += (grit * noise - rubble) * 0.3
    const rise = Math.min(1, t / 0.003)
    const sum =
      Math.tanh(Math.sin(body) * 2.4 * Math.exp(-t * 3.1)) * 0.86 +
      Math.sin(punch) * Math.exp(-t * 17) * 0.8 +
      lower * (1.9 * Math.exp(-t * 3.7) + 1.2 * Math.exp(-t * 26)) +
      rubble * 1.5 * Math.exp(-t * 2.1)
    out[i] = Math.tanh(sum * 1.35) * rise
  }
  return finish(out, rate, 0.3)
}

const hiss = (out, rate, seed) => {
  const any = dice(seed + 40)
  let slow = 0
  let flicker = 0.6
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const noise = any() * 2 - 1
    slow += (noise - slow) * 0.38
    if (any() < 70 / rate) flicker = 0.35 + any() * 0.65
    const grow = 0.35 + 0.65 * (t / (out.length / rate))
    const tick = Math.sin(TAU * 2500 * t) * Math.exp(-t * 420) + (t > 0.045 ? Math.sin(TAU * 3300 * t) * Math.exp(-(t - 0.045) * 480) * 0.8 : 0)
    out[i] = (noise - slow) * flicker * grow * 0.5 * Math.min(1, t / 0.02) + tick * 0.9
  }
  return finish(out, rate, 0.04, 0.8)
}

const clang = (out, rate, seed) => {
  const any = dice(seed + 80)
  const partials = [173, 291, 457, 623, 911, 1310, 1770, 2420, 3180].map((f) => ({ f: f * (0.97 + any() * 0.06), a: 0.3 + any() * 0.7, d: 3 + f * 0.0034 + any() * 2, p: any() * TAU }))
  const hits = [0, 0.09, 0.21, 0.37, 0.52].map((at, k) => ({ at, force: 1 / (1 + k * 0.7), bend: 0.85 + any() * 0.5 }))
  let low = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const noise = any() * 2 - 1
    low += (noise - low) * 0.24
    let sum = 0
    for (const { at, force, bend } of hits) {
      const own = t - at
      if (own < 0) continue
      for (const { f, a, d, p } of partials) sum += Math.sin(TAU * f * bend * own + p) * a * Math.exp(-own * d * 1.6) * force * 0.2
      sum += low * Math.exp(-own * 34) * force * 1.2
    }
    out[i] = Math.tanh(sum)
  }
  return finish(out, rate, 0.2, 0.85)
}

const boing = (out, rate) => {
  let turn = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate
    const wobble = 1 + 0.34 * Math.sin(TAU * (10 + t * 9) * t) * Math.exp(-t * 2.4)
    turn += (TAU * (150 + 190 * Math.min(1, t * 5)) * wobble) / rate
    out[i] = (Math.sin(turn) + 0.42 * Math.sin(turn * 2.01) + 0.24 * Math.sin(turn * 3.02) * Math.exp(-t * 5)) * Math.exp(-t * 4) * Math.min(1, t / 0.006)
  }
  return finish(out, rate, 0.12, 0.8)
}

const MAKERS = { boom, hiss, clang, boing }

export const render = (name, rate, seed = 1) => MAKERS[name](new Float32Array(Math.round(LASTS[name] * rate)), rate, seed)

const wav = (samples) => {
  const head = Buffer.alloc(44)
  head.write('RIFF', 0)
  head.writeUInt32LE(36 + samples.length * 2, 4)
  head.write('WAVEfmt ', 8)
  head.writeUInt32LE(16, 16)
  head.writeUInt16LE(1, 20)
  head.writeUInt16LE(1, 22)
  head.writeUInt32LE(RATE, 24)
  head.writeUInt32LE(RATE * 2, 28)
  head.writeUInt16LE(2, 32)
  head.writeUInt16LE(16, 34)
  head.write('data', 36)
  head.writeUInt32LE(samples.length * 2, 40)
  const body = Buffer.alloc(samples.length * 2)
  samples.forEach((v, i) => body.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2))
  return Buffer.concat([head, body])
}

const pack = () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const { slots, seconds } = sheet()
  const all = new Float32Array(Math.ceil(seconds * RATE))
  for (const { name, take, start } of slots) all.set(render(name, RATE, take + 1), Math.round(start * RATE))
  const out = path.join(root, 'public/assets/blast/sounds.m4a')
  const done = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'pipe:0', '-c:a', 'aac', '-b:a', '72k', '-movflags', '+faststart', out], { input: wav(all) })
  if (done.status !== 0) throw new Error(String(done.stderr))
  console.log(`${path.relative(root, out)} ${seconds.toFixed(2)} s ${Math.round(fs.statSync(out).size / 1024)} KB`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) pack()
