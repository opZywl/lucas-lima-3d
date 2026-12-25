import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { source } from '../tools/snapshot.mjs'

const { link, mirrored, normalize, text } = await source('portfolio/normalize.ts')

const config = (changes = {}) => ({
  content: { name: 'Zywl', footerName: 'Lucas Lima', bio: 'Hello!' },
  now: { location: 'São Paulo, Brazil', quickStatus: 'Building.', currentlyBuilding: 'one\n\n two \nthree', currentlyLearning: 'Rust', currentlyReading: 'A book' },
  projects: [
    { id: 2, title: 'Second', description: 'b', image: '/projects/b.webp', liveUrl: '/archives/b', githubUrl: '', visible: true, order: 2 },
    { id: 1, title: 'First', description: 'a', image: 'https://cdn.example.com/a.webp', liveUrl: 'https://a.example.com', githubUrl: 'https://github.com/a/a', visible: true, order: 1 },
    { id: 3, title: 'Hidden', description: 'c', image: '/c.webp', liveUrl: 'https://c.example.com', githubUrl: '', visible: false, order: 0 }
  ],
  socials: [
    { id: 'github', label: 'GitHub', href: 'https://github.com/opzywl', visible: true },
    { id: 'instagram', label: 'Instagram', href: '', visible: true },
    { id: 'gmail', label: 'Gmail', href: 'mailto:contato@lucas-lima.dev', visible: true }
  ],
  experience: [
    { id: 2, role: 'Later', company: 'B', startDate: '2024', endDate: 'Present', visible: true, order: 2 },
    { id: 1, role: 'Earlier', company: 'A', startDate: '2022', endDate: '2024', visible: true, order: 1 }
  ],
  techStack: [{ id: 'frontend', title: 'Frontend:', items: ['React', 'React', '', 5, 'Rust'], visible: true, order: 1 }],
  certificates: [
    { id: 1, title: 'Light', institution: 'X', certificateUrl: 'javascript:alert(1)', institutionUrl: 'https://x.example.com/', weight: 10, visible: true },
    { id: 2, title: 'Heavy', institution: 'Y', certificateUrl: 'https://y.example.com/', weight: 90, visible: true }
  ],
  archives: [{ id: 'fdp', slug: 'fdpclient', name: 'FDP CLIENT', desc: 'Mod', visible: true, order: 1 }],
  ...changes
})

test('links: only https and mailto, site paths become absolute', () => {
  assert.equal(link('/archives/zavz-inject'), 'https://lucas-lima.xyz/archives/zavz-inject')
  assert.equal(link(' https://github.com/opZywl '), 'https://github.com/opZywl')
  assert.equal(link('mailto:contato@lucas-lima.dev'), 'mailto:contato@lucas-lima.dev')
  for (const bad of ['http://example.com', 'javascript:alert(1)', 'data:text/html,x', '//evil.example', '/\\evil.example', 'github.com', '#', '', 'https://user:secret@example.com', 'https://exa mple.com', 'java\nscript:alert(1)', null, 42]) {
    assert.equal(link(bad), '', String(bad))
  }
})

test('texts: control characters leave, long ones are cut', () => {
  assert.equal(text(' a\u0007b\u202e c \r\n d '), 'a b  c \n d')
  assert.equal(text('x'.repeat(500), 10).length, 10)
  assert.equal(text({}), '')
})

test('projects: visible only, in the order of the admin, links resolved', () => {
  const { projects } = normalize(config())
  assert.deepEqual(projects.map((project) => project.id), ['1', '2'])
  assert.equal(projects[0].image, 'https://cdn.example.com/a.webp')
  assert.equal(projects[1].image, 'https://lucas-lima.xyz/projects/b.webp')
  assert.equal(projects[1].liveUrl, 'https://lucas-lima.xyz/archives/b')
  assert.equal(mirrored(projects[1].image), 'https://opzywl.github.io/projects/b.webp')
  assert.equal(mirrored(projects[0].image), projects[0].image)
})

test('projects: an id can never leave the folder of the pictures', () => {
  const list = [{ id: '../../evil', title: 'Evil', liveUrl: 'https://e.example.com', order: 1 }]
  assert.equal(normalize(config({ projects: list })).projects[0].id, '-evil')
})

test('the rest of the portfolio', () => {
  const portfolio = normalize(config())
  assert.equal(portfolio.name, 'Lucas Lima')
  assert.equal(portfolio.handle, 'Zywl')
  assert.deepEqual(portfolio.building, ['one', 'two', 'three'])
  assert.deepEqual(portfolio.socials.map((social) => social.id), ['github', 'gmail'])
  assert.deepEqual(portfolio.jobs.map((job) => job.role), ['Earlier', 'Later'])
  assert.deepEqual(portfolio.stack, [{ id: 'frontend', title: 'Frontend', items: ['React', 'Rust'] }])
  assert.deepEqual(portfolio.certificates.map((item) => item.title), ['Heavy', 'Light'])
  assert.equal(portfolio.certificates[1].url, 'https://x.example.com/')
  assert.equal(portfolio.downloads[0].url, 'https://lucas-lima.xyz/archives/fdpclient')
  assert.equal(portfolio.live, false)
})

test('a broken config is refused instead of emptying the world', () => {
  for (const broken of [null, 'oops', [], {}, config({ projects: [] }), config({ projects: 'x' }), config({ socials: null })]) assert.throws(() => normalize(broken))
})

test('the snapshot in the repository is complete', () => {
  const read = (file) => JSON.parse(fs.readFileSync(new URL(`../public/assets/data/${file}`, import.meta.url), 'utf8'))
  const portfolio = read('portfolio.json')
  assert.ok(portfolio.projects.length > 0)
  for (const key of ['name', 'handle', 'bio', 'location', 'status', 'building', 'learning', 'reading', 'projects', 'socials', 'jobs', 'stack', 'certificates', 'downloads', 'live']) assert.ok(key in portfolio, key)
  for (const project of portfolio.projects) {
    if (project.image.startsWith('https:')) continue
    assert.equal(project.image, `data/projects/${project.id}.webp`)
    const picture = fs.readFileSync(new URL(`../public/assets/${project.image}`, import.meta.url))
    assert.equal(picture.subarray(8, 12).toString('latin1'), 'WEBP')
  }
  const links = [...portfolio.projects.flatMap((project) => [project.liveUrl, project.githubUrl]), ...portfolio.socials.map((social) => social.href), ...portfolio.certificates.map((item) => item.url), ...portfolio.downloads.map((item) => item.url)]
  for (const url of links.filter(Boolean)) assert.equal(link(url), url)
})
