import sharp from 'sharp'
const [out, cols, width, ...files] = process.argv.slice(2)
const w = Number(width)
const cells = await Promise.all(files.map(async (f) => sharp(f).resize(w).toBuffer({ resolveWithObject: true })))
const h = cells[0].info.height
const n = Number(cols)
await sharp({ create: { width: n * (w + 4) - 4, height: Math.ceil(files.length / n) * (h + 4) - 4, channels: 3, background: '#110f10' } }).composite(cells.map(({ data }, i) => ({ input: data, left: (i % n) * (w + 4), top: Math.floor(i / n) * (h + 4) }))).jpeg({ quality: 86 }).toFile(out)
