import { readFileSync, writeFileSync } from 'node:fs'
import { MeshoptSimplifier } from 'meshoptimizer'

await MeshoptSimplifier.ready
const spot = process.argv[2]
const bytes = readFileSync(spot)
const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
const [points, tris, target, wide] = new Uint32Array(data, 0, 4)
const [error] = new Float32Array(data, 16, 1)
let at = 20
const weights = Array.from(new Float32Array(data, at, wide))
at += wide * 4
const positions = new Float32Array(data, at, points * 3)
at += points * 12
const traits = new Float32Array(data, at, points * wide)
at += points * wide * 4
const lock = new Uint8Array(data, at, points)
at += points
const index = new Uint32Array(data.slice(at, at + tris * 12))
const [out, off] = MeshoptSimplifier.simplifyWithAttributes(index, positions, 3, traits, wide, weights, lock, target * 3, error, ['ErrorAbsolute'])
writeFileSync(`${spot}.out`, Buffer.from(out.buffer, out.byteOffset, out.byteLength))
console.log(`  ${tris} -> ${out.length / 3} (erro ${off.toFixed(2)})`)
