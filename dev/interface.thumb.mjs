import { chromium } from '@playwright/test'
import { slot } from '../tools/lock.mjs'

const NONE = [0, 0, 0, 0]
const SCREENS = {
  small: { size: [360, 640], touch: true },
  pixel: { size: [412, 839], touch: true },
  iphone: { size: [390, 664], touch: true },
  tall: { size: [390, 844], safe: [47, 0, 34, 0], touch: true },
  pixelSide: { size: [863, 360], touch: true },
  iphoneSide: { size: [844, 340], safe: [0, 47, 21, 47], touch: true },
  smallSide: { size: [640, 330], touch: true },
  tablet: { size: [820, 1180], safe: [24, 0, 20, 0], touch: true },
  tabletSide: { size: [1180, 820], safe: [24, 0, 20, 0], touch: true },
  laptop: { size: [1366, 768] },
  desk: { size: [1920, 1080] }
}
const PARTS = ['.badge', '.gems', '.lap', '.hud-tiles .tile', '.minimap', '.speed', '.prompt', '.hints', '.toasts > *', '.shelf > *', '.hap-card', '.rail-card', '.spell-card', '.touch-base', '.touch-pedal', '.touch-button']
const words = process.argv.slice(2)
const only = words.filter((word) => word in SCREENS)
const asked = words.filter((word) => !(word in SCREENS))
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

const show = async (browser, touch, query) => {
  const context = await browser.newContext({ viewport: { width: 400, height: 700 }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch })
  const page = await context.newPage()
  const cdp = await context.newCDPSession(page)
  await page.goto(`http://localhost:5199/dev/interface.html?${new URLSearchParams({ touch: touch ? '1' : '0', lang: 'pt', settle: '200', ...query })}`, { waitUntil: 'load', timeout: 30000 })
  await page.waitForFunction('window.__ready', null, { timeout: 30000 })
  const fit = async (name) => {
    const { size, safe = NONE } = SCREENS[name]
    const [top, right, bottom, left] = safe
    await page.setViewportSize({ width: size[0], height: size[1] })
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } })
    await wait(250)
  }
  return { page, fit, close: () => context.close().catch(() => {}) }
}

const steady = async ({ page }) => {
  const spots = await page.evaluate(async () => {
    const out = []
    const total = Number(document.querySelector('.panel-note').textContent.split('/')[1])
    for (let i = 0; i < total; i++) {
      await new Promise(requestAnimationFrame)
      out.push(
        ['.panel-close', '.project-step.is-after'].map((part) => {
          const { left, top, width, height } = document.querySelector(part).getBoundingClientRect()
          return [left, top, width, height].map(Math.round).join(' ')
        })
      )
      document.querySelector('.project-step.is-after').click()
    }
    return out
  })
  const places = [0, 1].map((at) => new Set(spots.map((spot) => spot[at])).size)
  return places.every((count) => count === 1) ? [] : [`fechar em ${places[0]} lugares, proximo em ${places[1]}`]
}

const apart = async ({ page }) =>
  page.evaluate((parts) => {
    const boxes = parts.flatMap((part) => [...document.querySelectorAll(part)].filter((node) => node.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((node) => ({ part, box: node.getBoundingClientRect() }))).filter(({ box }) => box.width && box.height)
    const out = boxes.filter(({ box }) => box.left < 0 || box.top < 0 || box.right > innerWidth || box.bottom > innerHeight).map(({ part }) => `${part} sai da tela`)
    boxes.forEach((a, i) =>
      boxes.slice(i + 1).forEach((b) => {
        const wide = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
        const tall = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
        if (wide > 1 && tall > 1) out.push(`${a.part} sobre ${b.part} ${Math.round(wide)}x${Math.round(tall)}`)
      })
    )
    return out
  }, PARTS)

const seen = async ({ page }) =>
  page.evaluate(async () => {
    const { scaleOf, stageBeside } = await import('/src/ui/room.ts')
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = document.querySelector('.panel')
    const stage = stageBeside({ left, top, width, height }, innerWidth, innerHeight)
    const out = []
    if (stage && scaleOf(stage.room) < 58) out.push(`o carro so tem ${stage.room.width}x${stage.room.height}`)
    if (left < 0 || top < 0 || left + width > innerWidth || top + height > innerHeight) out.push(`o guarda-roupa sai da tela ${[left, top, width, height]}`)
    const hidden = [...document.querySelectorAll('.garment')].filter((node) => node.getClientRects().length).length
    if (hidden < 10) out.push(`so ${hidden} roupas aparecem`)
    return out
  })

const calm = async ({ page }) =>
  page.evaluate(async () => {
    const ui = window.__ui
    const wait = (ms) => new Promise((done) => setTimeout(done, ms))
    const shows = (node) => node.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible' && Number(getComputedStyle(node.parentElement).opacity) > 0.9
    const notes = () => [...document.querySelectorAll('.note')].filter(shows)
    const card = () => !document.querySelector('.arrival').hidden
    const out = new Set()
    const say = (n) => ui.toast({ en: `NOTICE ${n}.`, pt: `AVISO ${n}.` }, { en: 'one at a time', pt: 'um de cada vez' }, 'trophy')
    let seen = 0
    const watch = async (ms) => {
      for (const end = performance.now() + ms; performance.now() < end; await wait(60)) {
        const many = notes().length
        seen = Math.max(seen, many)
        if (many > 1) out.add(`${many} avisos ao mesmo tempo`)
        if (many && card() && document.querySelector('.arrival').checkVisibility()) out.add('aviso junto com o cartao da regiao')
      }
    }
    say(1)
    say(2)
    window.__events.emit('biome', { id: 'serra' })
    await wait(200)
    await watch(3800)
    if (!seen) out.add('o aviso nao veio depois do cartao')
    window.__events.emit('biome', { id: 'praia' })
    await wait(200)
    await watch(400)
    ui.photo()
    await wait(200)
    if (notes().length) out.add('aviso por cima da foto')
    ui.onCapture = () => new Blob(['x'])
    document.querySelector('.photo-bar button').click()
    await wait(500)
    if (notes().length !== 1) out.add(`${notes().length} avisos ao salvar a foto`)
    return [...out]
  })

const early = async ({ page }) =>
  page.evaluate(async () => {
    const ui = window.__ui
    const wait = (ms) => new Promise((done) => setTimeout(done, ms))
    const notes = () => [...document.querySelectorAll('.note')].filter((node) => getComputedStyle(node).visibility === 'visible').length
    const out = []
    ui.toast({ en: 'EARLY.', pt: 'CEDO.' })
    await wait(400)
    if (notes()) out.push('aviso na abertura')
    ui.ready()
    ui.start()
    await wait(3600)
    if (!notes()) out.push('o aviso que esperou nao apareceu dirigindo')
    const before = document.querySelector('.note b')?.textContent
    ui.setLang('en')
    if (document.querySelector('.note b')?.textContent !== 'EARLY.') out.push(`em ingles o aviso continua ${before}`)
    ui.setLang('pt')
    return out
  })

const lands = async ({ page }) =>
  page.evaluate(async () => {
    const wait = (ms) => new Promise((done) => setTimeout(done, ms))
    await wait(900)
    const out = []
    const names = [...document.querySelectorAll('.map-name.is-biome')]
    const frame = document.querySelector('.map-frame').getBoundingClientRect()
    for (const node of names) {
      const { left, right, top, bottom } = node.getBoundingClientRect()
      const name = node.textContent
      if (node.hidden) {
        out.push(`${name} nao aparece`)
        continue
      }
      const [x, y] = [(left + right) / 2, (top + bottom) / 2]
      if (x < frame.left || x > frame.right || y < frame.top || y > frame.bottom) out.push(`${name} fora do mapa`)
      const hit = document.elementFromPoint(x, y)
      if (hit !== node) out.push(`${name} coberto por ${hit?.className}`)
      hit?.click()
      await wait(120)
      const said = document.querySelector('.map-card:not([hidden]) b')?.textContent
      if (`${said}.` !== name) out.push(`tocar em ${name} abre ${said}`)
      if (!document.querySelector('.map-card .button.solid')) out.push(`${name} sem botao para ir`)
      document.querySelector('.map-card-close')?.click()
      await wait(120)
    }
    return out
  })

const alive = async ({ page }) =>
  page.evaluate(async () => {
    if (!document.querySelector('.life')) {
      const bare = new DOMParser().parseFromString(await (await fetch('/')).text(), 'text/html')
      document.body.append(bare.querySelector('style'), bare.querySelector('.life'))
    }
    const [sign, title] = ['.life', '.loader-title'].map((part) => document.querySelector(part).getBoundingClientRect())
    return ['left', 'top', 'height'].filter((side) => Math.abs(sign[side] - title[side]) > 1).map((side) => `${side} ${sign[side].toFixed(0)}, no titulo ${title[side].toFixed(0)}`)
  })

const above = async ({ page }) =>
  page.evaluate(() => {
    const card = document.querySelector('.arrival-card')
    if (!card.checkVisibility()) return ['o cartao nao apareceu']
    const { left, top, right, bottom } = card.getBoundingClientRect()
    const out = new Set(left < 0 || top < 0 || right > innerWidth || bottom > innerHeight ? ['o cartao sai da tela'] : [])
    const parts = [...document.querySelectorAll('.hud *')]
    for (const node of parts) node.style.pointerEvents = 'auto'
    for (const x of [left + 10, (left + right) / 2, right - 10]) {
      for (const y of [top + 10, (top + bottom) / 2, bottom - 10]) {
        const first = document.elementsFromPoint(x, y).find((node) => parts.includes(node))
        if (first && !card.contains(first)) out.add(`coberto por ${first.className}`)
      }
    }
    for (const node of parts) node.style.pointerEvents = ''
    for (const part of ['.speed', '.gems', '.hud-tiles']) {
      const node = document.querySelector(part)
      const box = node.getBoundingClientRect()
      if (node.checkVisibility({ visibilityProperty: true }) && box.left < right - 1 && box.right > left + 1 && box.top < bottom - 1 && box.bottom > top + 1) out.add(`tapa um pedaco de ${part}`)
    }
    return [...out]
  })

const arrive = () => {
  for (const id of ['serra', 'mistico']) window.__events.emit('biome', { id })
}
const notice = () => {
  window.__ui.prompt({ id: 'x', label: { en: 'View project', pt: 'Ver projeto' }, hint: { en: 'lucas-lima.xyz', pt: 'lucas-lima.xyz' } })
  window.__ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
}
const lap = () => window.__ui.lap(41.2, 68.112)
const FAKE = { position: { x: 34, y: 14, z: 42 }, forward: { x: 0, y: 0, z: -1 }, speed: 0 }
const sea = (car) => window.__ui.update({ dt: 0.02, time: 1 }, { ...car, afloat: true })
const held = (car) => {
  for (let i = 0; i < 9; i++) window.__ui.update({ dt: 0.4, time: 1 }, { ...car, throttle: 1 })
}
const ride = (car) => {
  for (let i = 0; i < 90; i++) window.__ui.update({ dt: 0.4, time: 1 }, { ...car, speed: 12 })
}
const shown = (part, word) => async (one) => ((await one.page.evaluate(([part, word]) => [...document.querySelectorAll(part)].some((node) => node.checkVisibility({ visibilityProperty: true }) && node.textContent.includes(word)), [part, word])) ? apart(one) : [`${part} com ${word} nao apareceu`])

const aboard = async () => {
  const { Card } = await import('/src/rails/card.ts')
  const ui = window.__ui
  const rail = new Card(ui, { long: 800, at: (s, spot) => Object.assign(spot, { x: 100 * Math.cos(s / 127), z: 60 * Math.sin(s / 127) }) }, 0)
  rail.show()
  rail.update(300, { en: 'Hopping off as soon as there is room', pt: 'Você desce assim que tiver espaço' })
  for (const note of document.querySelectorAll('.note')) note.click()
  ui.carry(true)
  for (const id of ['praia', 'mistico']) window.__events.emit('biome', { id })
  ui.prompt({ id: 'x', label: { en: 'Hop off', pt: 'Descer' }, hint: { en: 'the owl does not mind', pt: 'a coruja não se importa' } })
  ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
}
const happening = async () => {
  const { Banner } = await import('/src/happenings/banner.ts')
  const banner = (window.__banner ??= new Banner(window.__ui))
  banner.soon('boulder', { name: { en: 'GIANT SNOWBALL.', pt: 'BOLA DE NEVE GIGANTE.' }, task: { en: 'Reach the flags before it reaches you', pt: 'Chegue às bandeiras antes que ela alcance você' } }, 6)
  banner.update(6, 6, '0/3', 128, 40)
}
const running = () => {
  window.__banner.run()
  window.__banner.update(74, 80, '0/3', 128, 40)
  window.__ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
}
const spell = async () => {
  const { Card } = await import('/src/spells/card.ts')
  window.__spell = new Card(window.__ui)
  window.__spell.show('hue-rotate(360deg)', { en: 'ALL THE COLOURS.', pt: 'TODAS AS CORES.' })
  window.__spell.update(0.6, 0.1)
  window.__ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
}
const both = async (one) => {
  const soon = await shown('.hap', 'BOLA DE NEVE')(one)
  await one.page.evaluate(running)
  await wait(450)
  const run = await shown('.note', 'DESEMBRULHADO')(one)
  await one.page.evaluate(() => window.__banner.clear())
  return [...soon.map((text) => `antes: ${text}`), ...run.map((text) => `durante: ${text}`)]
}
const passenger = async (one) => {
  const crash = await shown('.note', 'DESEMBRULHADO')(one)
  const said = await one.page.evaluate(async () => {
    const shows = (node) => node.checkVisibility({ visibilityProperty: true, opacityProperty: true })
    const count = (part) => [...document.querySelectorAll(part)].filter(shows).length
    const useless = ['.touch-base', '.touch-pedal', '.touch-big', '.speed', '.gems', '.arrival']
    const out = useless.filter((part) => count(part)).map((part) => `${part} continua na tela`)
    if (count('.touch-button') !== 2) out.push(`${count('.touch-button')} botoes redondos`)
    for (const part of ['.badge', '.prompt', '.minimap', '.rail-card']) if (!count(part)) out.push(`${part} sumiu`)
    if (!/MÍSTICO/.test(document.querySelector('.badge').textContent)) out.push('o nome da regiao ficou velho')
    const [top, bottom] = innerHeight <= 480 ? [0.25, 0.68] : [0.3, 0.72]
    for (const node of document.querySelectorAll('.hud *, .toasts *, .shelf *, .rail *, .touch *')) {
      if (!shows(node) || !node.matches('.frame, button')) continue
      const box = node.getBoundingClientRect()
      if (box.right > innerWidth * 0.2 && box.left < innerWidth * 0.85 && box.bottom > innerHeight * top && box.top < innerHeight * bottom) out.push(`${node.className} tapa a cena`)
    }
    window.__ui.carry(false)
    window.__ui.prompt(null)
    await new Promise((done) => setTimeout(done, 400))
    for (const part of ['.touch-base', '.touch-pedal', '.touch-big', '.speed', '.gems']) if (!count(part)) out.push(`${part} nao voltou`)
    return out
  })
  return [...crash, ...said]
}

const ALL = Object.keys(SCREENS)
const FINGERS = ALL.filter((name) => SCREENS[name].touch)
const DRIVE = { screen: 'drive', speed: '128', bg: 'mistico' }
const CHECKS = [
  { name: 'fechar e proximo ficam parados de projeto em projeto', on: ALL, query: { screen: 'project', index: '0' }, run: steady },
  { name: 'o carro inteiro aparece ao lado do guarda-roupa', on: ALL, query: { screen: 'wardrobe' }, run: seen },
  { name: 'nada fica por cima de nada dirigindo', on: FINGERS, query: DRIVE, run: apart },
  { name: 'nada fica por cima de nada na volta cronometrada', on: FINGERS, query: DRIVE, act: lap, run: apart },
  { name: 'nada fica por cima de nada com aviso', on: FINGERS, query: DRIVE, act: notice, run: shown('.note', 'DESEMBRULHADO') },
  { name: 'a ajuda do mar aparece inteira', on: ['pixel', 'iphoneSide'], query: DRIVE, act: sea, run: shown('.note', 'bandeiras'), fresh: true },
  { name: 'a ajuda do botao de pular aparece inteira', on: ['pixel', 'iphoneSide'], query: DRIVE, act: ride, run: shown('.note', 'levanta'), fresh: true },
  { name: 'carro preso oferece a volta para a estrada', on: FINGERS, query: { ...DRIVE, speed: '0' }, act: held, run: shown('.prompt', 'estrada') },
  { name: 'o cartao de chegada fica inteiro por cima de tudo', on: FINGERS, query: DRIVE, act: arrive, run: above },
  { name: 'passageiro: a cena fica livre e os pedais voltam depois', on: FINGERS, query: DRIVE, act: aboard, run: passenger, fresh: true },
  { name: 'o cartaz de acontecimento nao tapa nada', on: FINGERS, query: DRIVE, act: happening, run: both, fresh: true },
  { name: 'o cartao de feitico nao tapa nada', on: ALL, query: DRIVE, act: spell, run: shown('.spell', 'hue'), fresh: true },
  { name: 'um aviso por vez, nunca com o cartao da regiao nem na foto', on: ['pixel', 'iphoneSide'], query: DRIVE, run: calm, fresh: true },
  { name: 'na abertura o aviso espera, e ele troca de lingua na tela', on: ['pixel', 'laptop'], query: { screen: 'loader' }, run: early, fresh: true },
  { name: 'tocar no nome de uma regiao no mapa oferece ir para la', on: ALL, query: { screen: 'map' }, run: lands },
  { name: 'o sinal de vida da pagina nua fica no lugar do titulo da abertura', on: ALL, query: { screen: 'loader' }, run: alive }
]

const free = await slot('chrome', 2, 1800000)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu', '--mute-audio'] })
let wrong = 0
try {
  for (const { name, on, query, act, run, fresh } of CHECKS) {
    if (asked.length && !asked.some((word) => name.includes(word))) continue
    for (const touch of [true, false]) {
      const screens = on.filter((id) => (!only.length || only.includes(id)) && !!SCREENS[id].touch === touch)
      if (!screens.length) continue
      let shown = await show(browser, touch, query)
      for (const screen of screens) {
        if (fresh && screen !== screens[0]) {
          await shown.close()
          shown = await show(browser, touch, query)
        }
        await shown.fit(screen)
        if (act) {
          await shown.page.evaluate(act, FAKE)
          await wait(450)
        }
        const said = await run(shown).catch((error) => [error.message.slice(0, 200)])
        wrong += said.length
        console.log(`${said.length ? 'ERRO' : 'ok  '} ${name}, ${screen}${said.length ? `: ${said.join(', ')}` : ''}`)
      }
      await shown.close()
    }
  }
} finally {
  await browser.close().catch(() => {})
  free()
}
process.exitCode = wrong ? 1 : 0
