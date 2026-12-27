export type Canvas = OffscreenCanvas | HTMLCanvasElement
export type Pen = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

export const canvasOf = (w: number, h: number): Canvas => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return canvas
}

export const penOf = (canvas: Canvas) => canvas.getContext('2d', { willReadFrequently: true }) as Pen
