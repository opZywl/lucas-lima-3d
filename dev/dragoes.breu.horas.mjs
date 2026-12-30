import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
import { fileURLToPath } from 'node:url'

const LIMIT = 240
const own = fileURLToPath(import.meta.url)

const piece = async (list) => {
  const { life } = await import('./dragoes.breu.life.mjs')
  for (const one of list.split(',')) {
    const [place, seed] = one.split(':')
    const { met, wait, acts, pace, turn, near, touch } = await life(place, { minutes: 60, seed: Number(seed) })
    console.log(JSON.stringify({ place, seed: Number(seed), met: met.length, wait, acts, pace, turn, near, touch }))
  }
}

const run = (list) =>
  new Promise((done, fail) => {
    const child = spawn(process.execPath, [...process.execArgv, '--experimental-strip-types', '--no-warnings', own, '--piece', list.join()], { windowsHide: true, stdio: ['ignore', 'pipe', 'inherit'] })
    let text = ''
    child.stdout.on('data', (part) => (text += part))
    child.on('close', (code) => (code ? fail(new Error(`${list.join()} ended with ${code}`)) : done(text.trim().split('\n').map((line) => JSON.parse(line)))))
  })

export async function hours(count = 40, places = ['serra', 'natal', 'lucas', 'praia'], pieces = Math.min(8, Math.max(2, availableParallelism() - 4)), first = 1) {
  const lists = Array.from({ length: Math.min(pieces, count) }, () => [])
  for (let i = 0; i < count; i++) lists[i % lists.length].push(`${places[Math.floor(i / lists.length + i) % places.length]}:${first + Math.floor(i / places.length)}`)
  return (await Promise.all(lists.map(run))).flat()
}

if (process.argv[2] === '--piece') await piece(process.argv[3])
else if (process.argv[1] === own) {
  const from = performance.now()
  const found = await hours(Number(process.argv[2] ?? 40), process.argv[3]?.split(','), process.argv[4] && Number(process.argv[4]), Number(process.argv[5] ?? 1))
  const places = [...new Set(found.map(({ place }) => place))]
  for (const place of places) {
    const own = found.filter((one) => one.place === place)
    const worst = own.reduce((a, b) => (a.wait > b.wait ? a : b))
    const mean = (key) => (own.reduce((sum, one) => sum + one[key], 0) / own.length).toFixed(0)
    console.log(place.padEnd(6), `${own.length} horas, ${mean('met')} encontros por hora, maior espera ${worst.wait.toFixed(0)} s (sorteio ${worst.seed}), media das maiores ${mean('wait')} s, toque ate ${Math.max(...own.map(({ touch }) => touch)).toFixed(1)} s, ritmo ${Math.max(...own.map(({ pace }) => pace)).toFixed(0)}, perto ${Math.min(...own.map(({ near }) => near)).toFixed(1)}`)
  }
  const over = found.filter(({ wait }) => wait >= LIMIT)
  console.log(`${found.length} horas em ${((performance.now() - from) / 1000).toFixed(0)} s:`, over.length ? `${over.length} passaram de ${LIMIT} s: ${over.map(({ place, seed, wait }) => `${place}:${seed} ${wait.toFixed(0)} s`).join(', ')}` : `nenhuma passou de ${LIMIT} s`)
  if (over.length) process.exitCode = 1
}
