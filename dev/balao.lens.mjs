import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { createIsland } from './fisica.island.ts'
import { readTrees } from './balao.ceiling.mjs'
import { Lens } from '../src/shores/lens.ts'
import { clearings, padSolids } from '../src/shores/rules/build.ts'
import { EXITS } from '../src/shores/rules/exits.ts'
import { Flight, HOOK } from '../src/shores/rules/flight.ts'
import { Route } from '../src/shores/rules/route.ts'

export const watchLens = async (sides, stage = null) => {
  const { physics, vehicle, ground } = stage ?? (await createIsland())
  vehicle.body.setEnabled(false)
  if (!stage) physics.addStatics(EXITS.flatMap(padSolids))
  const zones = clearings(EXITS)
  const trees = stage?.trees ?? readTrees().filter(({ x, z }) => !zones.some(([cx, cz, r]) => Math.hypot(cx - x, cz - z) < r))
  const DOWN = { x: 0, y: -1, z: 0 }
  const camera = new PerspectiveCamera(50, 16 / 9, 0.1, 2000)
  const car = { position: new Vector3(), quaternion: { x: 0, y: 0, z: 0, w: 1 } }
  const rig = { view: 'chase', still: false, snap() {}, glide() {} }
  const lens = new Lens({ rig, physics, engine: { ctx: { camera, car, ground } } }, sides)
  const inCrown = (list, { x, y, z }) =>
    list.some((tree) => {
      const up = y - tree.base
      if (up < tree.tall * 0.18 || up > tree.tall) return false
      const wide = tree.wide * (1 - up / tree.tall) * 1.15
      return Math.hypot(tree.x - x, tree.z - z) < wide
    })
  return (route, up, { turnAt = Infinity, side = 0, still = false } = {}) => {
    rig.still = still
    const from = route.at(up ? 0 : route.length, { x: 0, y: 0, z: 0 })
    const { spec } = route
    const yaw = (up ? spec.sea : spec.yaw) + side
    const flight = new Flight(route, up, from, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, still)
    const near = trees.filter(({ x, z }) => Math.hypot(x - spec.pad[0], z - spec.pad[2]) < 190).map((tree) => ({ ...tree, base: ground.height(tree.x, tree.z) }))
    car.position.set(from.x, from.y, from.z)
    physics.focus.x = from.x
    physics.focus.z = from.z
    physics.attend(1)
    physics.update(1 / 60)
    const head = { x: from.x, y: from.y + 1.8, z: from.z }
    let room = 1
    for (let k = 0; k < 12; k++) {
      const wish = { x: from.x + Math.sin(yaw) * 9 * room, y: from.y + 1.8 + 2.2 * room, z: from.z + Math.cos(yaw) * 9 * room }
      camera.position.copy(wish)
      if (physics.clearance(head, wish, 'camera') >= 1 && !inCrown(near, wish) && ground.height(wish.x, wish.z) < wish.y - 0.6) break
      room *= 0.85
    }
    camera.lookAt(from.x, from.y + 1.8, from.z)
    camera.fov = 50
    rig.view = 'chase'
    lens.start(flight)
    const rotation = { x: 0, y: 0, z: 0, w: 1 }
    const seen = { inside: 0, blocked: 0, crown: 0, hidden: 0, swing: 0, steps: 0, bad: [], where: [], leaves: [], turn: 0 }
    const look = new Vector3()
    const was = new Vector3()
    camera.getWorldDirection(was)
    let run = 0
    let count = 0
    while (flight.carry(1 / 60, car.position, rotation)) {
      if (flight.time - HOOK > turnAt && !flight.turned) flight.back(null)
      physics.focus.x = car.position.x
      physics.focus.z = car.position.z
      if (count++ % 20 === 0) {
        physics.attend(1)
        physics.update(1 / 60)
      }
      lens.update(flight, 1 / 60)
      const { position: eye } = camera
      const over = physics.cast({ x: eye.x, y: eye.y + 70, z: eye.z }, DOWN, 70, 'camera')
      const inside = (over && over.distance < 69.8 && physics.clearance({ x: eye.x, y: eye.y + 0.05, z: eye.z }, { x: eye.x, y: eye.y + 3, z: eye.z }, 'camera') < 1) || ground.height(eye.x, eye.z) > eye.y
      if (inside) {
        seen.inside++
        seen.where.push(flight.time.toFixed(1))
      }
      const free = physics.clearance(eye, car.position, 'camera')
      if (free < 0.9) {
        run++
        seen.blocked = Math.max(seen.blocked, run)
        if (run === 1) seen.bad.push(flight.time.toFixed(1))
      } else run = 0
      if (inCrown(near, eye)) {
        seen.crown++
        seen.leaves.push(flight.time.toFixed(1))
      }
      const middle = { x: 0, y: 0, z: 0 }
      let covered = 0
      for (let k = 1; k < 10; k++) {
        middle.x = eye.x + ((car.position.x - eye.x) * k) / 10
        middle.y = eye.y + ((car.position.y + 1.2 - eye.y) * k) / 10
        middle.z = eye.z + ((car.position.z - eye.z) * k) / 10
        if (inCrown(near, middle)) covered = 1
      }
      seen.hidden += covered
      camera.getWorldDirection(look)
      const swing = (look.angleTo(was) * 180) / Math.PI
      if (swing > seen.swing) {
        seen.swing = swing
        seen.turn = flight.time
      }
      was.copy(look)
      seen.steps++
    }
    lens.on = false
    return seen
  }
}

if (process.argv[1]?.endsWith('balao.lens.mjs')) {
  const cost = ({ inside, blocked, crown, hidden, swing }) => inside * 6 + blocked * 3 + crown * 3 + hidden + Math.max(0, swing - 3.5) * 6
  const sides = Object.fromEntries(EXITS.map(({ id }) => [id, [1, 1]]))
  const watch = await watchLens(sides)
  for (const spec of EXITS) {
    const route = new Route(spec)
    const best = [1, 1]
    for (const [k, up] of [[0, true], [1, false]]) {
      const [right, left] = [1, -1].map((side) => {
        sides[spec.id] = [side, side]
        return [0, Math.PI, 1.6, -1.6].reduce((sum, yaw) => sum + cost(watch(route, up, { side: yaw })), 0)
      })
      best[k] = left < right ? -1 : 1
      console.log(spec.id.padEnd(9), up ? 'sobe ' : 'desce', 'direita', right.toFixed(0), 'esquerda', left.toFixed(0))
    }
    console.log(`  ${spec.id}: [${best.join(', ')}],`)
  }
}
