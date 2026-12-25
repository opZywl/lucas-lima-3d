import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { type ClipName, GameAudio } from '../src/audio/audio.ts'
import bank from '../src/audio/bank.json' with { type: 'json' }
import { SURFACE_FEEL } from '../src/audio/surfaces.ts'
import { Events } from '../src/core/events.ts'
import { BIOMES, type BiomeId, type GameEvents, type ImpactKind, type Surface } from '../src/types.ts'
import { createPedals, PretendCar } from './audio.car.ts'
import { checks, createClimate } from './audio.check.ts'

const query = new URLSearchParams(location.search)
const app = document.querySelector<HTMLElement>('#app')!

type Child = Node | string
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}, ...children: Child[]) => {
  const node = document.createElement(tag)
  for (const [key, value] of Object.entries(props)) key.startsWith('on') || key in node ? ((node as any)[key] = value) : node.setAttribute(key, String(value))
  node.append(...children)
  return node
}
const card = (size: string, title: string, ...children: Child[]) => {
  const node = h('section', { className: `card ${size}` }, h('h2', {}, title), ...children)
  app.append(node)
  return node
}
const button = (text: string, onclick: () => void, solid = false) => h('button', { type: 'button', className: solid ? 'solid' : '', onclick }, text)

const slider = (text: string, value: number, max: number, apply: (value: number) => void, show = (v: number) => v.toFixed(2)) => {
  const output = h('output', {}, show(value))
  const input = h('input', { type: 'range', min: 0, max, step: max / 200, value })
  const set = (next: number) => {
    input.value = String(next)
    output.value = show(next)
  }
  input.oninput = () => {
    output.value = show(input.valueAsNumber)
    apply(input.valueAsNumber)
  }
  return { node: h('label', { className: 'row' }, h('span', {}, text), input, output), set }
}

const events = new Events()
const camera = new PerspectiveCamera(50, 1, 0.1, 2000)
const audio = new GameAudio({ events, camera })
const car = new PretendCar()
const pedals = createPedals()
const climate = createClimate('lucas')
const emit = <K extends keyof GameEvents>(name: K, ...payload: GameEvents[K] extends void ? [] : [GameEvents[K]]) => events.emit(name, ...payload)

let distance = 9
let force = 0.7
let found = 0
let passed = 0
const GATES = 8
let manual = false
const revs = { rpm: 0.12, load: 0 }
const spot = () => new Vector3(car.state.position.x, 0, car.state.position.z)

const status = h('output', { className: 'meta' }, 'parado')
const start = button('Ligar', () => emit('start'), true)
app.append(h('header', { className: 'card wide bar' }, h('h1', {}, 'Áudio'), start, button('Silenciar', () => silence()), h('span', { className: 'push' }), status))
let muted = false
const silence = () => audio.mute((muted = !muted))

const wave = h('canvas', { width: 1300, height: 300 })
const meter = h('output', { className: 'meta' }, '')
card('two', 'Saída', wave, meter)

const presets = h('div', { className: 'bar' })
const weights = BIOMES.map((id) => slider(id, climate.weights[id], 1, (value) => ((climate.weights[id] = value), balance(id))))
const show = () => BIOMES.forEach((id, i) => weights[i].set(climate.weights[id]))
const balance = (fixed: BiomeId) => {
  const rest = BIOMES.filter((id) => id !== fixed)
  const sum = rest.reduce((total, id) => total + climate.weights[id], 0)
  for (const id of rest) climate.weights[id] = sum > 0 ? (climate.weights[id] / sum) * (1 - climate.weights[fixed]) : (1 - climate.weights[fixed]) / 3
  show()
}
for (const id of BIOMES)
  presets.append(
    button(id, () => {
      for (const other of BIOMES) climate.weights[other] = other === id ? 1 : 0
      emit('travel', { biome: id })
      show()
    })
  )
card(
  'third',
  'Lugar',
  presets,
  ...weights.map(({ node }) => node),
  slider('túnel', 0, 1, (value) => (audio.tunnel = value)).node,
  slider('música', 0.6, 1, (value) => audio.setVolume('music', value)).node,
  slider('efeitos', 0.8, 1, (value) => audio.setVolume('effects', value)).node
)

const gauge = h('output', { className: 'meta' }, '')
const surfaces = h('select', { onchange: () => (pedals.surface = surfaces.value as Surface) }, ...Object.keys(SURFACE_FEEL).map((name) => h('option', { value: name }, name)))
const throttle = slider('acelerador', 0, 1, (value) => (pedals.throttle = value))
const hands = h('button', { type: 'button', 'aria-pressed': 'false', onclick: () => hands.setAttribute('aria-pressed', String((manual = !manual))) }, 'Giro manual')
card(
  'half',
  'Carro',
  h('div', { className: 'bar' }, surfaces, button('Turbo', () => (pedals.boost = !pedals.boost)), button('No ar', () => (car.state.airborne = !car.state.airborne)), hands),
  throttle.node,
  slider('freio', 0, 1, (value) => (pedals.brake = value)).node,
  slider('derrapagem', 0, 1, (value) => (pedals.slip = value)).node,
  slider('água', 0, 1, (value) => (car.state.submerged = value)).node,
  slider('giro', 800, 6500, (value) => (revs.rpm = value / 6500), (v) => v.toFixed(0)).node,
  slider('carga', 0, 1, (value) => (revs.load = value)).node,
  slider('distância', 9, 200, (value) => (distance = Math.max(2, value)), (v) => `${v.toFixed(0)} m`).node,
  gauge
)

const kinds = Object.keys(bank.clips.world.clips).filter((name) => ['metal', 'wood', 'stone', 'snow', 'sand', 'plastic', 'ball', 'glass', 'soft'].includes(name)) as ImpactKind[]
const others = [...Object.keys(bank.clips.world.clips).filter((name) => !kinds.includes(name as ImpactKind)), ...Object.keys(bank.clips.signal.clips)] as ClipName[]
card(
  'half',
  'Efeitos',
  slider('força', force, 1, (value) => (force = value)).node,
  h('div', { className: 'bar' }, ...kinds.map((kind) => button(kind, () => emit('impact', { kind, force, position: spot() })))),
  h('h2', { style: 'margin-top:14px' }, 'Eventos'),
  h(
    'div',
    { className: 'bar' },
    button('buzina', () => emit('horn')),
    button('água', () => emit('splash', { force, position: spot() })),
    button('coleta', () => emit('collect', { id: `${found}`, found: ++found, total: 12 })),
    button('gol', () => emit('goal', { count: 1 })),
    button('strike', () => emit('strike', { pins: Math.round(force * 10) })),
    button('largada', () => emit('gate', { passed: (passed = 0), total: GATES })),
    button('portal', () => emit('gate', { passed: (passed = (passed % GATES) + 1), total: GATES })),
    button('volta', () => emit('lap', { seconds: 61, best: 58 })),
    button('recorde', () => emit('lap', { seconds: 57, best: 57 })),
    button('salto', () => emit('jump', { meters: 14, seconds: 1.1, record: false })),
    button('painel', () => emit('panel', { request: { kind: 'about' } })),
    button('fechar painel', () => emit('panel', { request: null })),
    button('voltar à pista', () => emit('respawn'))
  ),
  h('h2', { style: 'margin-top:14px' }, 'Tudo do banco'),
  h('div', { className: 'bar' }, ...others.map((name) => button(name, () => audio.play(name))))
)

const body = h('tbody')
card('wide', 'Arquivos', h('div', { className: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ...['arquivo', 'tamanho', 'duração', 'uso'].map((text) => h('th', {}, text)))), body)))
const list: [string, string, string][] = [
  ...Object.values(bank.music).map(({ file, seconds }): [string, string, string] => [file, `${seconds.toFixed(2)} s`, 'música']),
  ...Object.values(bank.air).map(({ file, seconds }): [string, string, string] => [file, `${seconds.toFixed(2)} s`, 'ambiente']),
  ...Object.values(bank.clips).map((sheet): [string, string, string] => [sheet.file, `${Object.values(sheet.clips).reduce((sum, takes) => sum + takes.length, 0)} sons`, 'efeitos'])
]
let bytes = 0
for (const [file, length, use] of list) {
  const size = h('td', {}, '')
  body.append(h('tr', {}, h('td', {}, file), size, h('td', {}, length), h('td', {}, use)))
  void fetch(`/assets/audio/${file}`, { method: 'HEAD' }).then((response) => {
    const own = Number(response.headers.get('content-length'))
    bytes += own
    size.textContent = `${(own / 1024).toFixed(0)} KB`
  })
}

const ink = wave.getContext('2d', { willReadFrequently: false })!
const HIGH = 230
let bins: Float32Array<ArrayBuffer> | null = null
let samples: Float32Array<ArrayBuffer> | null = null
let peak = 0
let smooth = 0
ink.fillStyle = '#0b0a0b'
ink.fillRect(0, 0, wave.width, wave.height)

const draw = () => {
  const node = audio.monitor
  if (!node) return
  if (!bins || !samples) {
    node.fftSize = 4096
    node.smoothingTimeConstant = 0
    node.minDecibels = -120
    bins = new Float32Array(node.frequencyBinCount)
    samples = new Float32Array(node.fftSize)
  }
  node.getFloatFrequencyData(bins)
  node.getFloatTimeDomainData(samples)
  let energy = 0
  let top = 0
  for (let i = samples.length - 1024; i < samples.length; i++) {
    energy += samples[i] * samples[i]
    top = Math.max(top, Math.abs(samples[i]))
  }
  smooth += (energy / 1024 - smooth) * 0.12
  peak = Math.max(peak * 0.985, top)
  const { width, height } = wave
  ink.drawImage(wave, -2, 0)
  for (let y = 0; y < HIGH; y += 2) {
    const hz = 30 * (18000 / 30) ** (1 - y / HIGH)
    const level = bins[Math.min(bins.length - 1, Math.round((hz * node.fftSize) / node.context.sampleRate))]
    const heat = Math.max(0, Math.min(1, (level + 100) / 70))
    ink.fillStyle = `rgb(${255 * heat} ${255 * heat * heat} ${255 * Math.max(heat ** 4, 0.35 * Math.sin(heat * Math.PI))})`
    ink.fillRect(width - 2, y, 2, 2)
  }
  const at = (value: number) => height - 6 - Math.max(0, (20 * Math.log10(value + 1e-6) + 60) / 60) * (height - HIGH - 14)
  ink.fillStyle = '#0b0a0b'
  ink.fillRect(width - 2, HIGH, 2, height - HIGH)
  ink.fillStyle = '#fafafa'
  ink.fillRect(width - 2, at(Math.sqrt(smooth)), 2, height - at(Math.sqrt(smooth)))
  ink.fillStyle = '#a1a1aa'
  ink.fillRect(width - 2, at(peak), 2, 2)
  const db = (value: number) => `${(20 * Math.log10(value + 1e-6)).toFixed(1)} dBFS`
  meter.value = `média ${db(Math.sqrt(smooth))}   pico ${db(peak)}   música ${BIOMES.map((id) => `${id} ${audio.levels[id].toFixed(2)}`).join('  ')}`
}

let before = performance.now()
const frame = { dt: 0, time: 0 }
const step = () => {
  const now = performance.now()
  frame.dt = Math.min(0.05, (now - before) / 1000)
  before = now
  frame.time += frame.dt
  car.update(frame.dt, pedals)
  if (manual) Object.assign(car.state, revs, { throttle: revs.load })
  camera.position.set(0, 3, distance)
  camera.lookAt(0, 1, 0)
  camera.updateMatrixWorld()
  audio.update(frame, car.state, climate)
  const { state } = car
  gauge.value = `${(state.speed * 3.6).toFixed(0)} km/h   marcha ${state.gear}   ${(state.rpm * 6500).toFixed(0)} rpm   carga ${state.load.toFixed(2)}`
  status.value = `${audio.running ? 'tocando' : 'parado'}, ${(bytes / 1e6).toFixed(2)} MB no total`
  draw()
  requestAnimationFrame(step)
}
step()

Object.assign(window, { __audio: audio, __checks: checks, __events: events })

if (query.has('auto')) {
  emit('start')
  void audio.unlock().then(() => {
    setTimeout(() => ((pedals.throttle = 1), throttle.set(1)), 1800)
    setTimeout(() => ((pedals.throttle = 0), throttle.set(0)), 6500)
    setTimeout(() => emit('horn'), 7400)
    setTimeout(() => (window.__ready = true), 9000)
  })
} else window.__ready = true
