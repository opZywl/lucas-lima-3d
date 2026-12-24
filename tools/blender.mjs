import { spawn } from 'node:child_process'
import path from 'node:path'
import { slot } from './lock.mjs'
import { notice } from './notice.mjs'

const exe = process.env.BLENDER || 'C:/Program Files/Blender Foundation/Blender 5.1/blender.exe'
const [script, ...args] = process.argv.slice(2)
if (!script) {
  console.error('uso: node tools/blender.mjs blender/<script>.py [args]')
  process.exit(2)
}

const free = await slot('blender', 2)
const start = Date.now()
const child = spawn(exe, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', path.resolve(script), '--', ...args], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } })
const noise = /^(Fra:|Saved:|Blender \d|Read prefs|Info:|\d\d:\d\d\.\d+\s+\S+\s+\| (INFO|WARNING HIPEW)|\s*$|.*(HIPEW|Draco mesh|glTF|Starting glTF|Finished glTF|Primitives created|Blender quit|Extracting|Rendering \d|Sample \d|Path Tracing))/
let tail = ''
const feed = (chunk) => {
  tail += chunk
  const lines = tail.split(/\r?\n/)
  tail = lines.pop()
  for (const line of lines) if (!noise.test(line)) console.log(line)
}
child.stdout.on('data', feed)
child.stderr.on('data', feed)
child.on('close', (code) => {
  if (tail && !noise.test(tail)) console.log(tail)
  free()
  console.log(`[blender] ${path.basename(script)} saiu com ${code} em ${((Date.now() - start) / 1000).toFixed(1)}s`)
  notice()
  process.exit(code ?? 1)
})
