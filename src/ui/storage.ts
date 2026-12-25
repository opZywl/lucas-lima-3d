const key = (name: string) => `lucas-lima-3d:${name}`

export function readStore<T>(name: string): T | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(name)) ?? 'null')
    return value && typeof value === 'object' ? (value as T) : null
  } catch {
    return null
  }
}

export function writeStore(name: string, value: unknown) {
  try {
    localStorage.setItem(key(name), JSON.stringify(value))
  } catch {}
}
