import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import test from 'node:test'
import '../dev/santuario.hook.mjs'

const { openRig, FLOOR, DT } = await import('../dev/lair.rig.ts')
const root = new URL('../', import.meta.url)
const voice = JSON.parse(readFileSync(new URL('src/lair/voice.json', root)))

let opened = null
const room = async () => {
  opened ??= openRig().then(async (rig) => (assert.equal(await rig.ready(), true), rig))
  return opened
}
const listen = (rig, seconds, wish = {}) => {
  rig.said.length = 0
  for (let t = 0; t < seconds; t += DT) {
    rig.input(typeof wish === 'function' ? wish(t) : wish)
    rig.step()
  }
  return rig.said.reduce((sum, name) => ({ ...sum, [name]: (sum[name] ?? 0) + 1 }), {})
}

const books = (folder, out = []) => {
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory()) books(new URL(`${entry.name}/`, folder), out)
    else if (entry.name.endsWith('.json') && !(entry.name === 'voice.json' && folder.href.endsWith('/lair/')) && statSync(new URL(entry.name, folder)).size < 200_000) out.push(new URL(entry.name, folder))
  }
  return out
}
const names = (value, out = new Set()) => {
  if (!value || typeof value !== 'object') return out
  if (value.clips && !Array.isArray(value.clips)) for (const [name, clip] of Object.entries(value.clips)) if (Array.isArray(clip)) out.add(name)
  for (const inner of Object.values(value)) names(inner, out)
  return out
}

test('no sound of the lair shares a name with a sound of somebody else', () => {
  const taken = new Set()
  for (const book of books(new URL('src/', root))) names(JSON.parse(readFileSync(book, 'utf8')), taken)
  assert.ok(taken.size > 40, `${taken.size} names found`)
  assert.deepEqual(Object.keys(voice.clips).filter((name) => taken.has(name)), [])
  assert.ok(statSync(new URL(`public/assets/sky/${voice.file}`, root)).size < 260_000)
})

test('the wind sings in the teeth, water drips inside, and he only breathes when he is home', async () => {
  const rig = await room()
  rig.put(0, FLOOR + 0.6, 12, Math.PI)
  rig.breu.home = false
  listen(rig, 2)
  const alone = listen(rig, 30)
  assert.ok(alone.gale >= 5 && alone.gale <= 8, JSON.stringify(alone))
  assert.ok(alone.plink >= 6, JSON.stringify(alone))
  assert.ok(alone.crack >= 1, JSON.stringify(alone))
  assert.ok(!alone.slumber, JSON.stringify(alone))
  assert.ok(rig.world.audio.tunnel > 0.5, `echo ${rig.world.audio.tunnel}`)
  rig.breu.home = true
  const both = listen(rig, 33)
  assert.ok(both.slumber >= 5 && both.slumber <= 7, JSON.stringify(both))
  rig.breu.home = false
})

test('the ice roars on the way down, the snow swallows the car, and the echo stays behind', async () => {
  const rig = await room()
  rig.put(5, FLOOR + 0.6, 37, -Math.PI / 2)
  const heard = listen(rig, 12, { throttle: 1 })
  assert.ok(heard.rush >= 4, JSON.stringify(heard))
  assert.equal(heard.flump, 1)
  assert.equal(rig.world.audio.tunnel, 0)
  rig.put(-300, 60, 300)
  const away = listen(rig, 20)
  assert.deepEqual(Object.keys(away).filter((name) => name in voice.clips), [])
})
