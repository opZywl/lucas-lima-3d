const FAR = 1e20

function sweep(grid: Float64Array, offset: number, stride: number, length: number, f: Float64Array, v: Uint16Array, z: Float64Array) {
  v[0] = 0
  z[0] = -FAR
  z[1] = FAR
  f[0] = grid[offset]
  let k = 0
  let s = 0
  for (let q = 1; q < length; q++) {
    f[q] = grid[offset + q * stride]
    const q2 = q * q
    do {
      const r = v[k]
      s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2
    } while (s <= z[k] && --k > -1)
    k++
    v[k] = q
    z[k] = s
    z[k + 1] = FAR
  }
  k = 0
  for (let q = 0; q < length; q++) {
    while (z[k + 1] < q) k++
    const r = v[k]
    grid[offset + q * stride] = f[r] + (q - r) * (q - r)
  }
}

export function distances(alpha: ArrayLike<number>, stride: number, offset: number, width: number, height: number, spread: number) {
  const cells = width * height
  const outer = new Float64Array(cells)
  const inner = new Float64Array(cells)
  const longest = Math.max(width, height)
  const f = new Float64Array(longest)
  const z = new Float64Array(longest + 1)
  const v = new Uint16Array(longest)
  for (let i = 0; i < cells; i++) {
    const a = alpha[i * stride + offset] / 255
    if (a >= 1) {
      outer[i] = 0
      inner[i] = FAR
    } else if (a <= 0) {
      outer[i] = FAR
      inner[i] = 0
    } else {
      const d = 0.5 - a
      outer[i] = d > 0 ? d * d : 0
      inner[i] = d < 0 ? d * d : 0
    }
  }
  for (const grid of [outer, inner]) {
    for (let x = 0; x < width; x++) sweep(grid, x, width, height, f, v, z)
    for (let y = 0; y < height; y++) sweep(grid, y * width, 1, width, f, v, z)
  }
  const result = new Uint8Array(cells)
  for (let i = 0; i < cells; i++) {
    const d = Math.sqrt(outer[i]) - Math.sqrt(inner[i])
    result[i] = Math.max(0, Math.min(255, Math.round(255 * (0.5 - d / (2 * spread)))))
  }
  return result
}
