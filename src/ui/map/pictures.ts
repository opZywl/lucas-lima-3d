import { again } from '../../core/net'
import { assetUrl } from '../../core/url'
import preview from './preview.json'

export const DEEP_SEA = preview.sea

const pull = (path: string) =>
  again(async () => {
    const answer = await fetch(assetUrl(path))
    if (!answer.ok) throw new Error(`${answer.status} ${path}`)
    return createImageBitmap(await answer.blob())
  })

export class Pictures {
  top: ImageBitmap | null = null
  view: ImageBitmap | null = null
  readonly preview = new Image()
  onChange: () => void = () => {}
  #small: boolean
  #jobs = new Map<'top' | 'view', Promise<void>>()

  constructor(small: boolean) {
    this.#small = small
    this.preview.src = preview.image
    void this.preview.decode().then(() => this.onChange(), () => {})
  }

  load(name: 'top' | 'view') {
    let job = this.#jobs.get(name)
    if (!job) {
      job = pull(`terrain/map_${name}${this.#small ? '_small' : ''}.webp`).then(
        (picture) => {
          this[name] = picture
          this.onChange()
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
