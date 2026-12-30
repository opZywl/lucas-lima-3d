import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { registerHooks, stripTypeScriptTypes } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { after, beforeEach, test } from 'node:test'
import { source } from '../tools/snapshot.mjs'

registerHooks({
  resolve: (specifier, context, next) => next(specifier.startsWith('.') && !/\.[a-z]+$/.test(specifier) ? `${specifier}.ts` : specifier, context),
  load(url, context, next) {
    if (!url.endsWith('/src/portfolio/data.ts')) return next(url, context)
    const code = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8')).replaceAll('import.meta.env.BASE_URL', '"/lucas-lima-3d/"')
    return { format: 'module', source: code, shortCircuit: true }
  }
})

const { loadPortfolio } = await source('portfolio/data.ts')
const { ENDPOINT, MIRROR } = await source('portfolio/normalize.ts')
const snapshot = JSON.parse(await readFile(new URL('../public/assets/data/portfolio.json', import.meta.url), 'utf8'))
const known = snapshot.projects[0]

const site = {
  content: { footerName: 'Lucas Lima', name: 'Zywl' },
  socials: [{ id: 'github', label: 'GitHub', href: 'https://github.com/opzywl', visible: true, order: 0 }],
  projects: [
    { id: 'brand-new', title: 'Brand new', description: 'x', image: '/images/new.png', liveUrl: 'https://example.com', visible: true, order: 1 },
    { id: known.id, title: 'Renamed', description: 'y', image: '/images/other.png', liveUrl: 'https://example.com', visible: true, order: 0 }
  ]
}

const original = { fetch: globalThis.fetch, location: globalThis.location, navigator: Object.getOwnPropertyDescriptor(globalThis, 'navigator') }
const calls = []
const answer = (body, status = 200) => new Response(JSON.stringify(body), { status })

function pretend({ origin = MIRROR, online = true, live = async () => answer(site), local = async () => answer(snapshot) }) {
  globalThis.location = { origin }
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: online }, configurable: true })
  globalThis.fetch = (url, options) => {
    calls.push(String(url))
    return String(url) === ENDPOINT ? live(options) : local(options)
  }
}

beforeEach(() => (calls.length = 0))
after(() => {
  globalThis.fetch = original.fetch
  globalThis.location = original.location
  if (original.navigator) Object.defineProperty(globalThis, 'navigator', original.navigator)
})

test('live: the admin wins, bundled pictures stay, new projects use the mirror', async () => {
  pretend({})
  const portfolio = await loadPortfolio()
  assert.equal(portfolio.live, true)
  assert.deepEqual(portfolio.projects.map((project) => project.title), ['Renamed', 'Brand new'])
  assert.equal(portfolio.projects[0].image, known.image)
  assert.equal(portfolio.projects[1].image, `${MIRROR}/images/new.png`)
  assert.ok(calls.includes('/lucas-lima-3d/assets/data/portfolio.json'))
})

test('live: any other address, or no network, never calls the site', async () => {
  for (const situation of [{ origin: 'http://localhost:5199' }, { online: false }]) {
    calls.length = 0
    pretend(situation)
    const portfolio = await loadPortfolio()
    assert.equal(portfolio.live, false)
    assert.equal(portfolio.projects.length, snapshot.projects.length)
    assert.ok(!calls.includes(ENDPOINT))
  }
})

test('live: a slow site is aborted and the snapshot answers', async () => {
  let aborted = false
  pretend({
    live: ({ signal }) =>
      new Promise((_, reject) =>
        signal.addEventListener('abort', () => {
          aborted = true
          reject(signal.reason)
        })
      )
  })
  const late = new Promise((_, reject) => setTimeout(reject, 20000, new Error('still waiting for the slow site')).unref())
  const portfolio = await Promise.race([loadPortfolio({ timeout: 60 }), late])
  assert.ok(aborted)
  assert.equal(portfolio.live, false)
  assert.equal(portfolio.projects.length, snapshot.projects.length)
})

test('live: refused, broken or empty answers fall back to the snapshot', async () => {
  const answers = [async () => answer({}, 429), async () => new Response('<html>'), async () => answer({}), async () => answer({ ...site, projects: [] }), async () => Promise.reject(new TypeError('blocked'))]
  for (const live of answers) {
    pretend({ live })
    const portfolio = await loadPortfolio()
    assert.equal(portfolio.live, false)
    assert.equal(portfolio.projects.length, snapshot.projects.length)
  }
})

test('nothing reachable still gives a valid, empty portfolio', async () => {
  const warn = console.warn
  console.warn = () => {}
  pretend({ online: false, local: async () => answer({}, 404) })
  const portfolio = await loadPortfolio()
  console.warn = warn
  assert.equal(portfolio.name, 'Lucas Lima')
  assert.deepEqual([portfolio.projects, portfolio.socials, portfolio.jobs], [[], [], []])
})
