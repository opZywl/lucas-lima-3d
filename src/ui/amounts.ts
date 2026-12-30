import type { Lang } from '../types'

const printers = new Map<string, Intl.NumberFormat>()

const tidy = (value: number, lang: Lang, digits: number) => {
  const key = `${lang}${digits}`
  let printer = printers.get(key)
  if (!printer) printers.set(key, (printer = new Intl.NumberFormat(lang === 'pt' ? 'pt-BR' : 'en', { maximumFractionDigits: digits, useGrouping: false })))
  return printer.format(value)
}

const digits = (total: number) => (total <= 5 ? 1 : 0)

export function amount(value: number, total: number, lang: Lang, unit = '') {
  const places = unit === 'km' || unit === 'min' || unit === 's' ? digits(total) : 0
  const scale = 10 ** places
  const shown = value >= total ? total : Math.floor(value * scale) / scale
  return `${tidy(shown, lang, places)}/${tidy(total, lang, places)}${unit ? ` ${unit}` : ''}`
}

export function kilometres(km: number, lang: Lang) {
  return km < 1 ? `${Math.floor(km * 1000)} m` : `${tidy(km, lang, km < 100 ? 1 : 0)} km`
}

export function hours(minutes: number) {
  const whole = Math.floor(minutes)
  if (whole < 60) return `${whole} min`
  return `${Math.floor(whole / 60)} h ${String(whole % 60).padStart(2, '0')}`
}

export function clock(seconds: number, lang: Lang = 'en') {
  const total = Math.max(0, Math.round(seconds * 1000))
  const [minutes, rest] = [Math.floor(total / 60000), total % 60000]
  return `${String(minutes).padStart(2, '0')}:${String(Math.floor(rest / 1000)).padStart(2, '0')}${lang === 'pt' ? ',' : '.'}${String(rest % 1000).padStart(3, '0')}`
}
