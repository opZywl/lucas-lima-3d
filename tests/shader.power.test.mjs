import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import test from 'node:test'

const root = new URL('../src/', import.meta.url)
const sources = readdirSync(root, { recursive: true })
  .map((name) => String(name).replaceAll('\\', '/'))
  .filter((name) => name.endsWith('.ts'))

const safe = /(\.max\(0\)|, 0\)|\.clamp\(0, 1\)|, 0, 1\))$/

test('no shader raises a number that may be negative: phones and Macs answer with garbage', () => {
  const loose = []
  let seen = 0
  for (const name of sources) {
    const text = readFileSync(new URL(name, root), 'utf8')
    if (!text.includes("'three/tsl'")) continue
    text.split('\n').forEach((line, i) => {
      for (const { index } of line.matchAll(/\bpow\b/g)) {
        const before = line.slice(0, index)
        if (before.endsWith('Math.')) continue
        seen++
        if (!before.endsWith('.') || !safe.test(before.slice(0, -1))) loose.push(`src/${name}:${i + 1}`)
      }
    })
  }
  assert.ok(seen > 20, `${seen} powers found`)
  assert.deepEqual(loose, [])
})
