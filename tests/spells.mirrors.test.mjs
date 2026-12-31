import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

globalThis.self ??= globalThis
const { ACTS, Performer } = await import('../src/people/acting/index.ts')
const { BONES } = await import('../src/people/body/bones.ts')
const { makeLook } = await import('../src/people/draw/wardrobe.ts')
const { dice } = await import('../src/people/mind/dice.ts')
const { bearded, Fitting } = await import('../src/spells/mirrors/look.ts')
const { Pane } = await import('../src/spells/mirrors/pane.ts')
const { depthOf } = await import('../src/spells/mirrors/portal.ts')

const DT = 1 / 60
const pack = JSON.parse(readFileSync('public/assets/biomes/mistico.json'))
const points = pack.points.filter(({ name }) => name === 'mirror')
const panes = points.map((point) => new Pane(point))
const biomes = ['natal', 'serra', 'praia', 'lucas']
const { parts: folk } = JSON.parse(readFileSync('public/assets/people/folk.json'))
const head = (look) => look.parts.filter((part) => /^(nose|hair|beard):/.test(part)).sort()
const close = (a, b, gap = 1e-4) => Math.abs(a - b) < gap

test('mirrors: four doors to the other biomes and four crooked ones', () => {
  assert.deepEqual(panes.filter(({ biome }) => biome).map(({ biome }) => biome).sort(), [...biomes].sort())
  assert.deepEqual(panes.filter(({ quirk }) => quirk).map(({ quirk }) => quirk).sort(), ['crack', 'fat', 'flip', 'thin'])
  for (const { biome, wide, tall, deep } of panes) if (biome) assert.ok(wide > 4 && tall > 4 && deep > 2, 'a car fits')
})

test('mirrors: the double is the same person in the clothes of the other place', () => {
  let changed = 0
  for (const biome of biomes) {
    for (let id = 0; id < 40; id++) {
      const own = makeLook({ biome: 'mistico' }, dice(id * 977 + 11))
      const fit = new Fitting(own, biome, id * 131)
      let frames = 0
      while (!fit.step()) assert.ok(++frames < 60, 'the wardrobe is not searched for ever')
      const { look } = fit
      assert.deepEqual(head(look), head(own), 'same nose, hair and beard')
      assert.equal(look.shape, own.shape)
      assert.equal(look.age, own.age)
      assert.equal(bearded(look), bearded(own))
      for (let i = 0; i < 6; i++) assert.equal(look.tones[i], own.tones[i], 'same skin and hair')
      for (const part of look.parts) assert.ok(folk.includes(part), part)
      if (look.parts.join() !== own.parts.join()) changed++
    }
  }
  assert.ok(changed > 150, `${changed} of 160 change their clothes`)
})

test('mirrors: every point of the body is thrown back by the plane of the glass', () => {
  const luck = dice(77)
  const actor = new Performer(makeLook({ biome: 'mistico' }, dice(3)), 0.4)
  const rows = new Float32Array(BONES * 12)
  const back = new Float32Array(BONES * 12)
  const [real, there, stood] = [{}, {}, {}]
  for (const pane of panes) {
    for (let n = 0; n < 12; n++) {
      Object.assign(actor, { x: pane.at[0] + pane.nx * (1 + luck() * 5) + pane.nz * (luck() - 0.5) * 3, y: pane.at[1] + luck() * 0.3, z: pane.at[2] + pane.nz * (1 + luck() * 5) - pane.nx * (luck() - 0.5) * 3, yaw: luck() * 6 })
      actor.play(n % 2 ? ACTS.cheer : ACTS.bigWave)
      for (let i = 0; i < 20; i++) actor.update(DT)
      actor.write(rows, 0)
      pane.rows(rows, 0, back, 0, BONES)
      pane.spot(actor.x, actor.y, actor.z, there)
      if (!pane.quirk) {
        assert.ok(close(pane.ahead(actor.x, actor.z), -pane.ahead(there.x, there.z)), 'as far behind as in front')
        assert.ok(close(pane.aside(actor.x, actor.z), pane.aside(there.x, there.z)) && close(there.y, actor.y))
      }
      for (let bone = 0; bone < BONES; bone++) {
        const p = [luck() - 0.5, luck() * 1.6, luck() - 0.5, 1]
        const at = (from, row) => p.reduce((sum, v, i) => sum + v * from[bone * 12 + row * 4 + i], 0)
        pane.spot(actor.x + at(rows, 0), actor.y + at(rows, 1), actor.z + at(rows, 2), real)
        pane.spot(actor.x, actor.y, actor.z, stood)
        assert.ok(close(real.x, stood.x + at(back, 0), 1e-3) && close(real.y, stood.y + at(back, 1), 1e-3) && close(real.z, stood.z + at(back, 2), 1e-3), `${pane.biome ?? pane.quirk} bone ${bone}`)
      }
    }
  }
})

test('mirrors: nobody comes out of the glass and nobody leaves the room behind it', () => {
  for (const { deep } of panes) {
    let last = -Infinity
    for (let far = 0; far < 60; far += 0.25) {
      const depth = depthOf(far, deep)
      assert.ok(depth >= last, 'who stands further away is seen further away')
      assert.ok(deep ? depth >= 0 && depth < deep : depth > -0.075 && depth < -0.02, `${depth}`)
      last = depth
    }
  }
})
