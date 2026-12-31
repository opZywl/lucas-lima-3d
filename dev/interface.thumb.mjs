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
const said = []
const wait = (ms) => new Promise((done) => setTimeout(done, ms))
const only = process.argv.slice(2)

const show = async (browser, name, query) => {
  const { size, safe = NONE, touch = false } = SCREENS[name]
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1, isMobile: touch, hasTouch: touch })
  const page = await context.newPage()
  const [top, right, bottom, left] = safe
  await (await context.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top, right, bottom, left, topMax: top, rightMax: right, bottomMax: bottom, leftMax: left } })
  await page.goto(`http://localhost:5199/dev/interface.html?${new URLSearchParams({ touch: touch ? '1' : '0', lang: 'pt', settle: '200', ...query })}`, { waitUntil: 'load', timeout: 30000 })
  await page.waitForFunction('window.__ready', null, { timeout: 30000 })
  return { page, close: () => context.close().catch(() => {}) }
}

const steady = async (browser, name) => {
  const { page, close } = await show(browser, name, { screen: 'project', index: '0' })
  const spots = []
  const total = await page.evaluate(() => Number(document.querySelector('.panel-note').textContent.split('/')[1]))
  for (let i = 0; i < total; i++) {
    await wait(30)
    spots.push(
      await page.evaluate(() => {
        const out = ['.panel-close', '.project-step.is-after'].map((part) => {
          const { left, top, width, height } = document.querySelector(part).getBoundingClientRect()
          return [left, top, width, height].map(Math.round).join(' ')
        })
        document.querySelector('.project-step.is-after').click()
        return out
      })
    )
  }
  await close()
  const places = [0, 1].map((at) => new Set(spots.map((spot) => spot[at])).size)
  return places.every((count) => count === 1) ? '' : `fechar em ${places[0]} lugares, proximo em ${places[1]}`
}

const CHECKS = { 'fechar e proximo ficam parados de projeto em projeto': { run: steady, on: Object.keys(SCREENS) } }

const free = await slot('chrome', 2)
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-gpu', '--mute-audio'] })
try {
  for (const [name, { run, on }] of Object.entries(CHECKS)) {
    for (const screen of on.filter((id) => !only.length || only.includes(id))) {
      const wrong = await run(browser, screen).catch((error) => error.message.slice(0, 200))
      if (wrong) said.push(`${screen}: ${wrong}`)
      console.log(`${wrong ? 'ERRO' : 'ok  '} ${name}, ${screen}${wrong ? `: ${wrong}` : ''}`)
    }
  }
} finally {
  await browser.close().catch(() => {})
  free()
}
process.exitCode = said.length ? 1 : 0
