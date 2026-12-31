import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { lateness, weld } from '../src/audio/weld.ts'

const folder = new URL('../public/assets/audio/', import.meta.url)
const bank = JSON.parse(fs.readFileSync(new URL('../src/audio/bank.json', import.meta.url), 'utf8'))
const magic = JSON.parse(fs.readFileSync(new URL('../src/audio/magic.json', import.meta.url), 'utf8'))
const RATE = 48000

test('bank: every file exists, is an m4a and the whole set stays under 7.8 MB', () => {
  const files = [...new Set([...Object.values(bank.music), ...Object.values(bank.air), ...Object.values(bank.clips), magic].map(({ file }) => file))]
  assert.deepEqual(files.toSorted(), fs.readdirSync(folder).toSorted())
  let total = 0
  for (const file of files) {
    const data = fs.readFileSync(new URL(file, folder))
    assert.equal(data.toString('latin1', 4, 8), 'ftyp', file)
    total += data.length
  }
  assert.ok(total <= 7_800_000, `${total} bytes`)
})

test('bank: loops have the asked lengths and whole samples at 44.1 and 48 kHz', () => {
  assert.deepEqual(Object.keys(bank.music), ['lucas', 'natal', 'praia', 'serra', 'mistico'])
  for (const { file, seconds } of Object.values(bank.music)) assert.ok(seconds >= 70 && seconds <= 110, file)
  for (const { file, seconds } of Object.values(bank.air)) assert.ok(seconds >= 20 && seconds <= 30, file)
  for (const { file, seconds } of [...Object.values(bank.music), ...Object.values(bank.air)])
    for (const rate of [32000, 44100, 48000]) assert.ok(Math.abs(seconds * rate - Math.round(seconds * rate)) < 1e-6, `${file} at ${rate}`)
})

test('bank: clips never overlap and every impact has two takes or more', () => {
  for (const { file, clips } of Object.values(bank.clips)) {
    const takes = Object.values(clips).flat().toSorted((a, b) => a[0] - b[0])
    for (let i = 1; i < takes.length; i++) assert.ok(takes[i][0] >= takes[i - 1][0] + takes[i - 1][1], `${file} ${i}`)
  }
  for (const kind of ['metal', 'wood', 'stone', 'snow', 'sand', 'plastic', 'ball', 'glass', 'soft']) assert.ok(bank.clips.world.clips[kind].length >= 2, kind)
  assert.equal(bank.clips.world.clips.splash.length, 4)
})

test('weld: a noisy loop closes without a step', () => {
  const seconds = 0.5
  const count = Math.round((seconds + bank.lead * 2) * RATE)
  const tone = Float32Array.from({ length: count }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 220 * (i / RATE - bank.lead))) + (i > count / 2 ? 0.05 : -0.05))
  const { start, end } = weld([tone], RATE, bank.lead, seconds)
  const first = Math.round(start * RATE)
  const last = Math.round(end * RATE)
  assert.equal(last - first, seconds * RATE)
  const usual = 0.5 * 2 * Math.PI * (220 / RATE)
  assert.ok(Math.abs(tone[first] - tone[last - 1]) < usual * 1.2)
})

test('lateness: finds how much a decoder delays the sprite', () => {
  for (const late of [0, 1024, 2112]) {
    const sheet = new Float32Array(RATE)
    sheet[Math.round(0.05 * RATE) + late] = 0.8
    sheet[Math.round(0.4 * RATE)] = 1
    assert.ok(Math.abs(lateness(sheet, RATE, 0.05) * RATE - late) < 1e-6)
  }
  assert.equal(lateness(new Float32Array(RATE), RATE, 0.05), 0)
})
