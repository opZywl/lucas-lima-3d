export interface BoneInfo {
  name: string
  parent: number
  at: [number, number, number]
}

export interface FolkMeta {
  unit: number
  bones: BoneInfo[]
  zones: string[]
  parts: string[]
  triangles: number[][]
  levels: { at: number; vertices: number; indices: number }[]
}

export interface FolkLevel {
  count: number
  packed: Int16Array
  normal: Int8Array
  color: Uint8Array
  joints: Uint8Array
  weights: Uint8Array
  info: Uint8Array
  uv: Uint16Array
  index: Uint16Array
}

export interface Folk {
  meta: FolkMeta
  levels: FolkLevel[]
  partOf: Map<string, number>
}

export function readFolk(meta: FolkMeta, buffer: ArrayBuffer): Folk {
  const levels = meta.levels.map(({ at, vertices, indices }) => {
    let cursor = at
    const take = (bytes: number) => {
      const from = cursor
      cursor += bytes
      return from
    }
    return {
      count: vertices,
      packed: new Int16Array(buffer, take(vertices * 8), vertices * 4),
      normal: new Int8Array(buffer, take(vertices * 4), vertices * 4),
      color: new Uint8Array(buffer, take(vertices * 4), vertices * 4),
      joints: new Uint8Array(buffer, take(vertices * 4), vertices * 4),
      weights: new Uint8Array(buffer, take(vertices * 4), vertices * 4),
      info: new Uint8Array(buffer, take(vertices * 4), vertices * 4),
      uv: new Uint16Array(buffer, take(vertices * 4), vertices * 2),
      index: new Uint16Array(buffer, take(indices * 2), indices)
    }
  })
  return { meta, levels, partOf: new Map(meta.parts.map((name, i) => [name, i])) }
}
