import { detectLang } from '../ui/i18n.ts'
import { reachable } from './net.ts'

const MARK = 'lucas-lima-3d:rescue'
const GRACE = 6000

export const PLAIN = 1
export const LIGHT = 2

export type Trouble = 'lost' | 'broken'

interface Teller {
  onDeviceLost(info: any): void
  onError(info: any): void
}

const read = () => {
  try {
    return Number(sessionStorage.getItem(MARK)) || 0
  } catch {
    return 0
  }
}

const write = (step: number) => {
  try {
    sessionStorage.setItem(MARK, String(step))
    return true
  } catch {
    return false
  }
}

const seen = () => new Promise<void>((done) => (document.hidden ? document.addEventListener('visibilitychange', () => done(), { once: true }) : done()))

let hear = (_: Trouble) => {}
let back = -Infinity

globalThis.document?.addEventListener('visibilitychange', () => (back = performance.now()))

export const step = read()

export const climb = (from: number, webgpu: boolean) => (webgpu && from < PLAIN ? PLAIN : from < LIGHT ? LIGHT : null)

export const excused = (hidden: boolean, sinceBack: number) => hidden || sinceBack < GRACE

export const tookAway = () => excused(document.hidden, performance.now() - back)

export const onTrouble = (handler: (trouble: Trouble) => void) => {
  hear = handler
}

export function watch(renderer: Teller) {
  const { onDeviceLost, onError } = renderer
  renderer.onDeviceLost = (info) => {
    onDeviceLost.call(renderer, info)
    hear('lost')
  }
  renderer.onError = (info) => {
    onError.call(renderer, info)
    hear('broken')
  }
}

export async function rescue(webgpu: boolean, innocent = false) {
  const next = innocent ? step : climb(step, webgpu)
  if (next === null) return false
  await seen()
  if (!(await reachable()) || !write(next)) return false
  location.reload()
  return true
}

export function offer(en: string, pt: string) {
  const retry = document.createElement('button')
  retry.className = 'lost'
  retry.textContent = detectLang() === 'pt' ? pt : en
  retry.onclick = () => location.reload()
  document.querySelector('#ui')!.append(retry)
}
