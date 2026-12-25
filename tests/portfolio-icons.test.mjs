import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { source } from '../tools/snapshot.mjs'

const { icon, iconNames, socialIcon } = await source('ui/icons.ts')
const folder = new URL('../public/assets/icons/', import.meta.url)

test('every icon file is the drawing the helper returns', () => {
  assert.deepEqual(fs.readdirSync(folder).sort(), iconNames.map((name) => `${name}.svg`).sort())
  for (const name of iconNames) assert.equal(fs.readFileSync(new URL(`${name}.svg`, folder), 'utf8').trim(), icon(name, { color: '#fff' }), name)
})

test('icons are one color and never load anything', () => {
  for (const name of iconNames) {
    const drawing = icon(name, { color: '#123456', size: 40, stroke: 1.5 })
    assert.ok(!drawing.includes('currentColor'), name)
    assert.ok(!/href|url\(|<script|NaN|undefined/.test(drawing), name)
    assert.match(drawing, /width="40" height="40" viewBox="0 0 24 24"/)
  }
})

test('each social link finds its icon', () => {
  const social = (id, label = '', href = '') => socialIcon({ id, label, href })
  assert.equal(social('github'), 'github')
  assert.equal(social('curriculo', 'Currículo', 'https://drive.google.com/x'), 'resume')
  assert.equal(social('gmail', 'Gmail', 'mailto:a@b.c'), 'mail')
  assert.equal(social('x', 'X (Twitter)', 'https://x.com/a'), 'x')
  assert.equal(social('rede-9', 'Meu canal', 'https://t.me/canal'), 'telegram')
  assert.equal(social('rede-10', 'Contato', 'mailto:a@b.c'), 'mail')
  assert.equal(social('rede-11', 'Blog', 'https://blog.example.com/'), 'link')
})
