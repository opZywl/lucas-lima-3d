import assert from 'node:assert/strict'
import test from 'node:test'
const { life, print } = await import('../dev/dragoes.breu.life.mjs')
const { hours } = await import('../dev/dragoes.breu.horas.mjs')
const { DT, TRACKS, kit, play } = await import('../dev/dragoes.breu.acts.mjs')
const { layout } = await import('../dev/dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')

const PLACES = (process.env.LUGARES ?? 'lucas,praia,serra,natal').split(',')

for (const name of PLACES)
  test(`an hour of his life while somebody drives through ${name}`, async () => {
    const found = await life(name, { minutes: 60, seed: 3 })
    print(name, found)
    assert.ok(found.first < 120, `first seen after ${found.first.toFixed(0)} s`)
    assert.ok(found.wait < 240, `waited ${found.wait.toFixed(0)} s`)
    assert.ok(found.met.length > 24, `only ${found.met.length} meetings`)
    assert.ok(Object.keys(found.acts).length >= 8, Object.keys(found.acts).join())
    assert.deepEqual(found.twice, [], 'the same act twice running')
    assert.deepEqual(found.solid, [], 'opened inside something')
    assert.ok(found.pace < 78, `${found.pace.toFixed(0)} m/s in ${found.where}`)
    assert.ok(found.turn < 5.4, `turned at ${found.turn.toFixed(1)} rad/s in ${found.spun}`)
    assert.ok(found.near > 9, `came as near as ${found.near.toFixed(1)} m in ${found.close}`)
    assert.ok(found.touch < 1.8, `touched something for ${found.touch.toFixed(2)} s ${[...found.spots.keys()].join(' ')}`)
    assert.equal(found.rover, 0, 'flew into a balloon')
    assert.ok(found.cost < 0.1, `${found.cost.toFixed(3)} ms per frame`)
  })

test('whatever the lot decides, he never stays away for four minutes', async () => {
  const found = await hours(Number(process.env.HORAS ?? 8), ['serra', 'natal'], 4, 21)
  for (const { place, seed, wait } of found) assert.ok(wait < 240, `${place} ${seed}: waited ${wait.toFixed(0)} s`)
})

test('along the tall trees of the serra he passes above every crown', () => {
  const { realm, field } = kit
  const road = layout.roads.ring_nw.points.filter(([x]) => x < -190).map(([x, , z]) => [x, field.floor(x, z), z])
  TRACKS.trees = { points: road, speed: 13 }
  TRACKS.back = { points: [...road].reverse(), speed: 13 }
  const crowns = []
  let flights = 0
  for (const name of ['soar', 'glide', 'loom'])
    for (const track of ['trees', 'back'])
      for (let from = 0.01; from < 0.96; from += 1 / 61) {
        const breu = new Breu(realm)
        let inside = 0
        const { began } = play(breu, name, track, {
          from,
          watch: (_, { body, flyer, bolting }) => {
            const [x, y, z] = flyer.spot
            if (!bolting && body.standing < 0.3 && body.fade < 0.9 && field.cover(x, z, 1.9) < 40 && field.shuts(x, y, z)) inside += DT
          }
        })
        breu.dispose()
        flights += began ? 1 : 0
        if (inside > 0.1) crowns.push(`${name} ${track} ${from.toFixed(2)}: ${inside.toFixed(2)} s`)
      }
  delete TRACKS.trees
  delete TRACKS.back
  assert.ok(flights > 90, `only ${flights} flights`)
  assert.deepEqual(crowns, [])
})
