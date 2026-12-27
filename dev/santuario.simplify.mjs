import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'

await MeshoptSimplifier.ready
const spot = process.argv[2]
const bytes = readFileSync(spot)
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const [points, tris, target, lock] = new Uint32Array(data, 0, 4)
const [error, bend] = new Float32Array(data, 16, 2)
const at = 24
const positions = new Float32Array(data, at, points * 3)
const normals = new Float32Array(data, at + points * 12, points * 3)
const index = new Uint32Array(data, at + points * 24, tris * 3)
const flags = lock ? ['LockBorder', 'ErrorAbsolute'] : ['ErrorAbsolute']
const [out] = MeshoptSimplifier.simplifyWithAttributes(index, positions, 3, normals, 3, [bend, bend, bend], null, target * 3, error, flags)
writeFileSync(`${spot}.out`, Buffer.from(out.buffer, out.byteOffset, out.byteLength))
