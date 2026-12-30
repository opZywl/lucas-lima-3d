import test from 'node:test'
import assert from 'node:assert/strict'
import RAPIER from '@dimforge/rapier3d-compat'

const { Scope } = await import(process.env.SCOPE ?? '../src/physics/scope.ts')

await RAPIER.init()

const SOLID = 0x0001
const SLENDER = 0x0002
const LAND = 900

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647

class Plain {
  list = []

  add(collider, x, z, reach) {
    this.list.push({ collider, x, z, reach })
  }

  remove(handle) {
    const at = this.list.findIndex(({ collider }) => collider.handle === handle)
    const last = this.list.pop()
    if (at < this.list.length) this.list[at] = last
  }

  cast(ray, max, solid, meets, found, ignore) {
    let best = found?.timeOfImpact ?? max
    let hit = found && { handle: found.collider.handle, time: best, normal: { ...found.normal } }
    const { origin, dir } = ray
    const size = dir.x ** 2 + dir.z ** 2
    for (const { collider, x, z, reach } of this.list) {
      if (collider.isEnabled() || collider.handle === ignore) continue
      const along = size > 1e-9 ? Math.min(best, Math.max(0, ((x - origin.x) * dir.x + (z - origin.z) * dir.z) / size)) : 0
      if ((x - origin.x - dir.x * along) ** 2 + (z - origin.z - dir.z * along) ** 2 > reach * reach) continue
      if (!((collider.collisionGroups() >>> 16) & meets & 0xffff)) continue
      const near = collider.castRayAndGetNormal(ray, best, solid)
      if (!near || near.timeOfImpact >= best) continue
      best = near.timeOfImpact
      hit = { handle: collider.handle, time: best, normal: { x: near.normal.x, y: near.normal.y, z: near.normal.z } }
    }
    return hit
  }
}

const shapes = (R, roll) => {
  const size = roll() < 0.06 ? 30 + roll() * 60 : 0.3 + roll() * 6
  const tall = 0.4 + roll() * 9
  const turn = roll() * Math.PI * 2
  const kind = Math.floor(roll() * 4)
  if (kind === 0) return { desc: R.ColliderDesc.ball(size), reach: size }
  if (kind === 1) return { desc: R.ColliderDesc.cylinder(tall, size), reach: Math.hypot(size, tall) }
  if (kind === 2) return { desc: R.ColliderDesc.cuboid(size, tall, size * 0.4).setRotation({ x: 0, y: Math.sin(turn / 2), z: 0, w: Math.cos(turn / 2) }), reach: Math.hypot(size, tall, size * 0.4) }
  const points = Array.from({ length: 24 }, () => (roll() - 0.5) * size * 2)
  return { desc: R.ColliderDesc.convexHull(new Float32Array(points)) ?? R.ColliderDesc.ball(size), reach: size * Math.sqrt(3) }
}

const land = (seed, many) => {
  const roll = dice(seed)
  const world = new RAPIER.World({ x: 0, y: -10, z: 0 })
  const scope = new Scope({ stray: 0, follow() {} })
  const plain = new Plain()
  const spots = []
  const put = () => {
    const twin = roll() < 0.12 && spots.length ? spots[Math.floor(roll() * spots.length)] : null
    const made = twin?.shape ?? shapes(RAPIER, roll)
    const at = twin?.at ?? { x: (roll() - 0.5) * LAND, y: roll() * 12, z: (roll() - 0.5) * LAND }
    const collider = world.createCollider(made.desc.setTranslation(at.x, at.y, at.z).setCollisionGroups(((roll() < 0.8 ? SOLID : SLENDER) << 16) | 0xffff))
    scope.add(collider, at.x, at.z, made.reach)
    plain.add(collider, at.x, at.z, made.reach)
    spots.push({ shape: made, at, handle: collider.handle })
  }
  const take = () => {
    const [gone] = spots.splice(Math.floor(roll() * spots.length), 1)
    world.removeCollider(world.getCollider(gone.handle), false)
    scope.remove(gone.handle)
    plain.remove(gone.handle)
  }
  for (let i = 0; i < many; i++) put()
  return { roll, world, scope, plain, spots, put, take }
}

const spare = () => new RAPIER.RayColliderIntersection(null, 0, { x: 0, y: 0, z: 0 })

const same = ({ roll, scope, plain, spots, world }, rays, label) => {
  let hits = 0
  let ties = 0
  for (let i = 0; i < rays; i++) {
    const target = spots[Math.floor(roll() * spots.length)].at
    const from = roll() < 0.5 ? { x: target.x + (roll() - 0.5) * 8, y: 90, z: target.z + (roll() - 0.5) * 8 } : { x: (roll() - 0.5) * LAND * 1.4, y: 1 + roll() * 20, z: (roll() - 0.5) * LAND * 1.4 }
    const kind = i % 4
    let way = { x: 0, y: -1, z: 0 }
    if (kind === 1) way = { x: Math.sign(roll() - 0.5), y: 0, z: 0 }
    else if (kind === 2) way = { x: 0, y: 0, z: Math.sign(roll() - 0.5) }
    else if (kind === 3 || from.y !== 90) {
      const away = { x: target.x - from.x, y: target.y - from.y, z: target.z - from.z }
      const size = Math.hypot(away.x, away.y, away.z) || 1
      way = { x: away.x / size, y: away.y / size, z: away.z / size }
    }
    const max = [4, 80, 600, 5000][Math.floor(roll() * 4)]
    const meets = roll() < 0.7 ? SOLID | SLENDER : SOLID
    const solid = roll() < 0.6
    const ignore = roll() < 0.2 ? spots[Math.floor(roll() * spots.length)].handle : undefined
    const ray = new RAPIER.Ray(from, way)
    let found = null
    if (roll() < 0.25) {
      const time = roll() * max
      found = Object.assign(spare(), { collider: world.getCollider(spots[0].handle), timeOfImpact: time, normal: { x: 0, y: 1, z: 0 } })
    }
    const wanted = plain.cast(ray, max, solid, meets, found, ignore)
    const got = scope.cast(ray, max, solid, meets, found, spare(), ignore)
    const seen = got && { handle: got.collider.handle, time: got.timeOfImpact, normal: { x: got.normal.x, y: got.normal.y, z: got.normal.z } }
    assert.deepEqual(seen, wanted, `${label}, ray ${i} from ${JSON.stringify(from)} along ${JSON.stringify(way)}`)
    if (wanted && !found) {
      hits++
      if (spots.filter(({ at }) => at === spots.find(({ handle }) => handle === wanted.handle)?.at).length > 1) ties++
    }
  }
  return { hits, ties }
}

test('a ray far from the car finds exactly what a search through every body finds', () => {
  let hits = 0
  let ties = 0
  for (const [seed, many] of [[11, 40], [23, 700], [37, 1600]]) {
    const all = land(seed, many)
    all.scope.follow({ x: 0, y: 0, z: 0 }, 1)
    const { hits: h, ties: t } = same(all, 3000, `${many} bodies`)
    hits += h
    ties += t
  }
  assert.ok(hits > 1500, `only ${hits} rays hit something`)
  assert.ok(ties > 100, `only ${ties} rays hit twins`)
})

test('it stays exact while bodies come, go, hide, appear and the car travels', () => {
  const all = land(71, 500)
  const { roll, scope, spots, put, take } = all
  const hidden = []
  for (let turn = 0; turn < 60; turn++) {
    for (let i = 0; i < 12; i++) if (roll() < 0.5) put()
    for (let i = 0; i < 12; i++) if (roll() < 0.5) take()
    const alive = new Set(spots.map(({ handle }) => handle))
    if (turn % 3 === 0) {
      const some = spots.filter(() => roll() < 0.05).map(({ handle }) => handle)
      scope.veil(some)
      hidden.push(...some)
    } else if (turn % 3 === 1) scope.reveal(hidden.splice(0).filter((handle) => alive.has(handle)), { x: (roll() - 0.5) * LAND, y: 2, z: (roll() - 0.5) * LAND })
    scope.follow({ x: (roll() - 0.5) * LAND, y: 2, z: (roll() - 0.5) * LAND }, 1)
    same(all, 80, `turn ${turn}`)
  }
})

test('a ray without an end, or one that makes no sense, still comes back', () => {
  const { scope, plain, roll } = land(5, 300)
  scope.follow({ x: 0, y: 0, z: 0 }, 1)
  for (let i = 0; i < 200; i++) {
    const turn = roll() * Math.PI * 2
    const ray = new RAPIER.Ray({ x: (roll() - 0.5) * LAND, y: 1 + roll() * 9, z: (roll() - 0.5) * LAND }, { x: Math.cos(turn), y: 0, z: Math.sin(turn) })
    const got = scope.cast(ray, Infinity, true, 0xffff, null, spare())
    assert.equal(got?.timeOfImpact, plain.cast(ray, Infinity, true, 0xffff, null)?.time)
  }
  for (const [from, way] of [
    [NaN, 0],
    [0, NaN],
    [NaN, NaN]
  ])
    scope.cast(new RAPIER.Ray({ x: from, y: 0, z: from }, { x: way, y: -1, z: way }), 80, true, 0xffff, null, spare())
})

test('it looks at a handful of bodies, not at all of them', () => {
  const { scope, roll } = land(91, 1600)
  scope.follow({ x: 5000, y: 0, z: 5000 }, 1)
  let looked = 0
  const count = RAPIER.Collider.prototype.collisionGroups
  RAPIER.Collider.prototype.collisionGroups = function () {
    looked++
    return count.call(this)
  }
  const ray = new RAPIER.Ray({ x: 0, y: 90, z: 0 }, { x: 0, y: -1, z: 0 })
  for (let i = 0; i < 1000; i++) {
    ray.origin.x = (roll() - 0.5) * LAND
    ray.origin.z = (roll() - 0.5) * LAND
    scope.cast(ray, 80, true, 0xffff, null, spare())
  }
  RAPIER.Collider.prototype.collisionGroups = count
  assert.ok(looked / 1000 < 20, `${looked / 1000} bodies for each ray`)
})
