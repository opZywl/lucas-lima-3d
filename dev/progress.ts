import { writeStore } from '../src/ui/storage'
import type { Ui } from '../src/ui/ui'

interface Inner extends Window {
  __ready?: boolean
  __ui?: Ui
}

const query = new URLSearchParams(location.search)
const get = (name: string, fallback: string) => query.get(name) ?? fallback

const SEED = {
  version: 2,
  finished: 0,
  done: [],
  entries: {
    tour: ['lucas', 'natal', 'praia'],
    places: ['letters', 'monument', 'gallery', 'links', 'cafe', 'tree', 'market', 'station', 'startline', 'pier', 'pitch', 'mill'],
    'places:lucas': 5,
    'places:natal': 3,
    'places:praia': 3,
    'places:serra': 1,
    'at:pier': 1,
    gems: 19,
    bridges: ['bridges:west'],
    km: 23.4,
    minutes: 74,
    horn: 12,
    speed: 134,
    drift: 3.4,
    laps: 2,
    hop: 31,
    leap: 27,
    air: 1.2,
    back: 1,
    side: 1,
    turtle: 1,
    bomb: 7,
    chain: 3,
    wreck: 2,
    letters: 4,
    strike: 1,
    goal: 1,
    seen: ['balloons', 'bombs'],
    won: ['balloons'],
    wins: 1,
    gallery: ['a', 'b', 'c'],
    trail: ['0', '1', '2'],
    socials: 1,
    gift: 1,
    about: ['about'],
    snow: 1.4,
    ice: 120,
    sand: 0.8,
    splash: 1,
    swim: 12,
    greet: ['1', '4'],
    animals: ['dog', 'cat']
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

const ACTS: Record<string, (ui: Ui) => void | Promise<void>> = {
  wardrobe: (ui) => ui.open({ kind: 'achievements', part: 'wardrobe' }),
  follow: (ui) => {
    ui.achievements.places.follow('lighthouse')
    ui.open({ kind: 'map' })
  },
  toasts: async (ui) => {
    const { ledger, places } = ui.achievements
    ledger.reach('leap', 40)
    ledger.reach('hop', 25)
    await wait(200)
    ui.notes.show({ kind: 'place', text: places.get('lighthouse')!.name, detail: places.get('lighthouse')!.line, icon: 'pin', value: 13, total: 44 })
  },
  steps: async (ui) => {
    const { ledger, places } = ui.achievements
    ledger.reach('letters', 5)
    ui.notes.show({ kind: 'place', text: places.get('lighthouse')!.name, detail: places.get('lighthouse')!.line, icon: 'pin', value: 13, total: 44 })
  }
}

if (query.has('empty')) localStorage.clear()
else {
  writeStore('achievements', SEED)
  writeStore('progress', { sparks: [], best: 98.112, goals: 1, leap: 27 })
}

async function run() {
  const jobs = get('views', 'achievements,wardrobe,map,toasts').split(',').map(async (view) => {
    const [name, size = get('frame', '1280x720'), bg = 'lucas'] = view.split('~')
    const [width, height] = size.split('x')
    const frame = document.createElement('iframe')
    frame.width = width
    frame.height = height
    frame.src = `interface.html?lang=${get('lang', 'pt')}&bg=${bg}&screen=${ACTS[name] ? 'drive' : name}${Number(width) < 600 ? '&touch=1' : ''}`
    document.body.append(frame)
    const inner = () => frame.contentWindow as Inner
    while (!inner().__ready) await wait(60)
    await ACTS[name]?.(inner().__ui!)
  })
  await Promise.all(jobs)
  await wait(Number(get('settle', '900')))
  ;(window as Inner).__ready = true
}

void run()
