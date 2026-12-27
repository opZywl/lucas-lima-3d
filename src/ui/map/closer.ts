import { again } from '../../core/net.ts'
import { assetUrl } from '../../core/url.ts'

export interface Tile {
  row: number
  column: number
  picture: ImageBitmap | null
  born: number
  used: number
  urge: number
  asked: boolean
}

const LANES = 4
const KEEP = 56
const POCKET = { keep: 44, side: 384 }

const pull = (path: string, side?: number) =>
  again(async () => {
    const answer = await fetch(assetUrl(path))
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    const file = await answer.blob()
    return side ? createImageBitmap(file, { resizeWidth: side, resizeQuality: 'high' }).catch(() => createImageBitmap(file)) : createImageBitmap(file)
  })

export class Closer {
  readonly rows: number
  readonly columns: number
  onChange: () => void = () => {}
  #have: readonly string[]
  #small: boolean
  #tiles = new Map<number, Tile>()
  #turn = 0
  #busy = 0
  #bring: (path: string, side?: number) => Promise<ImageBitmap>

  constructor(have: readonly string[], small: boolean, bring = pull) {
    this.#have = have
    this.#small = small
    this.#bring = bring
    this.rows = have.length
    this.columns = have[0]?.length ?? 0
  }

  get held() {
    let count = 0
    for (const { picture } of this.#tiles.values()) if (picture) count++
    return count
  }

  begin() {
    this.#turn++
  }

  at(row: number, column: number, urge: number): Tile | null {
    if (this.#have[row]?.[column] !== '1') return null
    const key = row * this.columns + column
    let tile = this.#tiles.get(key)
    if (!tile) this.#tiles.set(key, (tile = { row, column, picture: null, born: 0, used: 0, urge: 0, asked: false }))
    tile.used = this.#turn
    tile.urge = urge
    return tile
  }

  end() {
    while (this.#busy < LANES) {
      let next: Tile | null = null
      for (const tile of this.#tiles.values()) if (!tile.asked && tile.used === this.#turn && (!next || tile.urge < next.urge)) next = tile
      if (!next) break
      this.#ask(next)
    }
    this.#trim()
  }

  clear() {
    for (const { picture } of this.#tiles.values()) picture?.close()
    this.#tiles.clear()
  }

  #ask(tile: Tile) {
    tile.asked = true
    this.#busy++
    const over = (picture: ImageBitmap | null) => {
      this.#busy--
      const key = tile.row * this.columns + tile.column
      if (this.#tiles.get(key) !== tile) return picture?.close()
      if (!picture) return void this.#tiles.delete(key)
      tile.picture = picture
      tile.born = performance.now()
      this.onChange()
    }
    void this.#bring(`terrain/map/${tile.row}_${tile.column}.webp`, this.#small ? POCKET.side : undefined).then(over, () => over(null))
  }

  #trim() {
    const limit = this.#small ? POCKET.keep : KEEP
    while (this.#tiles.size > limit) {
      let oldest: Tile | null = null
      for (const tile of this.#tiles.values()) if (tile.used !== this.#turn && !(tile.asked && !tile.picture) && (!oldest || tile.used < oldest.used)) oldest = tile
      if (!oldest) return
      oldest.picture?.close()
      this.#tiles.delete(oldest.row * this.columns + oldest.column)
    }
  }
}
