import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Magic, SOUNDS } from '../src/audio/magic.ts'

const sheet = JSON.parse(fs.readFileSync(new URL('../src/audio/magic.json', import.meta.url), 'utf8'))
const NONE = { lucas: 1, natal: 0, praia: 0, serra: 0, mistico: 0 }
const HERE = { ...NONE, lucas: 0, mistico: 1 }
const spot = (x, z, y = 16) => ({ x, y, z })
const EAR = spot(193, 5)

const setup = () => {
  const magic = new Magic()
  const heard = []
  const learned = []
  magic.bind({ play: (name, { position, ...rest }) => heard.push({ name, ...rest }) > 0, learn: (book) => learned.push(book.file), hollow: ({ x }) => (x > 400 ? 1 : 0) })
  const step = (dt = 1, { ear = EAR, weights = HERE, tunnel = 0, woods = 0 } = {}) => magic.update(ear, ear, weights, tunnel, woods, dt)
  return { magic, heard, learned, step }
}

test('magic: every name of the list has a sound and every sound a name', () => {
  assert.deepEqual(Object.keys(sheet.clips).toSorted(), Object.keys(SOUNDS).toSorted())
  for (const [name, { near, reach, volume }] of Object.entries(SOUNDS)) assert.ok(near > 0 && reach > near * 2 && volume > 0 && volume <= 1, name)
  for (const [name, pace] of Object.entries(sheet.pace)) assert.ok(sheet.clips[name] && pace >= 0.5 && pace < 1, name)
})

test('magic: the sheet is there, stays under 420 kB and its takes never overlap', () => {
  const data = fs.readFileSync(new URL(`../public/assets/audio/${sheet.file}`, import.meta.url))
  assert.equal(data.toString('latin1', 4, 8), 'ftyp')
  assert.ok(data.length < 420_000, `${data.length} bytes`)
  const takes = Object.values(sheet.clips).flat().toSorted((a, b) => a[0] - b[0])
  for (let i = 1; i < takes.length; i++) assert.ok(takes[i][0] >= takes[i - 1][0] + takes[i - 1][1], `${i}`)
})

test('magic: asked too early or without a stage it stays quiet', () => {
  assert.equal(new Magic().play('howl', { position: EAR }), false)
  const { magic, heard, learned, step } = setup()
  assert.equal(magic.play('howl', { position: EAR }), false)
  step(1, { ear: spot(0, 61), weights: NONE })
  assert.deepEqual([heard.length, learned.length], [0, 0])
})

test('magic: the sheet is asked for once, close to the biome', () => {
  const { magic, learned, step } = setup()
  step(1, { ear: spot(40, 0), weights: NONE })
  assert.equal(learned.length, 0)
  step(1, { ear: spot(70, 0), weights: NONE })
  step()
  magic.fetch()
  assert.deepEqual(learned, ['magic.m4a'])
})

test('magic: far sounds are softer and duller, and out of reach they are never played', () => {
  const { magic, heard, step } = setup()
  step()
  assert.equal(magic.play('letter', { position: spot(193, 40) }), false)
  for (const away of [0, 60, 200, 330]) {
    assert.equal(magic.play('whistle', { position: spot(193, 5 + away), take: 0 }), true, `${away} m`)
    step(9)
  }
  assert.equal(magic.play('whistle', { position: spot(193, 400) }), false)
  const tones = heard.map(({ tone }) => tone)
  const volumes = heard.map(({ volume }) => volume)
  assert.deepEqual(tones, tones.toSorted((a, b) => b - a))
  assert.ok(tones[0] > 19000 && tones[3] < 4000, tones.join(' '))
  assert.ok(volumes[2] > volumes[3] && volumes[0] === SOUNDS.whistle.volume, volumes.join(' '))
})

test('magic: slowed clips keep their pitch and their real length', () => {
  const { magic, heard, step } = setup()
  step()
  magic.play('howl', { take: 1, rate: 1.1 })
  assert.ok(Math.abs(heard[0].rate - 1.1 * sheet.pace.howl) < 1e-9)
  assert.equal(heard[0].take, 1)
  assert.ok(Math.abs(magic.seconds('howl', 1) - sheet.clips.howl[1][1] / sheet.pace.howl) < 1e-9)
  assert.equal(magic.takes('howl'), sheet.clips.howl.length)
})

test('magic: a flock never takes all the voices, a story sound still gets through', () => {
  const { magic, heard, step } = setup()
  step()
  const small = ['owlWings', 'frog', 'pop', 'pageTurn', 'bookFlutter', 'broomSwish', 'carpetFlap', 'chainClink', 'sheepBaa']
  let said = 0
  for (let round = 0; round < 6; round++) {
    for (const name of small) said += magic.play(name, { position: EAR }) ? 1 : 0
    step(0.07)
  }
  assert.ok(said <= 14, `${said} at once`)
  assert.equal(magic.play('howl', { position: EAR }), true)
  assert.equal(magic.play('howl', { position: EAR }), false)
  assert.equal(heard.at(-1).name, 'howl')
  step(12)
  assert.equal(magic.play('frog', { position: EAR }), true)
})

test('magic: a story sound asks the music for room while it lasts, a small or far one does not', () => {
  const { magic, step } = setup()
  step()
  magic.play('chainClink', { position: EAR })
  assert.equal(magic.told, 0)
  magic.play('howl', { position: EAR, take: 0 })
  assert.equal(magic.told, 1)
  assert.equal(magic.since('howl'), 0)
  step(magic.seconds('howl', 0) * 0.7)
  assert.equal(magic.told, 1)
  step(magic.seconds('howl', 0) * 0.2)
  assert.equal(magic.told, 0)
  step(20)
  assert.ok(magic.since('howl') > 20)
  magic.play('howl', { position: spot(193, 330) })
  assert.equal(magic.told, 0)
})

test('magic: takes change from one call to the next', () => {
  const { magic, heard, step } = setup()
  step()
  for (let i = 0; i < 30; i++) {
    magic.play('chuff', { position: EAR })
    step(2)
  }
  const takes = heard.map(({ take }) => take)
  assert.ok(takes.every((take, i) => i === 0 || take !== takes[i - 1]))
  assert.equal(new Set(takes).size, 4)
})

test('magic: a tunnel closes the ear to what is outside, the forest only dulls it', () => {
  const { magic, heard, step } = setup()
  for (const state of [{}, { woods: 1 }, { tunnel: 1 }]) {
    step(9, state)
    magic.play('howl', { position: spot(193, 85), take: 0 })
  }
  const [open, forest, tunnel] = heard
  assert.ok(forest.tone < open.tone && forest.volume === open.volume)
  assert.ok(tunnel.tone < forest.tone && tunnel.volume < open.volume * 0.5)
  step(9, { tunnel: 1 })
  magic.play('whistle', { position: EAR })
  assert.equal(heard.at(-1).volume, SOUNDS.whistle.volume)
})

test('magic: whatever sounds inside the same tunnel is not muffled', () => {
  const { magic, heard, step } = setup()
  const ear = spot(410, 5)
  for (const [x, tunnel] of [[450, 0], [450, 1], [370, 1]]) {
    step(9, { ear, tunnel })
    magic.play('chuff', { position: spot(x, 5), take: 0 })
  }
  const [open, inside, outside] = heard
  assert.deepEqual(inside, open)
  assert.ok(outside.volume < open.volume * 0.5 && outside.tone < open.tone * 0.3)
})

test('magic: the engine that pulls the visitor along settles to a softer level, one that passes by does not', () => {
  const { magic, heard, step } = setup()
  step()
  const follow = (seconds, place) => {
    const levels = []
    for (let t = 0; t < seconds; t += 0.25) {
      step(0.25)
      assert.ok(magic.play('chuff', { position: place(t) }))
      levels.push(heard.at(-1).volume)
    }
    return levels
  }
  const aboard = follow(25, (t) => spot(207 + Math.sin(t), 5))
  assert.ok(aboard.at(-1) < aboard[0] * 0.5 && aboard.at(-1) > aboard[0] * 0.4, `${aboard.at(-1) / aboard[0]}`)
  assert.ok(aboard.every((level, i) => i === 0 || Math.abs(level - aboard[i - 1]) < aboard[0] * 0.04))
  step(20)
  const passing = follow(7, (t) => spot(203, 5 + (t - 3.5) * 11.8))
  assert.ok(Math.min(...passing) > aboard[0] * 0.85, `${Math.min(...passing) / aboard[0]}`)
})
