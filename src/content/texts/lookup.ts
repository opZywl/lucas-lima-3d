type Bag = Record<string, unknown>

export function lookup(source: unknown, path: string): string | null {
  let node: unknown = source
  for (const part of path.split('.')) {
    if (node === null || typeof node !== 'object') return null
    const bag = node as Bag
    node = part in bag ? bag[part] : Array.isArray(node) ? undefined : bag[`${part}s`]
  }
  if (typeof node === 'string') return node || null
  if (typeof node === 'number') return String(node)
  if (Array.isArray(node)) return String(node.length)
  return null
}
