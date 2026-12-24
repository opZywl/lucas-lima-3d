const pt: Record<string, string> = {
  tag: 'portfolio em mundo aberto',
  line: 'Quatro biomas, um carro, feito com tudo à vista.',
  lucas: 'a praça à noite, meu nome e meus projetos',
  natalName: 'NATAL',
  natal: 'uma vila debaixo de neve',
  praiaName: 'PRAIA',
  praia: 'sol, mar e física de verdade',
  serraName: 'SERRA',
  serra: 'mata, rio e uma trilha até o topo',
  follow: 'Acompanhar no GitHub'
}

if (navigator.language.toLowerCase().startsWith('pt')) {
  document.documentElement.lang = 'pt-BR'
  for (const node of document.querySelectorAll<HTMLElement>('[data-t]')) node.textContent = pt[node.dataset.t!] ?? node.textContent
}
