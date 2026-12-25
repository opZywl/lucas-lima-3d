const query = new URLSearchParams(location.search)
const view = query.get('view') ?? 'lineup'
const views = { lineup: 'especies', plants: 'plantas', forest: 'floresta', beach: 'praia', night: 'noite', snow: 'neve', distance: 'distancia', grass: 'grama', world: 'mundo' }
const nav = document.querySelector('nav')!
for (const [key, label] of Object.entries(views)) {
  const link = document.createElement('a')
  link.href = `?view=${key}`
  link.textContent = label
  if (key === view) link.setAttribute('aria-current', 'page')
  nav.append(link)
}
if (navigator.webdriver) document.documentElement.classList.add('shot')

if (view === 'world') (await import('./vegetacao.world.ts')).world(query)
else if (view === 'bake') (await import('./vegetacao.bake.ts')).bake(query)
else (await import('./vegetacao.studio.ts')).studio(view, query)
export {}
