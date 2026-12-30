import { hex } from './dragoes.raster.mjs'

export const box = (out, at, size, turn, tone, top = 1, glow = 0) => {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const spot = (x, y, z) => {
    const k = y > 0 ? top : 1
    const px = (x * size[0] * k) / 2
    const pz = (z * size[2] * (y > 0 && top < 1 ? top * 0.98 : 1)) / 2
    return [at[0] + c * px + s * pz, at[1] + (y > 0 ? size[1] : 0), at[2] - s * px + c * pz]
  }
  for (const [n, corners] of [
    [[0, 0, -1], [[-1, 0, -1], [-1, 1, -1], [1, 1, -1], [1, 0, -1]]],
    [[0, 0, 1], [[1, 0, 1], [1, 1, 1], [-1, 1, 1], [-1, 0, 1]]],
    [[-1, 0, 0], [[-1, 0, 1], [-1, 1, 1], [-1, 1, -1], [-1, 0, -1]]],
    [[1, 0, 0], [[1, 0, -1], [1, 1, -1], [1, 1, 1], [1, 0, 1]]],
    [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]]
  ]) {
    const way = [c * n[0] + s * n[2], n[1], -s * n[0] + c * n[2]]
    const [a, b, d, e] = corners.map((v) => spot(...v))
    out.push([a, b, d, way, tone, glow], [a, d, e, way, tone, glow])
  }
}
const wheel = (out, at, r, wide, turn) => {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const put = (x, y, z) => [at[0] + c * x + s * z, at[1] + y, at[2] - s * x + c * z]
  for (let i = 0; i < 14; i++) {
    const [a, b] = [i, i + 1].map((k) => (k / 14) * Math.PI * 2)
    for (const x of [-wide / 2, wide / 2]) out.push([put(x, 0, 0), put(x, Math.sin(a) * r, Math.cos(a) * r), put(x, Math.sin(b) * r, Math.cos(b) * r), [c * Math.sign(x), 0, -s * Math.sign(x)], hex('#3a3a46'), 0])
    const n = [s * Math.cos((a + b) / 2), Math.sin((a + b) / 2), c * Math.cos((a + b) / 2)]
    const [p, q, t, u] = [put(-wide / 2, Math.sin(a) * r, Math.cos(a) * r), put(wide / 2, Math.sin(a) * r, Math.cos(a) * r), put(wide / 2, Math.sin(b) * r, Math.cos(b) * r), put(-wide / 2, Math.sin(b) * r, Math.cos(b) * r)]
    out.push([p, q, t, n, hex('#22222c'), 0], [p, t, u, n, hex('#22222c'), 0])
  }
}
export const drive = (out, [x, y, z], turn) => {
  const c = Math.cos(turn)
  const s = Math.sin(turn)
  const put = (dx, dy, dz) => [x + c * dx + s * dz, y + dy, z - s * dx + c * dz]
  box(out, put(0, 0.42, 0), [2.0, 0.72, 4.2], turn, hex('#ff5a2c'), 0.97)
  box(out, put(0, 1.14, 0.25), [1.8, 1.06, 2.3], turn, hex('#2a3350'), 0.84)
  box(out, put(0, 2.12, 0.25), [1.5, 0.08, 1.9], turn, hex('#fff4e2'), 1)
  for (const [dx, dz] of [[-0.86, -1.32], [0.86, -1.32], [-0.86, 1.32], [0.86, 1.32]]) wheel(out, put(dx, 0.46, dz), 0.46, 0.36, turn)
  for (const dx of [-0.68, 0.68]) box(out, put(dx, 0.76, -2.1), [0.36, 0.2, 0.06], turn, hex('#fff2c0'), 1, 0.8)
}
export const raster = (canvas, list) => {
  for (const [a, b, d, n, tone, glow] of list) canvas.triangle([...a, ...b, ...d], [...n, ...n, ...n], tone, [1, 1, 1], glow, 1)
}
