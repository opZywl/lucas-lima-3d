import { again } from '../../core/net'
import { assetUrl } from '../../core/url'
import preview from './preview.json'

export const DEEP_SEA = preview.sea

const LATER = 1500

type Sheet = 'top' | 'view'

const pull = (path: string, priority: RequestPriority) =>
  again(async () => {
    const answer = await fetch(assetUrl(path), { priority })
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    return answer.blob()
  })

export class Pictures {
  top: ImageBitmap | null = null
  view: ImageBitmap | null = null
  readonly preview = new Image()
  onChange: () => void = () => {}
  #small: boolean
  #files = new Map<Sheet, Promise<Blob>>()
  #jobs = new Map<Sheet, Promise<void>>()

  constructor(small: boolean) {
    this.#small = small
    this.preview.src = preview.image
    void this.preview.decode().then(() => this.onChange(), () => {})
  }

  bring(name: Sheet, priority: RequestPriority = 'auto') {
    let file = this.#files.get(name)
    if (!file) {
      this.#files.set(name, (file = pull(`terrain/map_${name}${this.#small ? '_small' : ''}.webp`, priority)))
      file.catch(() => this.#files.delete(name))
    }
    return file
  }

  load(name: Sheet) {
    let job = this.#jobs.get(name)
    if (!job) {
      job = this.bring(name).then((file) => createImageBitmap(file)).then(
        (picture) => {
          this[name] = picture
          this.#files.delete(name)
          this.onChange()
          if (name === 'top') setTimeout(() => !this.view && void this.bring('view', 'low').catch(() => {}), LATER)
        },
        () => {
          this.#files.delete(name)
          this.#jobs.delete(name)
          console.warn('map picture unavailable', name)
        }
      )
      this.#jobs.set(name, job)
    }
    return job
  }
}
