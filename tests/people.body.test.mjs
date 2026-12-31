import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import { ACTS, DANCES, GAITS, Performer, STYLES } from '../src/people/acting/index.ts'
import { BONE, BONES, REST } from '../src/people/body/bones.ts'
import { readFolk } from '../src/people/draw/folk.ts'
import { CHUNK, cutFolk } from '../src/people/draw/tailor.ts'
import { makeLook } from '../src/people/draw/wardrobe.ts'
import { dice } from '../src/people/mind/dice.ts'

const folder = new URL('../public/assets/people/', import.meta.url)
const meta = JSON.parse(fs.readFileSync(new URL('folk.json', folder), 'utf8'))
const raw = fs.readFileSync(new URL('folk.bin', folder))
const folk = readFolk(meta, raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
const BIOMES = ['lucas', 'natal', 'praia', 'serra', 'mistico']
const POSES = ['idle', 'skate', 'swim', 'lie', 'sitGround', 'sit']
const DT = 1 / 60

const looks = () => {
  const out = []
  for (const biome of BIOMES) for (let i = 0; i < 60; i++) out.push(makeLook({ biome, pose: POSES[i % POSES.length], floor: i % 6 === 3 || i % 6 === 4, child: i % 5 === 0 }, dice(i * 31 + biome.length)))
  return out
}

const handsOf = (actor) => [`hand:${actor.hands[0]}R`, `hand:${actor.hands[1]}L`]
const trianglesOf = (names, level) => names.reduce((sum, name) => sum + (folk.partOf.has(name) ? meta.triangles[folk.partOf.get(name)][level] : 0), 0)

test('os arquivos da gente ficam abaixo de 2 MB e so existe a gente nova', () => {
  const files = fs.readdirSync(folder)
  assert.deepEqual(files.sort(), ['folk.bin', 'folk.json'])
  const total = files.reduce((sum, name) => sum + fs.statSync(new URL(name, folder)).size, 0)
  assert.ok(total < 2e6, `${total}`)
})

test('toda peca que o guarda-roupa pede existe no modelo', () => {
  const missing = new Set()
  for (const look of looks()) for (const name of look.parts) if (!folk.partOf.has(name)) missing.add(name)
  for (const act of [...Object.values(ACTS), ...DANCES]) if (act.item && !folk.partOf.has(act.item)) missing.add(act.item)
  for (const act of Object.values(ACTS)) if (act.halo && !folk.partOf.has(`emote:${act.halo}`)) missing.add(act.halo)
  for (const hand of ['open', 'fist', 'point']) for (const side of 'RL') if (!folk.partOf.has(`hand:${hand}${side}`)) missing.add(hand + side)
  assert.deepEqual([...missing], [])
})

test('todo gesto tem o mesmo molde, para o navegador nunca recompilar no meio do jogo', () => {
  const molds = new Set([...Object.values(ACTS), ...Object.values(GAITS), ...DANCES].map((act) => Object.keys(act).join(' ')))
  assert.equal(molds.size, 1, [...molds].join(' | '))
})

test('os tres niveis de detalhe custam o combinado', (t) => {
  const mean = (level) => {
    const all = looks()
    return all.reduce((sum, look) => sum + trianglesOf([...look.parts, 'hand:openR', 'hand:openL'], level), 0) / all.length
  }
  const [near, middle, far] = [mean(0), mean(1), mean(2)]
  t.diagnostic(`triangulos por pessoa: ${near | 0} perto, ${middle | 0} no meio, ${far | 0} longe`)
  assert.ok(near < 4800, `${near}`)
  assert.ok(middle < 2600, `${middle}`)
  assert.ok(far < 900, `${far}`)
})

test('uma multidao de sessenta nao tem gemeos', () => {
  for (const biome of BIOMES) {
    const seen = new Set()
    for (let i = 0; i < 60; i++) {
      const look = makeLook({ biome }, dice(i * 977 + 11))
      seen.add([...look.parts, look.pattern, ...Array.from(look.tones, (v) => v.toFixed(2))].join())
    }
    assert.equal(seen.size, 60, biome)
  }
})

test('o corte em pedacos guarda todos os triangulos', async () => {
  const cut = await cutFolk(folk)
  folk.levels.forEach((level, n) => {
    const whole = level.index.length / 3
    assert.equal(cut.triangles[n].reduce((a, b) => a + b, 0), whole)
    let filled = 0
    for (let part = 0; part < meta.parts.length; part++) {
      const first = cut.chunks[n][part * 2] * CHUNK
      for (let k = 0; k < cut.triangles[n][part]; k++) if (new Set(cut.seams.subarray((first + k) * 4, (first + k) * 4 + 3)).size === 3) filled++
    }
    assert.ok(filled > whole * 0.995, `${n} ${filled} ${whole}`)
  })
})

const out = new Float32Array(BONES * 12)
const pointOf = (bone, actor, dy = 0) => {
  const o = bone * 12
  const [x, y, z] = [REST[bone * 3], REST[bone * 3 + 1] + dy, REST[bone * 3 + 2]]
  const at = (r) => out[o + r] * x + out[o + r + 1] * y + out[o + r + 2] * z + out[o + r + 3]
  return [at(0) + actor.x, at(4) + actor.y, at(8) + actor.z]
}

const stroll = (style, seconds, turn = 0, floor) => {
  const child = style === 'skip' || style === 'toddle'
  const actor = new Performer(makeLook({ biome: 'serra', child, age: style === 'old' ? 'elder' : style === 'toddle' ? 'tot' : undefined }, dice(style.length * 7)), 0.4)
  actor.walk(style)
  const speed = STYLES[style].speed * (0.55 + 0.45 * Math.min(1, actor.look.shape.tall * actor.look.shape.stride))
  const worst = { slide: 0, sum: 0, count: 0, sink: 0 }
  const last = [null, null]
  for (let i = 0; i < seconds * 60; i++) {
    actor.yaw += turn * DT
    actor.vx = -Math.sin(actor.yaw) * speed
    actor.vz = -Math.cos(actor.yaw) * speed
    actor.x += actor.vx * DT
    actor.z += actor.vz * DT
    if (floor) actor.y = floor(actor.x, actor.z)
    actor.update(DT, floor ? (foot) => (foot.toY = floor(foot.toX, foot.toZ)) : undefined)
    actor.write(out, 0)
    if (i < 60) continue
    for (const [n, foot] of [actor.steps.right, actor.steps.left].entries()) {
      const flat = foot.swing < 0 && Math.abs(foot.pitch) < 0.03
      const now = pointOf(n ? BONE.footL : BONE.footR, actor)
      if (flat && last[n]) {
        const move = Math.hypot(now[0] - last[n][0], now[2] - last[n][2]) / DT
        worst.slide = Math.max(worst.slide, move)
        worst.sum += move
        worst.count++
      }
      last[n] = flat ? now : null
    }
  }
  return { ...worst, mean: worst.sum / worst.count, speed }
}

test('o pe apoiado nao desliza em nenhum jeito de andar', (t) => {
  for (const style of Object.keys(GAITS)) {
    const { mean, slide, count, speed } = stroll(style, 6)
    t.diagnostic(`${style} a ${speed.toFixed(2)} m/s: pe apoiado anda ${(mean * 1000 / 60).toFixed(2)} mm por quadro em media, pior ${(slide * 1000 / 60).toFixed(1)} mm`)
    assert.ok(count > 20, `${style} apoiou ${count}`)
    assert.ok(mean < speed * 0.06 && slide < speed * 0.25, `${style} media ${mean.toFixed(3)} pior ${slide.toFixed(3)} a ${speed.toFixed(2)} m/s`)
  }
})

test('o pe tambem nao desliza em curva e em ladeira', () => {
  const curve = stroll('relaxed', 6, 0.5)
  assert.ok(curve.mean < curve.speed * 0.05, `${curve.mean}`)
  const hill = stroll('relaxed', 6, 0, (x, z) => z * 0.25)
  assert.ok(hill.mean < hill.speed * 0.06, `${hill.mean}`)
})

test('nenhum gesto e nenhuma troca de gesto quebra a pose', () => {
  const acts = [...Object.entries(ACTS), ...DANCES.map((act, i) => [`dance${i}`, act])]
  const luck = dice(5)
  for (const child of [false, true]) {
    const actor = new Performer(makeLook({ biome: 'lucas', child }, luck), 0.3)
    let last = null
    for (let i = 0; i < 160; i++) {
      const [name, act] = acts[Math.floor(luck() * acts.length)]
      actor.again(act, 1)
      if (luck() < 0.3) actor.layer(ACTS.greet, 0.5)
      const count = 8 + Math.floor(luck() * 60)
      for (let n = 0; n < count; n++) {
        actor.update(DT)
        actor.write(out, 0)
        for (let k = 0; k < out.length; k++) assert.ok(Number.isFinite(out[k]) && Math.abs(out[k]) < 6, `${name} ${k} ${out[k]}`)
        const head = pointOf(BONE.head, actor)
        if (last && n) assert.ok(Math.hypot(head[0] - last[0], head[1] - last[1], head[2] - last[2]) < 0.16, `${name}: a cabeca pulou ${Math.hypot(head[0] - last[0], head[1] - last[1], head[2] - last[2]).toFixed(3)} m`)
        last = head
      }
    }
  }
})

test('as maos trocam por malhas que existem', () => {
  const actor = new Performer(makeLook({ biome: 'lucas' }, dice(3)), 0.2)
  for (const act of Object.values(ACTS)) {
    actor.play(act)
    actor.update(DT)
    for (const name of handsOf(actor)) assert.ok(folk.partOf.has(name), name)
  }
})
