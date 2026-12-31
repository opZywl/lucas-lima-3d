export type Near = string[][]

const CELL = 128
const CORNERS = [[-1, -1], [-1, 1], [1, -1], [1, 1]]

const cellOf = (x: number, z: number) => `${Math.round(x / CELL)}_${Math.round(z / CELL)}`

export const ringOfCell = (near: Near, cell: string) => {
  const ring = near.findIndex((cells) => cells.includes(cell))
  return ring < 0 ? near.length : ring
}

export const ringOf = (near: Near, x: number, z: number, room = 0) => Math.min(...CORNERS.map(([a, b]) => ringOfCell(near, cellOf(x + a * room, z + b * room))))

export const filesOf = (id: string, near: Near = []) => [...near.map((_, ring) => `${id}_${ring + 1}`), id]
