import { readFileSync } from 'node:fs'
import { createPilot, lanes } from './margens.pilot.mjs'

const args = process.argv.slice(2)
const has = (name) => args.includes(`--${name}`)
const value = (name, other) => (has(name) ? args[args.indexOf(`--${name}`) + 1] : other)
const only = value('only', '').split(',').filter(Boolean)
const tests = value('tests', 'cruise,boost,left,right,down').split(',')
const plan = has('draft') ? JSON.parse(readFileSync(new URL('../notes/margens/ways.json', import.meta.url), 'utf8')) : { exits: lanes, links: [] }

const start = Date.now()
const { climb, descend } = await createPilot(plan.exits.concat(plan.links).flatMap(({ solids = [] }) => solids))
const say = (seen) => {
  const { good, time, slowest, longest, where, drift, upright, leaned, wrecks, respawns, arrived, end } = seen
  const extra = [upright < 0.5 && `leans to ${upright.toFixed(2)} at ${leaned}`, wrecks && 'wrecked', respawns && 'respawned', !arrived && `ends at ${end}`, arrived && !good && !seen.afloat && 'not afloat'].filter(Boolean)
  return `${good ? 'ok' : 'FAILED'} ${time.toFixed(0)}s min ${slowest.toFixed(1)} stop ${longest.toFixed(1)}${longest > 1.5 ? ` at ${where}` : ''} off ${drift.toFixed(1)}${extra.length ? ` ${extra.join(' ')}` : ''}`
}

let failures = 0
for (const exit of plan.exits) {
  if (only.length && !only.includes(exit.id)) continue
  const lines = []
  for (const name of tests) {
    const side = { left: -30, right: 30 }[name] ?? 0
    if (side && !exit.big) continue
    const seen = name === 'down' ? descend(exit) : climb(exit, { side, boost: name === 'boost' })
    if (!seen.good) failures++
    lines.push(`${name} ${say(seen)}`)
    if (has('verbose')) console.log('   ', name, seen.trail.join(' '))
  }
  console.log(`${exit.id}: ${lines.join(' | ')}`)
}
console.log(`${failures ? `${failures} FAILURES` : 'all good'} in ${((Date.now() - start) / 1000).toFixed(0)} s`)
process.exit(failures ? 1 : 0)
