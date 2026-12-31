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
const PARTS = ['.badge', '.gems', '.lap', '.hud-tiles .tile', '.minimap', '.speed', '.prompt', '.toasts > *', '.shelf > *', '.touch-base', '.touch-pedal', '.touch-button']
const only = process.argv.slice(2)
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
    const boxes = parts.flatMap((part) => [...document.querySelectorAll(part)].map((node) => ({ part, box: node.getBoundingClientRect() }))).filter(({ box }) => box.width && box.height)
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

const notice = () => {
  window.__ui.prompt({ id: 'x', label: { en: 'View project', pt: 'Ver projeto' }, hint: { en: 'lucas-lima.xyz', pt: 'lucas-lima.xyz' } })
  window.__ui.toast({ en: 'UNWRAPPED.', pt: 'DESEMBRULHADO.' }, { en: 'achievement: Open a gift in the village.', pt: 'conquista: Abra um presente na vila.' }, 'trophy')
}
const lap = () => window.__ui.lap(41.2, 68.112)

const ALL = Object.keys(SCREENS)
const FINGERS = ALL.filter((name) => SCREENS[name].touch)
const DRIVE = { screen: 'drive', speed: '128' }
const CHECKS = [
  { name: 'fechar e proximo ficam parados de projeto em projeto', on: ALL, query: { screen: 'project', index: '0' }, run: steady },
  { name: 'o carro inteiro aparece ao lado do guarda-roupa', on: ALL, query: { screen: 'wardrobe' }, run: seen },
  { name: 'nada fica por cima de nada dirigindo', on: FINGERS, query: DRIVE, run: apart },
  { name: 'nada fica por cima de nada na volta cronometrada', on: FINGERS, query: DRIVE, act: lap, run: apart },
  { name: 'nada fica por cima de nada com aviso', on: FINGERS, query: DRIVE, act: notice, run: apart }
]

const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu', '--mute-audio'] })
let wrong = 0
try {
  for (const { name, on, query, act, run } of CHECKS) {
    for (const touch of [true, false]) {
      const screens = on.filter((id) => (!only.length || only.includes(id)) && !!SCREENS[id].touch === touch)
      if (!screens.length) continue
      const shown = await show(browser, touch, query)
      for (const screen of screens) {
        await shown.fit(screen)
        if (act) {
          await shown.page.evaluate(act)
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
