import { again } from '../../core/net'
import { assetUrl } from '../../core/url'
import { Closer } from './closer'
import preview from './preview.json'

export const DEEP_SEA = preview.sea

const LATER = 3500

const fetched = (path: string, priority: RequestPriority) =>
  again(async () => {
    const answer = await fetch(assetUrl(path), { priority })
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    return answer.blob()
  })

export type Sheets = 'top' | 'view'

export class Pictures {
  top: ImageBitmap | null = null
  view: ImageBitmap | null = null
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

  bring(name: Sheets, priority: RequestPriority = 'auto') {
    let file = this.#files.get(name)
    if (!file) this.#files.set(name, (file = fetched(`terrain/map_${name}${this.#small ? '_small' : ''}.webp`, priority)))
    file.catch(() => this.#files.delete(name))
    return file
  }

  load(name: Sheets) {
    let job = this.#jobs.get(name)
    if (!job) {
      job = this.bring(name).then(createImageBitmap).then(
        (picture) => {
          this[name] = picture
          this.#files.delete(name)
          this.onChange()
          if (name === 'top') setTimeout(() => !this.view && void this.bring('view', 'low').catch(() => {}), LATER)
        },
        () => {
          this.#jobs.delete(name)
          console.warn('map picture unavailable', name)
        }
      )
      this.#jobs.set(name, job)
    }
    return job
  }
}
