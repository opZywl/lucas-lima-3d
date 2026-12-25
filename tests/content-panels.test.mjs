import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { panelOf, styleOf } from '../src/content/screens/panels.ts'

const portfolio = JSON.parse(readFileSync(new URL('../public/assets/data/portfolio.json', import.meta.url), 'utf8'))
const both = (text) => ({ en: text, pt: text })
const title = (...lines) => ({ en: lines, pt: lines })
const words = {
  titles: { projects: title('PROJECT', 'SSS'), jobs: title('EXPERI', 'ENCE.'), stack: title('TECH', 'STACK'), certificates: title('CERTIFI', 'CATES.'), downloads: title('DOWN', 'LOADS.'), socials: title('LIN', 'KS.'), about: title('LUCAS', 'LIMA.'), now: { en: ['RIGHT', 'NOW.'], pt: ['AGO', 'RA.'] }, map: title('WORLD', 'MAP.') },
  sections: Object.fromEntries(['projects', 'jobs', 'stack', 'certificates', 'downloads', 'socials'].map((key) => [key, both(key)])),
  biomes: { lucas: { name: both('LUCAS LIMA') } },
  count: Object.fromEntries(['projects', 'certificates', 'downloads', 'links', 'jobs', 'tools'].map((key) => [key, (n) => both(`${n} ${key}`)])),
  L: { building: both('building'), learning: both('learning'), reading: both('reading'), here: { en: 'You are here', pt: 'Você está aqui' }, tag: both('open world portfolio') },
  socialLines: { github: both('code'), link: both('link') },
  iconOf: (social) => (social.id === 'github' ? 'github' : 'link'),
  places: [{ id: 'lucas', x: 0, z: 0 }]
}
const empty = { ...portfolio, projects: [], jobs: [], stack: [], certificates: [], downloads: [], socials: [], building: [], learning: [], reading: '', status: '', location: '', name: '' }
const screen = (rest) => ({ name: 'x', at: [1, 2, 3], yaw: 0, pitch: 0, width: 2, height: 1, ...rest })
const KINDS = ['project', 'projects', 'now', 'job', 'jobs', 'stack', 'certificate', 'certificates', 'download', 'downloads', 'social', 'socials', 'about', 'map', 'photo', 'image', 'nonsense', undefined]

test('every kind gives a panel, also without any data', () => {
  for (const source of [portfolio, empty]) {
    for (const lang of ['en', 'pt']) {
      for (const kind of KINDS) {
        for (const extra of [{}, { index: 0 }, { index: 999 }, { id: 'github' }, { id: 'nobody' }, { index: -1 }, { src: 7 }]) {
          const panel = panelOf(screen({ kind, ...extra }), source, lang, words)
          assert.ok(panel.kind)
          for (const key of ['title', 'mark', 'number', 'text', 'meta', 'picture', 'icon']) assert.equal(typeof panel[key], 'string', `${kind} ${key}`)
          assert.ok(!JSON.stringify(panel).includes('undefined'))
        }
      }
    }
  }
})

test('a project shows its number, a loud title and one line', () => {
  const panel = panelOf(screen({ kind: 'project', index: 0 }), portfolio, 'en', words)
  assert.equal(panel.title, 'FDP CLIENT.')
  assert.equal(panel.number, `01 / ${portfolio.projects.length}`)
  assert.ok(panel.text.length > 10 && panel.text.length <= 105)
  assert.equal(panel.picture, portfolio.projects[0].image)
})

test('an index beyond the list falls back to the title card of the section', () => {
  const panel = panelOf(screen({ kind: 'project', index: 99 }), portfolio, 'en', words)
  assert.equal(panel.kind, 'section')
  assert.deepEqual(panel.lines, ['PROJECT', 'SSS'])
  assert.equal(panel.text, `${portfolio.projects.length} projects`)
})

test('ids work for lists and dates follow the language', () => {
  assert.equal(panelOf(screen({ kind: 'social', id: 'GitHub' }), portfolio, 'en', words).icon, 'github')
  assert.equal(panelOf(screen({ kind: 'download', id: 'zavz-inject' }), portfolio, 'en', words).title, 'ZAVZ INJECT.')
  assert.equal(panelOf(screen({ kind: 'job', index: 0 }), portfolio, 'pt', words).meta, 'fev 2022 – hoje')
})

test('the style follows the light of the board', () => {
  assert.equal(styleOf(screen({ kind: 'project' }), 'project'), 'led')
  assert.equal(styleOf(screen({ lit: false }), 'certificate'), 'paper')
  assert.equal(styleOf(screen({ glow: 0 }), 'job'), 'wood')
  assert.equal(styleOf(screen({ lit: false, style: 'black' }), 'job'), 'black')
  assert.equal(styleOf(screen({ lit: false, style: 'led' }), 'job'), 'black')
  assert.equal(styleOf(screen({ style: 'nonsense' }), 'job'), 'led')
})
