let marks: Record<string, string> | undefined

export const assetUrl = (path: string) => {
  marks ??= (import.meta.env.VITE_MARKS ?? {}) as Record<string, string>
  return `${import.meta.env.BASE_URL}assets/${path}${path in marks ? `?${marks[path]}` : ''}`
}
