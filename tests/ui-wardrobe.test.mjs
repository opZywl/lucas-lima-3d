import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three/webgpu'
import { createCarState } from '../dev/fisica.rig.ts'
import { CameraRig } from '../src/camera/rig.ts'
import { stageBeside } from '../src/ui/room.ts'
import { Mirror } from '../src/world/mirror.ts'

const SCREENS = {
  small: { size: [360, 640], panel: [8, 283, 344, 349] },
  pixel: { size: [412, 839], panel: [8, 482, 396, 349] },
  tall: { size: [390, 844], panel: [8, 453, 374, 349] },
  pixelSide: { size: [863, 360], panel: [441, 8, 414, 344] },
  iphoneSide: { size: [844, 340], panel: [384, 8, 405, 324] },
  smallSide: { size: [640, 330], panel: [325, 8, 307, 314] },
  tablet: { size: [820, 1180], panel: [372, 24, 420, 1132] }
}
const COMPUTERS = { laptop: [1366, 768], office: [1440, 900], desk: [1920, 1080] }
const BOXES = [
  { wide: 1.05, low: -0.42, high: 1.1, front: -1.95, back: 1.95 },
  { wide: 0.75, low: 1.1, high: 1.73, front: -0.8, back: 1.6 },
  { wide: 0.6, low: 1.73, high: 3.2, front: -0.24, back: 0.96 }
]
const FLOOR = 4
const YAW = 0.7

const beside = ({ size: [width, height], panel: [left, top, wide, high] }) => stageBeside({ left, top, width: wide, height: high }, width, height)

const scene = ({ size: [width, height] }, { clear = () => 1, view = 'chase', still = false } = {}) => {
  const camera = new PerspectiveCamera(50, width / height, 0.2, 5200)
  const ground = { height: () => FLOOR, water: () => -50, normal: (x, z, out) => out.set(0, 1, 0) }
  const rig = new CameraRig(camera, ground)
  const mirror = new Mirror(camera, ground, clear)
  mirror.still = still
  const car = createCarState()
  car.position.set(30, FLOOR + 0.5, -12)
  car.quaternion.set(0, Math.sin(YAW / 2), 0, Math.cos(YAW / 2))
  car.forward.set(-Math.sin(YAW), 0, -Math.cos(YAW))
  car.velocity.set(0, 0, 0)
  rig.view = view
  rig.snap(car)
  const frame = { dt: 1 / 60, time: 0 }
  const run = (seconds, each = () => {}) => {
    for (let i = 0; i < seconds * 60; i++) {
      frame.time += frame.dt
      rig.update(frame, car)
      mirror.update(frame.dt, car)
      each()
    }
  }
  const at = new Vector3()
  const box = () => {
    const seen = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
    camera.updateMatrixWorld()
    for (const { wide, low, high, front, back } of BOXES)
      for (const x of [-wide, wide])
        for (const y of [low, high])
          for (const z of [front, back]) {
            at.set(x, y, z).applyQuaternion(car.quaternion).add(car.position).project(camera)
            const [px, py] = [((at.x + 1) / 2) * width, ((1 - at.y) / 2) * height]
            seen.left = Math.min(seen.left, px)
            seen.right = Math.max(seen.right, px)
            seen.top = Math.min(seen.top, py)
            seen.bottom = Math.max(seen.bottom, py)
          }
    return seen
  }
  run(1)
  return { camera, rig, mirror, car, run, box }
}

const ahead = ({ camera, car }) => camera.position.clone().sub(car.position).dot(car.forward)
const inside = (box, { room: { left, top, width, height } }) => box.left >= left && box.right <= left + width && box.top >= top && box.bottom <= top + height

test('on a computer the wardrobe leaves the car alone, so the picture stays as it is', () => {
  for (const [name, [width, height]] of Object.entries(COMPUTERS)) {
    const panel = { left: width - 28 - 420, top: 24, width: 420, height: height - 48 }
    assert.equal(stageBeside(panel, width, height), null, name)
  }
})

test('on every phone and tablet the whole car stands in the part of the screen the wardrobe leaves free', () => {
  for (const [name, screen] of Object.entries(SCREENS)) {
    const stage = beside(screen)
    assert.ok(stage, `${name}: the wardrobe should ask for room`)
    const { mirror, car, run, box } = scene(screen)
    assert.ok(!inside(box(), stage), `${name}: the car was already free`)
    mirror.show(stage, car)
    run(1.5)
    const seen = box()
    assert.ok(inside(seen, stage), `${name}: ${JSON.stringify(seen)} in ${JSON.stringify(stage.room)}`)
    const share = Math.max((seen.right - seen.left) / stage.room.width, (seen.bottom - seen.top) / stage.room.height)
    assert.ok(share > 0.8, `${name}: the car became small, ${Math.round(share * 100)}% of the free part`)
  }
})

test('it looks at the front of the car, and closing gives the driving camera back exactly', () => {
  for (const view of ['chase', 'close', 'diorama']) {
    const one = scene(SCREENS.pixel, { view })
    const { camera, rig, mirror, car, run } = one
    const eye = camera.position.clone()
    const lens = camera.projectionMatrix.clone()
    mirror.show(beside(SCREENS.pixel), car)
    run(1.5)
    assert.ok(ahead(one) > 3, `${view}: the camera stands ${ahead(one).toFixed(1)} m in front`)
    mirror.show(null, car)
    run(3)
    assert.ok(camera.position.distanceTo(eye) < 0.05, `${view}: ${camera.position.distanceTo(eye).toFixed(3)} m away`)
    assert.ok(camera.projectionMatrix.elements.every((value, i) => Math.abs(value - lens.elements[i]) < 0.01), `${view}: the lens kept a shift`)
    assert.equal(rig.view, view)
  }
})

test('the way there and back never jumps, not even when it is closed halfway', () => {
  const { camera, mirror, car, run } = scene(SCREENS.pixelSide)
  const last = camera.position.clone()
  let most = 0
  const watch = () => {
    most = Math.max(most, camera.position.distanceTo(last))
    last.copy(camera.position)
  }
  mirror.show(beside(SCREENS.pixelSide), car)
  run(0.4, watch)
  mirror.show(null, car)
  run(0.2, watch)
  mirror.show(beside(SCREENS.pixelSide), car)
  run(1.2, watch)
  mirror.show(null, car)
  run(1.2, watch)
  assert.ok(most < 1.1, `${most.toFixed(2)} m in one frame`)
})

test('with a wall in front it picks the open side, and in a tunnel it comes close and still shows the whole car', () => {
  const stage = beside(SCREENS.pixel)
  const right = new Vector3(Math.cos(YAW), 0, -Math.sin(YAW))
  const wall = scene(SCREENS.pixel, { clear: (from, to) => (to.clone().sub(from).dot(right) > 0 ? 0.3 : 1) })
  wall.mirror.show(stage, wall.car)
  wall.run(1.5)
  assert.ok(wall.camera.position.clone().sub(wall.car.position).dot(right) < 0, 'the camera went into the wall')
  assert.ok(inside(wall.box(), stage))
  const tunnel = scene(SCREENS.pixel, { clear: () => 0.62 })
  tunnel.mirror.show(stage, tunnel.car)
  tunnel.run(1.5)
  assert.ok(tunnel.camera.position.distanceTo(tunnel.car.position) < 7.5 * 0.62 + 1.6)
  assert.ok(inside(tunnel.box(), stage), JSON.stringify(tunnel.box()))
})

test('it walks round a lamp post in its way instead of through it', () => {
  const { car } = scene(SCREENS.pixel)
  for (const [turn, far] of [[YAW + 0.9, 7.9], [YAW + 1.7, 7.6], [YAW - 1.2, 7.8], [YAW + 1.2, 5.6]]) {
    const post = { x: car.position.x + Math.sin(turn) * far, z: car.position.z + Math.cos(turn) * far }
    const clear = (from, to) => {
      const [dx, dz] = [to.x - from.x, to.z - from.z]
      const along = Math.max(0, Math.min(1, ((post.x - from.x) * dx + (post.z - from.z) * dz) / (dx * dx + dz * dz || 1)))
      return Math.hypot(from.x + dx * along - post.x, from.z + dz * along - post.z) < 0.2 ? 0.5 : 1
    }
    const { camera, mirror, car: own, run, box } = scene(SCREENS.pixel, { clear })
    let least = Infinity
    const watch = () => (least = Math.min(least, Math.hypot(camera.position.x - post.x, camera.position.z - post.z)))
    mirror.show(beside(SCREENS.pixel), own)
    run(2, watch)
    assert.ok(inside(box(), beside(SCREENS.pixel)))
    mirror.show(null, own)
    run(1, watch)
    assert.ok(least > 0.4, `${least.toFixed(2)} m from the post at ${turn.toFixed(1)}`)
  }
})

test('with something in every way round it cuts to the front, and with no room anywhere it stays where the driving camera is', () => {
  const { car: { position: heart } } = scene(SCREENS.pixel)
  const ring = (from, to, filter) => (filter === 'any' && Math.hypot(from.x - heart.x, from.z - heart.z) > 1 && Math.hypot(to.x - from.x, to.z - from.z) > 0.05 ? 0.5 : 1)
  const cut = scene(SCREENS.pixel, { clear: ring })
  const home = cut.camera.position.clone()
  cut.mirror.show(beside(SCREENS.pixel), cut.car)
  cut.run(1 / 60)
  assert.ok(inside(cut.box(), beside(SCREENS.pixel)) && ahead(cut) > 3, 'one frame is enough')
  cut.mirror.show(null, cut.car)
  cut.run(1 / 60)
  assert.ok(cut.camera.position.distanceTo(home) < 1e-3)
  const hole = scene(SCREENS.pixel, { clear: () => 0.1 })
  const place = hole.camera.position.clone()
  hole.mirror.show(beside(SCREENS.pixel), hole.car)
  hole.run(2)
  assert.ok(hole.camera.position.distanceTo(place) < 1e-3)
  assert.ok(inside(hole.box(), beside(SCREENS.pixel)))
})

test('with reduced motion it is there at once', () => {
  const { mirror, car, run, box } = scene(SCREENS.tall, { still: true })
  mirror.show(beside(SCREENS.tall), car)
  run(1 / 60)
  assert.ok(inside(box(), beside(SCREENS.tall)))
})
