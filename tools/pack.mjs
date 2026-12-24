import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i < 0 ? fallback : args[i + 1]
}
const [input, output] = args
if (!input || !output) {
  console.error('uso: node tools/pack.mjs blender/out/x.glb public/assets/x.glb [--size 1024] [--quality 160] [--simplify 0.5] [--error 0.002] [--keep-normal-uastc]')
  process.exit(2)
}
const cli = fileURLToPath(new URL('../node_modules/@gltf-transform/cli/bin/cli.js', import.meta.url))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-'))
let current = path.resolve(input)
let step = 0
const run = (...cmd) => {
  const next = path.join(tmp, `${step++}.glb`)
  execFileSync(process.execPath, [cli, cmd[0], current, next, ...cmd.slice(1)], { stdio: ['ignore', 'ignore', 'inherit'] })
  current = next
}
try {
  const size = flag('size')
  if (size) run('resize', '--width', size, '--height', size)
  run('dedup')
  run('prune', '--keep-attributes', 'true', '--keep-leaves', 'true')
  if (flag('simplify')) {
    run('weld')
    run('simplify', '--ratio', flag('simplify'), '--error', flag('error', '0.002'))
  }
  const json = JSON.parse(fs.readFileSync(current).subarray(20, 20 + fs.readFileSync(current).readUInt32LE(12)).toString('utf8'))
  if (json.images?.length) {
    if (args.includes('--keep-normal-uastc')) run('uastc', '--slots', 'normalTexture', '--level', '2', '--rdo', '--rdo-lambda', '4', '--zstd', '18')
    run('etc1s', ...(args.includes('--keep-normal-uastc') ? ['--slots', '!normalTexture'] : []), '--quality', flag('quality', '160'))
  }
  run('meshopt', '--level', 'medium')
  fs.mkdirSync(path.dirname(path.resolve(output)), { recursive: true })
  fs.copyFileSync(current, output)
  console.log(`[pack] ${output} ${(fs.statSync(input).size / 1024).toFixed(0)} KB -> ${(fs.statSync(output).size / 1024).toFixed(0)} KB`)
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
