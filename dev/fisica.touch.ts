import type { World } from '../src/world/world.ts'

const world = () => (window as any).__world as World
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const send = (target: Element, type: string, id: number, x: number, y: number) =>
  target.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: id, bubbles: true, cancelable: true, clientX: x, clientY: y }))

const middle = (node: Element) => {
  const { left, top, width, height } = node.getBoundingClientRect()
  return [left + width / 2, top + height / 2] as const
}

const find = (name: string) => document.querySelector(name)!

const PARTS = { steer: '.touch-base', brake: '.touch-brake', gas: '.touch-gas', drift: '.touch-big:nth-child(1)', hop: '.touch-big:nth-child(2)', boost: '.touch-big:nth-child(3)' }

export async function show() {
  Element.prototype.setPointerCapture = () => {}
  const { renderer } = world().engine.ctx
  const canvas = renderer.domElement as HTMLCanvasElement
  send(canvas, 'pointerdown', 90, 300, 100)
  send(canvas, 'pointerup', 90, 300, 100)
  await wait(400)
  const boxes = Object.entries(PARTS).map(([name, query]) => [name, find(query).getBoundingClientRect()] as const)
  const clashes: string[] = []
  for (let i = 0; i < boxes.length; i++) {
    const [name, a] = boxes[i]
    if (a.left < 0 || a.top < 0 || a.right > innerWidth || a.bottom > innerHeight) clashes.push(`${name} leaves the screen`)
    for (const [other, b] of boxes.slice(i + 1)) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) clashes.push(`${name} covers ${other}`)
    for (const node of document.elementsFromPoint(...middle(find(PARTS[name as keyof typeof PARTS])))) {
      if (node.closest('.touch')) break
      clashes.push(`${name} lies under ${node.className || node.tagName}`)
    }
  }
  return { visible: !(find('.touch') as HTMLElement).hidden, clashes, sizes: Object.fromEntries(boxes.map(([name, box]) => [name, [Math.round(box.width), Math.round(box.height)]])) }
}

export async function drive() {
  const { engine, vehicle, input } = world()
  const { car, events } = engine.ctx
  const heard: string[] = []
  const offs = (['hop', 'jump', 'flip', 'crash'] as const).map((name) => events.on(name, () => heard.push(name)))
  vehicle.respawn({ x: 0, z: 62, yaw: 0 })
  await wait(300)
  const out: Record<string, unknown> = {}
  const press = (name: keyof typeof PARTS, id: number) => send(find(PARTS[name]), 'pointerdown', id, ...middle(find(PARTS[name])))
  const lift = (name: keyof typeof PARTS, id: number) => send(find(PARTS[name]), 'pointerup', id, ...middle(find(PARTS[name])))
  press('gas', 1)
  await wait(600)
  out.gas = { throttle: input.throttle, kmh: Math.round(car.speed * 3.6) }
  press('hop', 2)
  await wait(180)
  lift('hop', 2)
  out.hop = { height: +(car.position.y - engine.ctx.ground.height(car.position.x, car.position.z)).toFixed(2), air: vehicle.airTime > 0, heard: [...heard], stillGas: input.throttle }
  await wait(700)
  const [hopX, hopY] = middle(find(PARTS.hop))
  press('hop', 6)
  send(find(PARTS.hop), 'pointermove', 6, hopX - 40, hopY)
  await wait(700)
  out.lean = { lift: [...input.lift], hop: input.hop, degrees: Math.round(Math.asin(2 * (car.quaternion.x * car.quaternion.y + car.quaternion.z * car.quaternion.w)) * 57.3) }
  lift('hop', 6)
  await wait(300)
  out.level = [...input.lift]
  vehicle.respawn({ x: 0, z: 62, yaw: 0, speed: 20 })
  const [x, y] = middle(find('.touch-steer'))
  send(find('.touch-steer'), 'pointerdown', 3, x, y)
  send(find('.touch-steer'), 'pointermove', 3, x + 70, y)
  press('drift', 4)
  await wait(500)
  out.drift = { steer: input.steer, handbrake: input.handbrake, throttle: input.throttle, degrees: Math.round(Math.abs(vehicle.drift) * 57.3) }
  lift('drift', 4)
  send(find('.touch-steer'), 'pointerup', 3, x + 70, y)
  vehicle.respawn({ x: 0, z: 62, yaw: 0 })
  press('boost', 5)
  await wait(500)
  out.boost = { boost: input.boost, kmh: Math.round(car.speed * 3.6) }
  lift('boost', 5)
  lift('gas', 1)
  await wait(120)
  out.after = { throttle: input.throttle, steer: input.steer, handbrake: input.handbrake, hop: input.hop, boost: input.boost }
  for (const off of offs) off()
  return out
}
