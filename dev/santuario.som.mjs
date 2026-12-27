import { chromium } from '@playwright/test'
import { slot } from '../tools/lock.mjs'
const release = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio'] })
const tab = await browser.newPage()
tab.on('pageerror', (e) => console.log('ERRO', e.message.slice(0, 300)))
await tab.goto('http://localhost:5199/dev/audio.html', { waitUntil: 'domcontentloaded', timeout: 40000 })
const report = await tab.evaluate(async () => {
  const { Shelf } = await import('/src/audio/shelf.ts')
  const { Voices } = await import('/src/audio/voices.ts')
  const { assetUrl } = await import('/src/core/assets.ts')
  const RATE = 48000
  const load = async (file) => (await window.fetch(assetUrl(`audio/${file}`))).arrayBuffer()
  const organ = (chord, volume, near, tone) => chord.map((rate) => ['horn', { rate, volume, near, tone }])
  const say = (name, volume, rate, near, tone) => [name, { rate, volume, near, ...(tone ? { tone } : {}) }]
  const creaks = (n) => Array.from({ length: n }, (_, i) => say(i % 2 ? 'wood' : 'stone', 0.5, 0.24 + (i / n) * 0.2, 45, 900))
  const inhale = [...organ([0.13], 0.6, 90, 260), say('splash', 1, 0.45, 70), ...creaks(3)]
  const chord = organ([0.105, 0.14, 0.158, 0.21, 0.28], 1.4, 260, 2400)
  const busy = Array.from({ length: 7 }, (_, i) => [3.6 + i * 0.35, [say('splash', 0.5, 1, 14)]])
  const cues = {
    olho: [[0, [...organ([0.17], 0.8, 60, 300), say('stone', 0.7, 0.4, 40)]]],
    resposta: [[0, [...organ([0.21, 0.264, 0.315, 0.42], 0.95, 90, 1500), ...creaks(5)]]],
    rugido: [[0, inhale], [2.55, [...creaks(3), say('thump', 0.6, 0.24, 220), ...organ([0.105, 0.14, 0.158, 0.21], 0.72, 260, 2400)]], ...[2.6, 3.3, 4.1, 4.75, 5.5, 6.2].map((at, i) => [at, organ([0.297, 0.42, 0.59].map((rate) => rate + [0.02, 0.08, 0, 0.05, 0.09, 0.03][i]), 0.62, 240, 5200)])],
    buzina_do_carro: [[0, [say('horn', 0.8, 1, 9)]]]
  }
  const out = {}
  for (const [name, script] of Object.entries(cues)) {
    const seconds = 13
    const context = new OfflineAudioContext(2, RATE * seconds, RATE)
    const shelf = new Shelf(context, load, false)
    await shelf.sprites()
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = -8; limiter.knee.value = 8; limiter.ratio.value = 16; limiter.attack.value = 0.003; limiter.release.value = 0.2
    const bus = context.createGain()
    bus.gain.value = 0.8
    bus.connect(limiter).connect(context.destination)
    const voices = new Voices(context, shelf, bus, bus)
    const far = name === 'buzina_do_carro' ? 5 : 60
    const fire = (list) => { for (const [clip, options] of list) voices.play(clip, { ...options, take: 0, position: { x: 0, y: 4, z: clip === 'splash' && options.near === 14 ? -6 : -far } }) }
    for (const [at, list] of script) if (at) void context.suspend(at).then(() => { fire(list); void context.resume() })
    fire(script[0][1])
    const buffer = await context.startRendering()
    const data = buffer.getChannelData(0)
    let peak = 0
    let when = 0
    for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > peak) [peak, when] = [Math.abs(data[i]), i / RATE]
    const loud = []
    for (let s = 0; s < seconds; s++) { let sum = 0; for (let i = s * RATE; i < (s + 1) * RATE; i++) sum += data[i] ** 2; loud.push(+(10 * Math.log10(sum / RATE + 1e-12)).toFixed(0)) }
    const size = 16384
    const spectrum = (at) => {
    const from = Math.floor(at * RATE)
    const bands = {}
    let total = 0
    for (const [low, high] of [[20, 60], [60, 120], [120, 250], [250, 500], [500, 1000], [1000, 3000]]) {
      let power = 0
      const step = Math.max(RATE / size, (high - low) / 40)
      for (let f = low; f < high; f += step) { let re = 0, im = 0; for (let i = 0; i < size; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size); const p = (2 * Math.PI * f * i) / RATE; re += data[from + i] * w * Math.cos(p); im -= data[from + i] * w * Math.sin(p) } power += re * re + im * im }
      bands[`${low}-${high}`] = power; total += power
    }
    return Object.entries(bands).map(([k, v]) => `${k}:${Math.round((100 * v) / (total || 1))}%`).join(' ')
    }
    out[name] = { pico: `${peak.toFixed(2)} em ${when.toFixed(2)}s`, dB_por_segundo: loud.join(' '), graves: script.length > 1 ? `inicio ${spectrum(3)} | meio ${spectrum(5.2)}` : spectrum(0.5) }
  }
  return out
})
await browser.close()
release?.()
for (const [name, { pico, dB_por_segundo, graves }] of Object.entries(report)) console.log(`${name}: pico ${pico} | ${dB_por_segundo} | ${graves}`)
process.exit(0)
