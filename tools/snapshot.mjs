import { createHash } from 'node:crypto'
import fs from 'node:fs'
import * as nodeModule from 'node:module'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const folder = path.join(root, 'public', 'assets', 'data')
const pictures = path.join(folder, 'projects')
const AGENT = 'opzywl-espelho'
const RECIPE = 'webp 1024x576 cover q80 v1'

if (!process.features.typescript) {
  nodeModule.registerHooks({
    load(url, context, next) {
      if (!url.endsWith('.ts')) return next(url, context)
      const code = nodeModule.stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'))
      return { format: 'module', source: code, shortCircuit: true }
    }
  })
}

export const source = (file) => import(new URL(`../src/${file}`, import.meta.url))

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function download(url, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { 'User-Agent': AGENT }, signal: AbortSignal.timeout(20000) })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      return response
    } catch (error) {
      if (attempt === tries) throw new Error(`${url}: ${error.message}`)
      await sleep(attempt * 1500)
    }
  }
}

async function downloadPicture(urls) {
  const failures = []
  for (const url of urls) {
    try {
      const response = await download(url, 2)
      if (!response.headers.get('content-type')?.startsWith('image/')) throw new Error(`${url}: not a picture`)
      return Buffer.from(await response.arrayBuffer())
    } catch (error) {
      failures.push(error.message)
    }
  }
  throw new Error(failures.join('; '))
}

const read = (file, fallback) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : fallback)

function write(file, value) {
  const content = `${JSON.stringify(value, null, 2)}\n`
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n') === content) return false
  fs.writeFileSync(file, content)
  return true
}

export async function snapshot() {
  const { ENDPOINT, mirrored, normalize } = await source('portfolio/normalize.ts')
  const { default: sharp } = await import('sharp')
  const portfolio = normalize(await (await download(ENDPOINT)).json())
  fs.mkdirSync(pictures, { recursive: true })

  const seals = path.join(folder, 'pictures.json')
  const before = read(seals, {})
  const after = {}
  const changes = []

  for (const project of portfolio.projects) {
    const origin = project.image
    const file = path.join(pictures, `${project.id}.webp`)
    project.image = origin ? `data/projects/${project.id}.webp` : ''
    if (!origin) continue
    try {
      const original = await downloadPicture([...new Set([mirrored(origin), origin])])
      const seal = createHash('sha256').update(RECIPE).update(original).digest('hex').slice(0, 32)
      after[project.id] = seal
      if (before[project.id] === seal && fs.existsSync(file)) continue
      const picture = await sharp(original).rotate().resize(1024, 576, { fit: 'cover' }).flatten({ background: '#110f10' }).webp({ quality: 80, effort: 6 }).toBuffer()
      fs.writeFileSync(file, picture)
      changes.push(`projects/${project.id}.webp`)
    } catch (error) {
      console.warn(`picture kept as it was: ${error.message}`)
      if (fs.existsSync(file)) after[project.id] = before[project.id] ?? ''
      else project.image = mirrored(origin)
    }
  }

  for (const name of fs.readdirSync(pictures)) {
    if (name.endsWith('.webp') && !portfolio.projects.some((project) => project.image.endsWith(`/${name}`))) {
      fs.rmSync(path.join(pictures, name))
      changes.push(`projects/${name} removed`)
    }
  }

  if (write(seals, after)) changes.push('pictures.json')
  if (write(path.join(folder, 'portfolio.json'), portfolio)) changes.push('portfolio.json')
  return { portfolio, changes }
}

export async function drawIcons() {
  const { icon, iconNames } = await source('ui/icons.ts')
  const target = path.join(root, 'public', 'assets', 'icons')
  fs.mkdirSync(target, { recursive: true })
  for (const name of iconNames) fs.writeFileSync(path.join(target, `${name}.svg`), `${icon(name, { color: '#fff' })}\n`)
  for (const file of fs.readdirSync(target)) if (!iconNames.includes(file.replace(/\.svg$/, ''))) fs.rmSync(path.join(target, file))
  return iconNames.length
}

const direct = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href

if (direct && process.argv.includes('--icons')) {
  console.log(`${await drawIcons()} icons`)
} else if (direct) {
  const { portfolio, changes } = await snapshot()
  const counts = ['projects', 'socials', 'jobs', 'stack', 'certificates', 'downloads'].map((key) => `${portfolio[key].length} ${key}`)
  console.log(counts.join(', '))
  console.log(changes.length ? `changed: ${changes.join(', ')}` : 'nothing changed')
  const { untranslated } = await source('portfolio/language.ts')
  for (const text of untranslated(portfolio)) console.log(`${process.env.GITHUB_ACTIONS ? '::warning title=Portuguese missing::' : 'Portuguese missing: '}${text}`)
}
