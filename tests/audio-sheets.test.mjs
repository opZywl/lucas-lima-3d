import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const at = (path) => new URL(`../${path}`, import.meta.url)
const json = (path) => JSON.parse(fs.readFileSync(at(path), 'utf8'))
const { clips } = json('src/audio/bank.json')
const extra = { wings: json('src/wings/data/voice.json'), hunt: json('src/hunt/voice.json'), peak: json('src/hunt/peak/voice.json') }
const magic = json('src/audio/magic.json')

test('extra sheets: no sound takes the name of another one', () => {
  const owner = new Map(Object.values(clips).flatMap((sheet) => Object.keys(sheet.clips).map((name) => [name, 'bank'])))
  for (const [who, sheet] of Object.entries({ ...extra, magic }))
    for (const name of Object.keys(sheet.clips)) {
      assert.equal(owner.get(name), undefined, `${who} repeats ${name} from ${owner.get(name)}`)
      owner.set(name, who)
    }
})

test('extra sheets: each file is there, stays small and its takes never overlap', () => {
  for (const { file, clips: sounds } of Object.values(extra)) {
    const data = fs.readFileSync(at(`public/assets/sky/${file}`))
    assert.equal(data.toString('latin1', 4, 8), 'ftyp', file)
    assert.ok(data.length < 400_000, `${file} ${data.length} bytes`)
    const takes = Object.values(sounds).flat().toSorted((a, b) => a[0] - b[0])
    for (let i = 1; i < takes.length; i++) assert.ok(takes[i][0] >= takes[i - 1][0] + takes[i - 1][1], `${file} ${i}`)
  }
})

test('hunt: every sound made for the hunters is played somewhere', () => {
  const folder = at('src/hunt/')
  const code = fs.readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.ts')).map((name) => fs.readFileSync(new URL(name.replaceAll('\\', '/'), folder), 'utf8')).join('\n')
  for (const name of Object.keys(extra.hunt.clips)) assert.ok(code.includes(`'${name}'`), name)
})
