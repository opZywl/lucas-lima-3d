import { again } from '../../core/net'
import { rest } from '../../core/rest'
import { assetUrl } from '../../core/url'
import { Closer } from './closer'
import preview from './preview.json'

export const DEEP_SEA = preview.sea

const LATER = 1500
const SLICE = 750_000
const EVEN = 8

const fetched = (path: string, priority: RequestPriority) =>
  again(async () => {
    const answer = await fetch(assetUrl(path), { priority })
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    return answer.blob()
  })

export type Sheets = 'top' | 'mid' | 'view'

export interface Strip {
  picture: ImageBitmap
  top: number
  high: number
  born: number
}

export interface Fine {
  width: number
  strips: readonly Strip[]
}

const NAMES: Record<Sheets, string> = { top: 'top', mid: 'view_mid', view: 'view' }
const SMALL: readonly Sheets[] = ['top', 'view']

async function sliced(picture: ImageBitmap): Promise<Fine> {
  const { width, height } = picture
  const step = Math.ceil(SLICE / width / EVEN) * EVEN
  const strips: Strip[] = []
  for (let top = 0; top < height; top += step) {
    const pause = rest()
    if (pause) await pause
    const high = Math.min(step, height - top)
    strips.push({ picture: await createImageBitmap(picture, 0, top, width, high), top: top / height, high: high / height, born: 0 })
  }
  picture.close()
  return { width, strips }
}

export class Pictures {
  top: ImageBitmap | null = null
  mid: ImageBitmap | null = null
  view: Fine | null = null
  preview: ImageBitmap | null = null
  readonly closer: Closer
  onChange: () => void = () => {}
  #small: boolean
  #files = new Map<Sheets, Promise<Blob>>()
  #jobs = new Map<Sheets, Promise<void>>()

  constructor(small: boolean) {
    this.#small = small
    this.closer = new Closer(preview.tiles, small)
    const image = new Image()
    image.src = preview.image
    void image.decode().then(() => createImageBitmap(image)).then((picture) => {
      this.preview = picture
      this.onChange()
    }, () => {})
  }

  get best() {
    return this.mid ?? this.preview
  }

  show() {
    if (this.view) return
    const near = this.#files.has('view') || !!this.mid
    const middle = this.load('mid', 'high')
    if (near) void this.load('view', 'high')
    else void middle.then(() => this.load('view', 'high'))
  }

  bring(name: Sheets, priority: RequestPriority = 'auto') {
    let file = this.#files.get(name)
    if (!file) this.#files.set(name, (file = fetched(`terrain/map_${NAMES[name]}${this.#small && SMALL.includes(name) ? '_small' : ''}.webp`, priority)))
    file.catch(() => this.#files.delete(name))
    return file
  }

  load(name: Sheets, priority: RequestPriority = 'auto') {
    let job = this.#jobs.get(name)
    if (!job) {
      job = this.bring(name, priority)
        .then(createImageBitmap)
        .then(async (picture) => {
          if (name === 'view') this.view = await sliced(picture)
          else this[name] = picture
          this.#files.delete(name)
          this.onChange()
          if (name === 'top') void this.#ahead()
        })
        .catch(() => {
          this.#jobs.delete(name)
          console.warn('map picture unavailable', name)
        })
      this.#jobs.set(name, job)
    }
    return job
  }

  async #ahead() {
    await this.load('mid', 'low')
    await new Promise((done) => setTimeout(done, LATER))
    if (!this.view) await this.bring('view', 'low').catch(() => {})
  }
}
