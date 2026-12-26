export type Device = 'keyboard' | 'gamepad' | 'touch'

export type Action =
  | 'interact'
  | 'confirm'
  | 'horn'
  | 'respawn'
  | 'camera'
  | 'map'
  | 'menu'
  | 'photo'
  | 'back'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'previous'
  | 'next'

export interface Drive {
  throttle: number
  brake: number
  steer: number
  handbrake: number
  boost: boolean
  hop: number
  lift: number[]
}

export interface PadState {
  axes: readonly number[]
  buttons: readonly { pressed: boolean; value: number }[]
}

type Pedal = 'throttle' | 'brake' | 'left' | 'right' | 'handbrake' | 'boost' | 'hop'
export type Corners = readonly number[]

const FRONT: Corners = [0, 1]
const REAR: Corners = [2, 3]
const LEFT: Corners = [0, 2]
const RIGHT: Corners = [1, 3]

export const keyDrive: Record<string, Pedal | undefined> = {
  KeyW: 'throttle',
  ArrowUp: 'throttle',
  KeyS: 'brake',
  ArrowDown: 'brake',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'hop',
  Numpad5: 'hop',
  ControlLeft: 'handbrake',
  ControlRight: 'handbrake',
  KeyB: 'handbrake',
  ShiftLeft: 'boost',
  ShiftRight: 'boost'
}

export const keyLift: Record<string, Corners | undefined> = {
  Numpad8: FRONT,
  Numpad2: REAR,
  Numpad4: LEFT,
  Numpad6: RIGHT,
  Numpad7: [0],
  Numpad9: [1],
  Numpad1: [2],
  Numpad3: [3],
  Digit1: [2],
  Digit2: [0],
  Digit3: [1],
  Digit4: [3]
}

export const arrowLift: Record<string, Corners | undefined> = {
  ArrowUp: FRONT,
  ArrowDown: REAR,
  ArrowLeft: LEFT,
  ArrowRight: RIGHT
}

const LETTERS = ['KeyW', 'KeyA', 'KeyS', 'KeyD']
const HABIT = 6
const INSIST = 0.6

export class Hands {
  arrowsDrive = true
  #since = Infinity
  #pushed = 0

  step(held: ReadonlySet<string>, dt: number) {
    let letters = false
    let arrows = false
    for (const code of held) {
      if (code in arrowLift) arrows = true
      else if (LETTERS.includes(code)) letters = true
    }
    this.#since = letters ? 0 : this.#since + dt
    this.#pushed = arrows && !letters ? this.#pushed + dt : 0
    if (letters) this.arrowsDrive = false
    else if (arrows ? this.#pushed > INSIST : this.#since > HABIT) this.arrowsDrive = true
    return this.arrowsDrive
  }
}

export const keyActions: Record<string, Action | undefined> = {
  KeyE: 'interact',
  Enter: 'interact',
  NumpadEnter: 'interact',
  KeyH: 'horn',
  KeyR: 'respawn',
  KeyC: 'camera',
  KeyM: 'map',
  KeyP: 'photo',
  Escape: 'menu'
}

export const PAD = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const

export const padDriving: [number, Action][] = [
  [PAD.a, 'interact'],
  [PAD.l3, 'horn'],
  [PAD.r3, 'camera'],
  [PAD.view, 'respawn'],
  [PAD.menu, 'menu'],
  [PAD.up, 'map'],
  [PAD.down, 'photo']
]

export const padMenus: [number, Action][] = [
  [PAD.a, 'confirm'],
  [PAD.b, 'back'],
  [PAD.lb, 'previous'],
  [PAD.rb, 'next'],
  [PAD.view, 'map'],
  [PAD.menu, 'menu']
]

export const createDrive = (): Drive => ({ throttle: 0, brake: 0, steer: 0, handbrake: 0, boost: false, hop: 0, lift: [0, 0, 0, 0] })

export function release(out: Drive): Drive {
  out.throttle = out.brake = out.steer = out.handbrake = out.hop = 0
  out.boost = false
  out.lift.fill(0)
  return out
}

const raise = (out: Drive, corners: Corners) => {
  for (const corner of corners) out.lift[corner] = 1
}

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function deadzone(value: number, inner = 0.12, outer = 0.94): number {
  if (!Number.isFinite(value)) return 0
  const size = Math.abs(value)
  return size <= inner ? 0 : Math.sign(value) * Math.min(1, (size - inner) / (outer - inner))
}

export const curve = (value: number, power = 1.6) => Math.sign(value) * Math.abs(value) ** power

export function fromKeys(held: ReadonlySet<string>, out: Drive, arrowsDrive = true): Drive {
  release(out)
  let left = false
  let right = false
  for (const code of held) {
    const corners = keyLift[code] ?? (arrowsDrive ? undefined : arrowLift[code])
    if (corners) {
      raise(out, corners)
      continue
    }
    const use = keyDrive[code]
    if (use === 'left') left = true
    else if (use === 'right') right = true
    else if (use === 'boost') out.boost = true
    else if (use) out[use] = 1
  }
  out.steer = Number(right) - Number(left)
  return out
}

const pressed = (pad: PadState, index: number) => pad.buttons[index]?.pressed === true
const amount = (pad: PadState, index: number) => pad.buttons[index]?.value ?? 0

export function fromPad(pad: PadState, out: Drive): Drive {
  out.throttle = deadzone(amount(pad, PAD.rt), 0.04, 0.96)
  out.brake = deadzone(amount(pad, PAD.lt), 0.04, 0.96)
  const pushed = Number(pressed(pad, PAD.right)) - Number(pressed(pad, PAD.left))
  out.steer = pushed || curve(deadzone(pad.axes[0] ?? 0))
  out.handbrake = Number(pressed(pad, PAD.x))
  out.boost = pressed(pad, PAD.b)
  out.hop = Number(pressed(pad, PAD.y))
  out.lift.fill(0)
  if (pressed(pad, PAD.lb)) raise(out, LEFT)
  if (pressed(pad, PAD.rb)) raise(out, RIGHT)
  return out
}

const PULL = 22

export function pulled(x: number, y: number): Corners | null {
  if (x * x + y * y < PULL * PULL) return null
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? LEFT : RIGHT
  return y < 0 ? FRONT : REAR
}

export function fromTouch(offset: number, gas: boolean, brake: boolean, boost: boolean, out: Drive, drift = false, hop = false, corners: Corners | null = null): Drive {
  const both = gas && brake
  out.throttle = Number(gas || boost)
  out.brake = both ? 0 : Number(brake)
  out.steer = curve(deadzone(offset, 0.06, 1), 1.35)
  out.handbrake = Number(both || drift)
  out.boost = boost
  out.hop = Number(hop && !corners)
  out.lift.fill(0)
  if (corners) raise(out, corners)
  return out
}

export const awake = (drive: Drive) =>
  drive.throttle > 0.1 || drive.brake > 0.1 || Math.abs(drive.steer) > 0.15 || drive.handbrake > 0 || drive.hop > 0 || drive.boost || drive.lift.some(Boolean)

export function merge(out: Drive, other: Drive): Drive {
  out.throttle = Math.max(out.throttle, other.throttle)
  out.brake = Math.max(out.brake, other.brake)
  out.handbrake = Math.max(out.handbrake, other.handbrake)
  out.hop = Math.max(out.hop, other.hop)
  for (let corner = 0; corner < 4; corner++) out.lift[corner] = Math.max(out.lift[corner], other.lift[corner])
  out.boost ||= other.boost
  if (Math.abs(other.steer) > Math.abs(out.steer)) out.steer = other.steer
  return out
}

export function approach(value: number, target: number, rise: number, fall: number, dt: number): number {
  const opposite = value * target < 0
  const growing = !opposite && Math.abs(target) > Math.abs(value)
  const step = (opposite ? rise + fall : growing ? rise : fall) * dt
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step)
}

type Rate = readonly [rise: number, fall: number]

const digital = { pedal: [24, 30] as Rate, brake: [30, 30] as Rate, steer: [11, 15] as Rate }
const analog = { pedal: [30, 30] as Rate, brake: [30, 30] as Rate, steer: [20, 24] as Rate }

const rates: Record<Device, typeof digital> = {
  keyboard: digital,
  gamepad: analog,
  touch: { ...digital, steer: analog.steer }
}

export function smooth(out: Drive, target: Drive, device: Device, dt: number): Drive {
  const { pedal, brake, steer } = rates[device]
  out.throttle = approach(out.throttle, target.throttle, pedal[0], pedal[1], dt)
  out.brake = approach(out.brake, target.brake, brake[0], brake[1], dt)
  out.steer = approach(out.steer, target.steer, steer[0], steer[1], dt)
  out.handbrake = approach(out.handbrake, target.handbrake, 30, 30, dt)
  out.boost = target.boost
  out.hop = target.hop
  for (let corner = 0; corner < 4; corner++) out.lift[corner] = target.lift[corner]
  return out
}

export const wheelZoom = (delta: number, mode = 0, pinch = false) => Math.exp(clamp(delta * (mode === 1 ? 18 : mode === 2 ? 240 : 1) * (pinch ? 6 : 1), -240, 240) * 0.0011)

export const pinchZoom = (before: number, now: number) => (before > 0 && now > 0 ? clamp(before / now, 0.5, 2) : 1)

const REPEAT_DELAY = 0.38
const REPEAT_EVERY = 0.13

export class Repeater {
  #direction: Action | null = null
  #wait = 0

  step(pad: PadState, dt: number): Action | null {
    const x = pad.axes[0] ?? 0
    const y = pad.axes[1] ?? 0
    const sideways = Math.abs(x) > Math.abs(y)
    let direction: Action | null = null
    if (pressed(pad, PAD.up) || (!sideways && y < -0.55)) direction = 'up'
    else if (pressed(pad, PAD.down) || (!sideways && y > 0.55)) direction = 'down'
    else if (pressed(pad, PAD.left) || (sideways && x < -0.55)) direction = 'left'
    else if (pressed(pad, PAD.right) || (sideways && x > 0.55)) direction = 'right'
    if (direction !== this.#direction) {
      this.#direction = direction
      this.#wait = REPEAT_DELAY
      return direction
    }
    if (!direction) return null
    this.#wait -= dt
    if (this.#wait > 0) return null
    this.#wait += REPEAT_EVERY
    return direction
  }

  reset() {
    this.#direction = null
    this.#wait = 0
  }
}
