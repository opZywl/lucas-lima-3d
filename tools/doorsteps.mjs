import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const root = new URL('../', import.meta.url)
const file = (name) => new URL(name, root)
const read = (name) => JSON.parse(readFileSync(file(name), 'utf8'))
const ROW = 8
const BACK = 9.5
const NOSE = 1.6
const SIDE = 1.5
const LEAF = 0.45
const LOW = 0.9

export const doorsteps = () => {
  const { species } = read('shared/vegetation.json')
  const steps = read('shared/arrivals.json').filter(({ afloat }) => !afloat).map(({ id, x, z, yaw }) => ({ id, x, z, fx: -Math.sin(yaw), fz: -Math.cos(yaw) }))
  return (name, x, z, scale) => {
    const { height, crownRadius } = species[name] ?? {}
    if (!(height * scale > LOW)) return null
    const wide = SIDE + crownRadius * scale * LEAF
    return steps.find((one) => {
      const [dx, dz] = [x - one.x, z - one.z]
      const behind = -(dx * one.fx + dz * one.fz)
      return behind > -NOSE && behind < BACK && Math.abs(dx * one.fz - dz * one.fx) < wide
    })?.id ?? null
  }
}

export const planted = () => {
  const { size, species } = read('public/assets/terrain/plants.json')
  const bytes = readFileSync(file('public/assets/terrain/plants.bin'))
  let at = 0
  return { size, bytes, kinds: species.map(([name, count]) => {
    const rows = Array.from({ length: count }, (_, i) => {
      const from = at + i * ROW
      return { from, x: (bytes.readUInt16LE(from) / 65535 - 0.5) * size, z: (bytes.readUInt16LE(from + 2) / 65535 - 0.5) * size, scale: bytes[from + 5] / 128 }
    })
    at += count * ROW
    return { name, rows }
  }) }
}

export const blocked = () => {
  const over = doorsteps()
  return planted().kinds.flatMap(({ name, rows }) => rows.map(({ x, z, scale }) => [over(name, x, z, scale), name, x, z]).filter(([id]) => id))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const over = doorsteps()
  const { size, bytes, kinds } = planted()
  const kept = kinds.map(({ name, rows }) => [name, rows.filter(({ x, z, scale }) => !over(name, x, z, scale))])
  const gone = kinds.reduce((sum, { rows }) => sum + rows.length, 0) - kept.reduce((sum, [, rows]) => sum + rows.length, 0)
  console.log(`portas livres: ${gone} plantas a menos`)
  if (gone && !process.argv.includes('--dry')) {
    writeFileSync(file('public/assets/terrain/plants.bin'), Buffer.concat(kept.flatMap(([, rows]) => rows.map(({ from }) => bytes.subarray(from, from + ROW)))))
    writeFileSync(file('public/assets/terrain/plants.json'), JSON.stringify({ size, species: kept.map(([name, rows]) => [name, rows.length]) }))
  }
}
