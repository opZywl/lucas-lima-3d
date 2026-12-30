export const CELL = 0.5
export const SIDE = 2048
export const LOW = 2
export const TALL = 28
export const MORE = '+'

const HALF = (SIDE * CELL) / 2
const SKIP = 1.1
const EMPTY = -1
const TILE = 16

interface Point {
  x: number
  y: number
  z: number
}

export type Column = [place: number, floor: number, mask: number]

export const packVeil = (columns: Column[]) => {
  const bytes: number[] = []
  const put = (value: number) => {
    let rest = value
    while (rest > 127) {
      bytes.push((rest % 128) + 128)
      rest = Math.floor(rest / 128)
    }
    bytes.push(rest)
  }
  let place = 0
  let floor = 0
  put(columns.length)
  for (const [at, base, mask] of columns) {
    const climb = base - floor
    put(at - place)
    put(climb < 0 ? -climb * 2 - 1 : climb * 2)
    put(mask)
    place = at
    floor = base
  }
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return btoa(text)
}

export const readVeil = (text: string, each: (place: number, floor: number, mask: number) => void) => {
  const bytes = atob(text)
  let at = 0
  const take = () => {
    let value = 0
    let size = 1
    for (;;) {
      const byte = bytes.charCodeAt(at++)
      value += (byte & 127) * size
      if (byte < 128) return value
      size *= 128
    }
  }
  let place = 0
  let floor = 0
  for (let left = take(); left > 0; left--) {
    place += take()
    const climb = take()
    floor += climb % 2 ? -(climb + 1) / 2 : climb / 2
    each(place, floor, take())
  }
}

export class Veils {
  count = 0
  #places = new Int32Array(0)
  #floors = new Int16Array(0)
  #roofs = new Uint32Array(0)
  #whole = new Uint32Array(0)
  #wrap = 0
  readonly #tiles = new Uint8Array((SIDE / TILE) ** 2)

  add(text: string, more = false) {
    let size = 0
    readVeil(text, () => size++)
    this.#reserve(this.count + size)
    readVeil(text, (place, floor, mask) => {
      this.#put(place, floor, more ? 0 : mask, mask)
      if (more) this.#tiles[(Math.floor(place / SIDE / TILE) * SIDE) / TILE + Math.floor((place % SIDE) / TILE)] = 1
    })
  }

  clearance(from: Point, to: Point) {
    const long = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z)
    return this.#walk(this.#roofs, from.x, from.y, from.z, to.x, to.y, to.z, SKIP / Math.max(long, 1e-6), 1, 0)
  }

  maps(x: number, z: number) {
    const i = Math.floor((x + HALF) / CELL / TILE)
    const j = Math.floor((z + HALF) / CELL / TILE)
    return i >= 0 && j >= 0 && i < SIDE / TILE && j < SIDE / TILE && this.#tiles[(j * SIDE) / TILE + i] === 1
  }

  meets(x: number, y: number, z: number, toX: number, toY: number, toZ: number, start: number, end: number) {
    return this.#walk(this.#whole, x, y, z, toX, toY, toZ, start, end, 0.5)
  }

  #walk(masks: Uint32Array, x: number, y: number, z: number, toX: number, toY: number, toZ: number, start: number, end: number, deep: number) {
    if (!this.count || start >= end) return 1
    const places = this.#places
    const floors = this.#floors
    const dx = toX - x
    const dy = toY - y
    const dz = toZ - z
    let t = start
    let i = Math.floor((x + dx * t + HALF) / CELL)
    let j = Math.floor((z + dz * t + HALF) / CELL)
    const right = dx > 0 ? 1 : -1
    const down = dz > 0 ? 1 : -1
    const wide = dx ? CELL / Math.abs(dx) : Infinity
    const long = dz ? CELL / Math.abs(dz) : Infinity
    let nextX = dx ? ((i + (dx > 0 ? 1 : 0)) * CELL - HALF - x) / dx : Infinity
    let nextZ = dz ? ((j + (dz > 0 ? 1 : 0)) * CELL - HALF - z) / dz : Infinity
    while (t < end) {
      const next = Math.min(nextX, nextZ, end)
      const place = j * SIDE + i
      const slot = this.#find(place)
      if (places[slot] === place) {
        const base = floors[slot] + LOW
        const one = y + dy * t
        const two = y + dy * next
        const low = Math.max(0, Math.floor(Math.min(one, two) / CELL) - base)
        const high = Math.min(TALL - 1, Math.floor(Math.max(one, two) / CELL) - base)
        if (low <= high && ((masks[slot] >>> low) & ((2 << (high - low)) - 1)) !== 0) return t + (next - t) * deep
      }
      if (nextX < nextZ) {
        i += right
        nextX += wide
      } else {
        j += down
        nextZ += long
      }
      t = next
    }
    return 1
  }

  #find(place: number) {
    const places = this.#places
    const wrap = this.#wrap
    let slot = (Math.imul(place, 0x9e3779b1) >>> 8) & wrap
    while (places[slot] !== place && places[slot] !== EMPTY) slot = (slot + 1) & wrap
    return slot
  }

  #put(place: number, floor: number, roof: number, whole: number) {
    const slot = this.#find(place)
    if (this.#places[slot] === place) {
      const shift = floor - this.#floors[slot]
      const own = Math.min(31, Math.max(0, -shift))
      const its = Math.min(31, Math.max(0, shift))
      this.#floors[slot] -= own
      this.#roofs[slot] = (this.#roofs[slot] << own) | (roof << its)
      this.#whole[slot] = (this.#whole[slot] << own) | (whole << its)
      return
    }
    this.#places[slot] = place
    this.#floors[slot] = floor
    this.#roofs[slot] = roof
    this.#whole[slot] = whole
    this.count++
  }

  #reserve(count: number) {
    if (count * 1.5 <= this.#places.length) return
    const places = this.#places
    const floors = this.#floors
    const roofs = this.#roofs
    const whole = this.#whole
    const room = 2 ** Math.ceil(Math.log2(Math.max(1024, count * 1.5)))
    this.#places = new Int32Array(room).fill(EMPTY)
    this.#floors = new Int16Array(room)
    this.#roofs = new Uint32Array(room)
    this.#whole = new Uint32Array(room)
    this.#wrap = room - 1
    this.count = 0
    for (let slot = 0; slot < places.length; slot++) if (places[slot] !== EMPTY) this.#put(places[slot], floors[slot], roofs[slot], whole[slot])
  }
}

export const loadVeils = async (veils: Veils, pause?: () => Promise<unknown> | null | undefined | false) => {
  const packs = ((await import('./veils.json')) as unknown as { default: Record<string, string> }).default
  for (const id in packs) {
    await pause?.()
    veils.add(packs[id], id.endsWith(MORE))
  }
}
