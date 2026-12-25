import { assetUrl } from './assets'

export interface Pixels {
  width: number
  height: number
  data: Uint8ClampedArray
}

export async function readPixels(path: string, side?: number): Promise<Pixels> {
  const response = await fetch(assetUrl(path))
  if (!response.ok) throw new Error(`${response.status} ${path}`)
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  const canvas = document.createElement('canvas')
  canvas.width = side ?? bitmap.width
  canvas.height = side ?? bitmap.height
  const context = canvas.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' })!
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  const out = { width: canvas.width, height: canvas.height, data }
  bitmap.close()
  return out
}

export function sampleChannel(image: Pixels, u: number, v: number, channel: number) {
  const x = Math.min(Math.max(u * image.width - 0.5, 0), image.width - 1.001)
  const y = Math.min(Math.max(v * image.height - 0.5, 0), image.height - 1.001)
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const at = (iy * image.width + ix) * 4 + channel
  const row = image.width * 4
  const a = image.data[at]
  const b = image.data[at + 4]
  const c = image.data[at + row]
  const d = image.data[at + row + 4]
  return ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy) / 255
}
