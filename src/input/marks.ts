const shapes = {
  hop: '<path d="M4 20h16M12 15.5V4M7 8.8 12 3.8l5 5"/>',
  drift: '<path d="M4 20.5c0-7 3.4-12.4 10-14.6M10.5 20.5c0-5 2-8.2 6.2-9.8M12.6 3.2l3.6 2-1.9 3.7"/>'
}

export type MarkName = keyof typeof shapes

export const mark = (name: MarkName, size = 24, stroke = 2.2) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`
