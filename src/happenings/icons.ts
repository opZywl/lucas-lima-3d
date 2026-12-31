import type { HappeningId } from './roster'

const PATHS: Record<HappeningId, string> = {
  balloons: '<path d="M12 2.8c3.7 0 6.2 2.7 6.2 6.2 0 3.8-3.1 7.3-6.2 7.3S5.8 12.8 5.8 9c0-3.5 2.5-6.2 6.2-6.2Z"/><path d="M10.8 16.3h2.4M12 16.5c0 2-1.6 2.4-1.6 4.7"/>',
  meteors: '<path d="m9 9.8 1.7 3.5 3.900.6-2.8 2.700.7 3.9L9 18.7l-3.5 1.800.7-3.9-2.8-2.7 3.9-.6Z"/><path d="m13.5 8.5 7-5.5M17 12.5l4-3"/>',
  bombs: '<circle cx="10" cy="14" r="7"/><path d="m15 9 2.5-2.5M17 3.5c2.2 0 3.5 1.3 3.5 3.5"/>',
  tornado: '<path d="M3.5 4h17M6 8h12.5M8 12h9M10 16h5M11.5 20h2"/>',
  storm: '<path d="M6.5 14.5a4.7 4.7 0 0 1 .3-9.4 6.2 6.2 0 0 1 11.5 2.1 3.8 3.8 0 0 1-.5 7.3"/><path d="m13 9.5-3.8 6h4.3L11.5 21"/>',
  fireworks: '<path d="M12 8V3M12 21v-5M8 12H3M21 12h-5M9.2 9.2 5.6 5.6M18.4 18.4l-3.6-3.6M14.8 9.2l3.6-3.6M5.6 18.4l3.6-3.6"/>',
  sleigh: '<path d="M4.5 11.5h15v9h-15zM3 7.2h18v4.3H3zM12 7.2v13.3"/><path d="M12 7.2c-3 0-4.5-1.2-4.5-2.7S9.7 2.6 12 7.2c2.3-4.6 4.5-4.2 4.5-2.7S15 7.2 12 7.2"/>',
  blizzard: '<path d="M12 2.8v18.4M4 7.4l16 9.2M20 7.4 4 16.6M12 6.5 9.4 4.3M12 6.5l2.6-2.2M12 17.5l-2.6 2.2M12 17.5l2.6 2.2"/>',
  treasure: '<path d="M3.5 18c3.5-.8 2.5-6 7-6.5M14 11l6.5 6.5M20.5 11 14 17.5"/><path d="M4 6.5h16"/>',
  boulder: '<circle cx="9" cy="13" r="6.5"/><path d="M6.3 11.3c.5-1.4 1.4-2 2.7-2.1M17.5 9H21M18 13h3M17.5 17H21"/>',
  party: '<circle cx="7" cy="18" r="2.8"/><circle cx="17" cy="16" r="2.8"/><path d="M9.8 18V6l10-2v12"/>',
  sheep: '<path d="M7 16.5a3.6 3.6 0 0 1-1.2-7A4.2 4.2 0 0 1 12.5 6a4.2 4.2 0 0 1 4.6 4.2 3.2 3.2 0 0 1-1 6.3Z"/><path d="M9 16.5v4M14 16.5v4M17.2 9.2l3-.4.6 2.6-2.6 1.7"/>',
  hunt: '<circle cx="15" cy="4.4" r="1.7"/><path d="M15 6.1v8.4a4.9 4.9 0 0 1-9.8 0v-3.2"/><path d="m5.2 11.3 3 2.9"/>',
  books: '<path d="M12 6.5c-2-1.6-4.6-2-7.5-2V15c2.9 0 5.5.4 7.5 2 2-1.6 4.6-2 7.5-2V4.5c-2.9 0-5.5.4-7.5 2ZM12 6.5V17M8.5 16.6l-1.7 4M15.5 16.6l1.7 4"/>',
  lesson: '<circle cx="12" cy="12" r="8.6" stroke-dasharray="3.4 2.6"/><path d="m8.8 15.2 6.4-6.4M15.2 8.8v4M15.2 8.8h-4"/>',
  ether: '<path d="M12 8.6c.6 3.8 2.6 5.8 6.4 6.4-3.8.6-5.8 2.6-6.4 6.4-.6-3.8-2.6-5.8-6.4-6.4 3.8-.6 5.8-2.6 6.4-6.4Z"/><path d="M12 5.2V2.6M5.6 8.2V4.4M18.4 8.2V4.4"/>',
  brooms: '<path d="M21 3l-8.500 8.500"/><path d="m9.600 9.900 4.500 4.500c-.4 3.500-4 6-10.900 6.100.1-6.900 2.900-10.200 6.400-10.600Z"/><path d="m6.500 17.500 3.300-3.300"/>'
}

export const happeningIcon = (id: HappeningId, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PATHS[id]}</svg>`
