import sharp from 'sharp'
import { createTown } from './gente.town.mjs'
const args = process.argv.slice(2)
const [cx, cz, half, out] = [Number(args[0]), Number(args[1]), Number(args[2] ?? 60), args[3] ?? 'notes/people/map.jpg']
const town = await createTown({ capacity: 1 })
const { ground, solids, homes } = town
const S = Number(args[4] ?? 960)
const scale = S / (2 * half)
const px = Buffer.alloc(S * S * 3)
const TONE = { grass: [120, 200, 110], dirt: [190, 150, 110], stone: [190, 190, 200], snow: [240, 245, 255], sand: [245, 220, 160], wetsand: [215, 185, 130], asphalt: [90, 80, 110], ice: [170, 220, 255], wood: [160, 110, 70] }
for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
  const x = cx - half + (i + 0.5) / scale
  const z = cz - half + (j + 0.5) / scale
  const y = ground.height(x, z)
  let c = TONE[ground.surface(x, z)] ?? [200, 0, 200]
  const deep = ground.water(x, z) - y
  if (deep > 0) c = [Math.max(20, 110 - deep * 40), Math.max(90, 190 - deep * 30), 235]
  const slope = Math.hypot(ground.height(x + 0.5, z) - ground.height(x - 0.5, z), ground.height(x, z + 0.5) - ground.height(x, z - 0.5))
  let k = 1 - Math.min(0.5, slope)
  if (Math.floor(y) !== Math.floor(ground.height(x + 0.3, z)) ) k *= 0.8
  if (solids.hit(x, y, z, 0)) c = [60, 40, 90]
  else if (solids.floor(x, z, y + 0.6) > y + 0.02) c = [230, 170, 120]
  px.set(c.map((v) => Math.max(0, Math.min(255, v * k))), (j * S + i) * 3)
}
const COLOR = { sit: '#ff3b30', talk: '#ffcc00', listen: '#ffcc00', idle: '#34c759', phone: '#5856d6', call: '#5856d6', photo: '#af52de', skate: '#007aff', lie: '#ff9500', sitGround: '#ff9500', roast: '#a2191f', dance: '#ff2d92', clap: '#ff2d92', cheer: '#ff2d92', wave: '#00c7be', swim: '#0033ff', ball: '#000', snow: '#000', fish: '#111', watch: '#8e5bff', queue: '#ff7a00', warm: '#a2191f', map: '#5856d6', sing: '#ff2d92', train: '#0a7d2c', ride: '#ffffff' }
const at = (x, z) => [(x - cx + half) * scale, (z - cz + half) * scale]
const svg = [`<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}">`]
for (let v = Math.ceil((cx - half) / 10) * 10; v <= cx + half; v += 10) svg.push(`<line x1="${at(v, 0)[0]}" y1="0" x2="${at(v, 0)[0]}" y2="${S}" stroke="#000" stroke-opacity="${v % 50 ? 0.12 : 0.4}"/><text x="${at(v, 0)[0] + 2}" y="10" font-size="10">${v}</text>`)
for (let v = Math.ceil((cz - half) / 10) * 10; v <= cz + half; v += 10) svg.push(`<line y1="${at(0, v)[1]}" x1="0" y2="${at(0, v)[1]}" x2="${S}" stroke="#000" stroke-opacity="${v % 50 ? 0.12 : 0.4}"/><text y="${at(0, v)[1] - 2}" x="2" font-size="10">${v}</text>`)
const routes = new Set()
for (const home of homes.list) {
  if (home.route) {
    if (routes.has(home.route)) continue
    routes.add(home.route)
    const d = []
    for (let s = 0; s <= home.route.total; s += 1) { home.route.sample(s); d.push(at(home.route.px, home.route.pz).map((v) => v.toFixed(1)).join(',')) }
    svg.push(`<polyline points="${d.join(' ')}" fill="none" stroke="#e0218a" stroke-width="1.6"/>`)
  } else {
    const [x, y] = at(home.x, home.z)
    svg.push(`<circle cx="${x}" cy="${y}" r="4" fill="${COLOR[home.pose] ?? '#fff'}" stroke="#000"/><line x1="${x}" y1="${y}" x2="${x - Math.sin(home.yaw) * 9}" y2="${y - Math.cos(home.yaw) * 9}" stroke="#000"/>`)
  }
}
svg.push('</svg>')
await sharp(px, { raw: { width: S, height: S, channels: 3 } }).composite([{ input: Buffer.from(svg.join('')) }]).jpeg({ quality: 86 }).toFile(out)
