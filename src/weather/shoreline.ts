export interface Coast {
  places: Float32Array
  traits: Float32Array
  count: number
}

const REACH = 120

export function shoreline(pixels: ArrayLike<number>, cells: number, size: number, spacing: number): Coast {
  const cell = size / cells
  const half = size / 2
  const metres = (i: number, j: number) => {
    const r = pixels[(Math.min(cells - 1, Math.max(0, j)) * cells + Math.min(cells - 1, Math.max(0, i))) * 4] / 255
    return r * r * REACH
  }
  const places: number[] = []
  const traits: number[] = []
  const buckets = new Map<number, number[]>()
  const key = (x: number, z: number) => Math.floor((x + half) / spacing) * 4096 + Math.floor((z + half) / spacing)
  const crowded = (x: number, z: number) => {
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        for (const at of buckets.get(key(x + a * spacing, z + b * spacing)) ?? []) {
          if (Math.hypot(places[at] - x, places[at + 1] - z) < spacing) return true
        }
      }
    }
    return false
  }
  for (let j = 2; j < cells - 2; j++) {
    for (let i = 2; i < cells - 2; i++) {
      const gap = metres(i, j)
      if (gap < 0.8 || gap > 4.5) continue
      const gx = metres(i + 2, j) - metres(i - 2, j)
      const gz = metres(i, j + 2) - metres(i, j - 2)
      const run = Math.hypot(gx, gz)
      if (run < 1.5) continue
      const x = (i + 0.5) * cell - half
      const z = (j + 0.5) * cell - half
      if (crowded(x, z)) continue
      const bucket = key(x, z)
      const list = buckets.get(bucket) ?? []
      list.push(places.length)
      buckets.set(bucket, list)
      const at = (j * cells + i) * 4
      places.push(x, z, gx / run, gz / run)
      traits.push(gap, pixels[at + 1] / 255, pixels[at + 2] / 255)
    }
  }
  return { places: new Float32Array(places), traits: new Float32Array(traits), count: places.length / 4 }
}
