import assert from 'node:assert/strict'
import test from 'node:test'
import { balance, fitBlock, gist, hostOf, localDate, pick, shout } from '../src/content/texts/words.ts'
import { lookup } from '../src/content/texts/lookup.ts'

const measure = (text) => text.length

test('picks the language and falls back to the other one', () => {
  assert.equal(pick('PROJECTS||PROJETOS', 'en'), 'PROJECTS')
  assert.equal(pick('PROJECTS||PROJETOS', 'pt'), 'PROJETOS')
  assert.equal(pick('LUCAS LIMA.', 'pt'), 'LUCAS LIMA.')
  assert.equal(pick('ONLY||', 'pt'), 'ONLY')
  assert.equal(pick('||SÓ', 'en'), 'SÓ')
})

test('a line that fits stays, a slightly long one shrinks, a long one wraps', () => {
  assert.deepEqual(fitBlock('HELLO', 10, measure), { lines: ['HELLO'], scale: 1, width: 5 })
  const tight = fitBlock('TWELVE CHARS', 10, measure)
  assert.equal(tight.lines.length, 1)
  assert.ok(Math.abs(tight.scale - 10 / 12) < 1e-9)
  const long = fitBlock('A VERY LONG LINE THAT NEEDS SEVERAL ROWS', 12, measure)
  assert.ok(long.lines.length > 2)
  assert.ok(long.width <= 12.0001)
  assert.equal(long.lines.join(' '), 'A VERY LONG LINE THAT NEEDS SEVERAL ROWS')
})

test('explicit breaks are kept and an unbreakable word shrinks', () => {
  assert.deepEqual(fitBlock('ONE\nTWO', null, measure).lines, ['ONE', 'TWO'])
  const huge = fitBlock('UNBREAKABLEWORDTHATISHUGE', 10, measure)
  assert.equal(huge.lines.length, 1)
  assert.ok(huge.width <= 10.0001)
  assert.equal(fitBlock('', 10, measure).lines.length, 1)
})

test('balanced rows have a similar length', () => {
  const rows = balance('MID-LEVEL FULL STACK DEVELOPER', 2, measure)
  assert.equal(rows.length, 2)
  assert.ok(Math.abs(rows[0].length - rows[1].length) < 8)
})

test('the gist ends at a natural stop', () => {
  const text = 'Minecraft Java 1.8.9 mod that turns a phone into a flashlight: where you point it, the game lights up, and everything else stays dark. Built with Java, GLSL, and Node.js, featuring QR Code pairing and motion, camera, and touch controls.'
  assert.equal(gist(text, 96), 'Minecraft Java 1.8.9 mod that turns a phone into a flashlight.')
  assert.equal(gist('Cross-platform launcher built with Rust and Tauri.', 96), 'Cross-platform launcher built with Rust and Tauri.')
  assert.equal(gist('Local media toolkit for background removal, image-to-SVG conversion, KTX/KTX2 textures, audio and video transcription, and PDF editing. A Next.js dashboard.', 60).endsWith('…'), true)
  assert.equal(gist('', 96), '')
  for (const limit of [30, 60, 96, 140]) assert.ok(gist(text, limit).length <= limit + 1)
})

test('titles, hosts and dates', () => {
  assert.equal(shout('Portfolio V1'), 'PORTFOLIO V1.')
  assert.equal(shout('LUCAS LIMA.'), 'LUCAS LIMA.')
  assert.equal(shout(''), '')
  assert.equal(hostOf('https://github.com/opzywl'), 'github.com/opzywl')
  assert.equal(hostOf('mailto:someone@example.com'), 'someone@example.com')
  assert.equal(hostOf('nonsense'), '')
  assert.equal(localDate('Feb 2022', 'pt'), 'fev 2022')
  assert.equal(localDate('Present', 'pt'), 'hoje')
  assert.equal(localDate('Present', 'en'), 'Present')
})

test('keys read the portfolio and survive holes', () => {
  const portfolio = { name: 'Lucas Lima', projects: [{ title: 'ONE' }, { title: 'TWO' }], empty: '' }
  assert.equal(lookup(portfolio, 'name'), 'Lucas Lima')
  assert.equal(lookup(portfolio, 'project.1.title'), 'TWO')
  assert.equal(lookup(portfolio, 'projects.9.title'), null)
  assert.equal(lookup(portfolio, 'projects'), '2')
  assert.equal(lookup(portfolio, 'nothing.here'), null)
  assert.equal(lookup(portfolio, 'empty'), null)
})
