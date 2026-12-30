export type Measure = (text: string) => number

export interface Block {
  lines: string[]
  scale: number
  width: number
}

export const pick = (text: string, lang: 'en' | 'pt') => {
  const at = text.indexOf('||')
  if (at < 0) return text
  const [en, pt] = [text.slice(0, at), text.slice(at + 2)]
  return (lang === 'pt' ? pt || en : en || pt).trim()
}

const squeeze = (text: string) => text.replace(/[^\S\n]+/g, ' ').trim()

export function wrap(words: string[], limit: number, measure: Measure) {
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const longer = line ? `${line} ${word}` : word
    if (line && measure(longer) > limit) {
      lines.push(line)
      line = word
    } else line = longer
  }
  if (line) lines.push(line)
  return lines
}

export function balance(text: string, count: number, measure: Measure) {
  const words = text.split(' ')
  if (count < 2 || words.length < 2) return [text]
  let low = Math.max(...words.map(measure))
  let high = measure(text)
  let best = wrap(words, low, measure)
  if (best.length <= count) high = low
  for (let i = 0; i < 18 && high - low > high * 0.004; i++) {
    const middle = (low + high) / 2
    const lines = wrap(words, middle, measure)
    if (lines.length <= count) {
      high = middle
      best = lines
    } else low = middle
  }
  return best.length <= count ? best : wrap(words, high * 1.0001, measure)
}

export interface Limits {
  shrink?: number
  lines?: number
}

const widest = (lines: string[], measure: Measure) => lines.reduce((most, line) => Math.max(most, measure(line)), 0)

export function fitBlock(text: string, width: number | null, measure: Measure, { shrink = 0.72, lines = 5 }: Limits = {}): Block {
  const rows = squeeze(text).split('\n').map(squeeze)
  const natural = widest(rows, measure)
  if (!width || natural <= width) return { lines: rows, scale: 1, width: natural }
  if (natural * shrink <= width) return { lines: rows, scale: width / natural, width }
  let best: Block | null = null
  for (let count = 2; count <= lines; count++) {
    const split = rows.flatMap((row) => (measure(row) * shrink > width ? balance(row, count, measure) : [row]))
    const most = widest(split, measure)
    const scale = Math.min(1, width / most)
    if (!best || scale > best.scale * 1.02) best = { lines: split, scale, width: most * scale }
    if (scale >= shrink) break
  }
  return best!
}

const STOPS = /[.!?;:](?=\s)|,(?= (?:with|featuring|whatever|built|including|which|where|so|com|que|onde|feito|feita|escrito|escrita|incluindo)\b)| (?=(?:with|featuring|built with|using|com|feito com|feita com|usando)\b)/g

const tidy = (text: string) => text.replace(/[\s,;:–—-]+$/, '')

export function gist(text: string, limit = 96) {
  const whole = squeeze(text.replace(/\n/g, ' '))
  if (whole.length <= limit) return whole.replace(/[,;:]$/, '')
  let cut = 0
  for (const stop of whole.matchAll(STOPS)) {
    if (stop.index > limit) break
    if (stop.index >= Math.min(24, limit * 0.4)) cut = stop.index
  }
  if (cut) {
    const part = tidy(whole.slice(0, cut))
    return /[.!?]$/.test(part) ? part : `${part}.`
  }
  const space = whole.lastIndexOf(' ', limit - 1)
  return `${tidy(whole.slice(0, space > limit * 0.5 ? space : limit - 1))}…`
}

export const shout = (text: string) => {
  const loud = squeeze(text).toUpperCase()
  return !loud || /[.!?…:]$/.test(loud) ? loud : `${loud}.`
}

export const twoDigits = (value: number) => String(value).padStart(2, '0')

export const hostOf = (href: string) => {
  try {
    const url = new URL(href)
    if (url.protocol === 'mailto:') return url.pathname
    const path = url.pathname.replace(/\/+$/, '')
    const host = url.hostname.replace(/^www\./, '')
    return path && path.length + host.length <= 34 ? host + path : host
  } catch {
    return ''
  }
}

const MONTHS: Record<string, string> = { jan: 'jan', feb: 'fev', mar: 'mar', apr: 'abr', may: 'mai', jun: 'jun', jul: 'jul', aug: 'ago', sep: 'set', oct: 'out', nov: 'nov', dec: 'dez' }

export const localDate = (text: string, lang: 'en' | 'pt') => {
  const clean = squeeze(text)
  if (lang === 'en') return clean
  if (/^present$/i.test(clean)) return 'hoje'
  return clean.replace(/^([a-z]{3})[a-z]*(?= \d{4}$)/i, (month) => MONTHS[month.slice(0, 3).toLowerCase()] ?? month)
}
