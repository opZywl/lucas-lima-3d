export function decodeHeights(bytes: Uint8Array, samples: number, min: number, max: number): Float32Array {
  const count = samples * samples
  const codes = new Uint16Array(count)
  const heights = new Float32Array(count)
  const scale = (max - min) / 65535
  for (let z = 0, i = 0; z < samples; z++)
    for (let x = 0; x < samples; x++, i++) {
      const code = bytes[i] | (bytes[i + count] << 8)
      const left = x ? codes[i - 1] : 0
      const above = z ? codes[i - samples] : 0
      const corner = x && z ? codes[i - samples - 1] : 0
      codes[i] = left + above - corner + ((code >>> 1) ^ -(code & 1))
      heights[i] = min + codes[i] * scale
    }
  return heights
}
