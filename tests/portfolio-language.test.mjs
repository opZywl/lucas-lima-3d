import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { localized, markOf, untranslated } from '../src/portfolio/language.ts'
import { downloads, lines, projects } from '../src/portfolio/portuguese.ts'

const portfolio = JSON.parse(readFileSync(new URL('../public/assets/data/portfolio.json', import.meta.url), 'utf8'))

test('each language is written once and the source stays as it came', () => {
  const before = JSON.stringify(portfolio)
  const pt = localized(portfolio, 'pt')
  assert.equal(localized(portfolio, 'pt'), pt)
  assert.notEqual(localized(portfolio, 'en'), pt)
  assert.equal(JSON.stringify(portfolio), before)
})

test('in Portuguese the bio, the jobs and the dates change, names and links do not', () => {
  const source = { ...portfolio, bio: "Hello! I'm Lucas, a software developer based in São Paulo, Brazil.", jobs: [{ role: 'Full Stack Developer', company: 'ERA', start: 'Aug 2024', end: 'Present' }] }
  const pt = localized(source, 'pt')
  assert.match(pt.bio, /^Olá!/)
  assert.deepEqual(pt.jobs[0], { role: 'Desenvolvedor Full Stack', company: 'ERA', start: 'ago 2024', end: 'hoje' })
  pt.projects.forEach((project, index) => {
    assert.equal(project.title, portfolio.projects[index].title)
    assert.equal(project.url, portfolio.projects[index].url)
  })
})

test('a text the site changed is reported, a new one is shown as it came', () => {
  const [first, ...rest] = portfolio.projects
  const source = { ...portfolio, projects: [{ ...first, description: 'Something else.' }, { ...first, id: 'brand-new', description: 'Just born.' }, ...rest] }
  const missing = untranslated(source)
  assert.ok(missing.includes('Something else.') && missing.includes('Just born.'))
  assert.equal(localized(source, 'pt').projects[1].description, 'Just born.')
  assert.equal(localized(source, 'en').projects[0].line, undefined)
})

test('every translation carries the mark of an English text and every line fits a board', () => {
  for (const [mark, text] of [...Object.values(projects), ...Object.values(downloads)]) {
    assert.match(mark, /^[0-9a-z]{5,7}$/)
    assert.ok(text.length > 20)
  }
  for (const { en, pt } of Object.values(lines)) for (const line of [en, pt]) assert.ok(line.length <= 80 && line.endsWith('.'), line)
  assert.equal(markOf('a'), markOf('a'))
  assert.notEqual(markOf('a'), markOf('b'))
})

test('what still waits for Portuguese', (context) => {
  for (const text of untranslated(portfolio)) context.diagnostic(`Portuguese missing: ${text}`)
})
