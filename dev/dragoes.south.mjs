import './cacadores.hook.mjs'
import './dragoes.hook.mjs'
import { Vector3 } from 'three/webgpu'

const { openHunt } = await import('./cacadores.rig.ts')
const { openWorld, follow, layout } = await import('./dragoes.world.mjs')
const { Breu } = await import('../src/wings/beasts/breu.ts')
const { Coals } = await import('../src/wings/beasts/coals.ts')
const { Pack } = await import('../src/wings/beasts/flock.ts')
const { Trio } = await import('../src/wings/beasts/trio.ts')
export { follow, layout }

const rad = Math.PI / 180
const sunOf = ({ azimuth, elevation }) => new Vector3(Math.sin(azimuth * rad) * Math.cos(elevation * rad), Math.sin(elevation * rad), -Math.cos(azimuth * rad) * Math.cos(elevation * rad))

export async function openSouth({ tier = 'high', seed = 5, region = 'praia', night = 0 } = {}) {
  const rig = await openHunt({ tier, seed })
  const kit = await openWorld({ tier, ground: rig.ground })
  const { realm, car, studio, climate, events } = kit
  Object.assign(climate, { weights: { [region]: 1 }, biome: region, night })
  Object.assign(realm.joined, { physics: rig.physics, engine: { sky: { sunDirection: sunOf(layout.suns[region]) } }, people: null })
  const coals = new Coals(realm)
  const trio = new Trio(realm, realm.rovers, coals)
  const breu = new Breu(realm)
  const pack = new Pack(realm, trio, breu)
  const { hunt } = rig
  rig.world.wings.beasts = { flock: pack, clash: { on: false }, meet: (fleet) => (realm.fleet = fleet) }
  hunt.meet(pack)
  const vessel = hunt.vessels.list.find(({ ship }) => ship.coastal) ?? hunt.vessels.list[0]
  const { ship } = vessel
  let clock = 0
  const step = (dt) => {
    clock += dt
    studio.stage.sight.aim(studio.camera)
    realm.update(dt, clock)
    trio.update?.(dt, clock)
    breu.update(dt)
    pack.update(dt)
    coals.update?.(dt)
    rig.state.position.copy(car.position)
    rig.state.velocity.copy(car.velocity)
    rig.state.afloat = car.afloat
    rig.camera.quaternion.copy(studio.camera.quaternion)
    rig.camera.fov = studio.camera.fov
    rig.camera.updateProjectionMatrix()
    rig.step(dt, studio.camera.position, false)
  }
  const from = new Vector3()
  const way = new Vector3()
  const free = (x, y, z, slack = 2) => {
    from.copy(studio.camera.position)
    way.set(x, y, z).sub(from)
    const long = way.length()
    way.multiplyScalar(1 / long)
    const hit = rig.physics.cast(from, way, long - slack, 'solid')
    return !hit || hit.distance >= long - slack
  }
  const spot = new Vector3()
  const framed = (x, y, z, room = 1) => {
    spot.set(x, y, z).project(studio.camera)
    return spot.z < 1 && Math.abs(spot.x) < room && Math.abs(spot.y) < room
  }
  const stand = (x, z, yaw = Math.PI, y = Math.max(0, rig.ground.height(x, z))) => {
    car.afloat = false
    car.position.set(x, y + 0.6, z)
    car.velocity.set(0, 0, 0)
    car.forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
    step(1 / 40)
    follow(studio.camera, car, 0)
  }
  const fresh = (s, wait = 0) => {
    breu.leave()
    breu.wait = 1e9
    ship.enter(0)
    Object.assign(ship, { mode: 'sail', s, truce: 0, heat: 0, fire: 0 })
    Object.assign(hunt.raids, { now: null, mark: null, wait })
    clock += 60
  }
  breu.fresh = false
  step(1 / 40)
  return { rig, kit, realm, car, studio, climate, events, trio, breu, pack, vessel, ship, hunt, step, free, framed, stand, fresh, skip: (seconds) => (clock += seconds), get clock() { return clock } }
}

export function visit(world, { seconds = 90, dt = 1 / 40, watch = null } = {}) {
  const { car, studio, breu, realm, step, events } = world
  const tales = []
  const off = events.on('dragon', ({ kin, act }) => kin === 'breu' && tales.push(act))
  let began = null
  let time = 0
  for (; time < seconds; time += dt) {
    step(dt)
    follow(studio.camera, car, dt)
    if (began === null) {
      if (breu.act === 'away') continue
      began = time
    } else if (breu.act === 'away') break
    const [x, y, z] = breu.flyer.spot
    const { position: eye } = studio.camera
    watch?.({ x, y, z, there: breu.about, since: time - began, away: Math.hypot(x - eye.x, y - eye.y, z - eye.z), hidden: realm.hidden(x, y, z, 12), passed: tales.includes('pass'), fought: tales.includes('gone') })
  }
  off?.()
  return { began, seconds: began === null ? 0 : time - began, tales }
}
