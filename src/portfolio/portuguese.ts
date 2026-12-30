import type { Text } from '../types.ts'

export const phrases: Record<string, string> = {
  'Hello! I\'m Lucas, a software developer based in São Paulo, Brazil.': 'Olá! Eu sou o Lucas, desenvolvedor de software em São Paulo, Brasil.',
  'São Paulo, Brazil': 'São Paulo, Brasil',
  'Head down on the portfolio, breaking things on purpose.': 'Mergulhado no portfólio, quebrando coisas de propósito.',
  'This portfolio, rebuilt page by page.': 'Este portfólio, refeito página por página.',
  'Having fun with Minecraft in my free time, building systems inside the game.': 'Me divertindo com Minecraft no tempo livre, criando sistemas dentro do jogo.',
  'A pile of side projects that never really end.': 'Uma pilha de projetos paralelos que nunca acabam de verdade.',
  'Information Systems · graduated in December 2026': 'Sistemas de Informação · formado em dezembro de 2026',
  'Rust, WebGL and 3D graphics': 'Rust, WebGL e gráficos 3D',
  'Cybersecurity: just getting into it and loving it': 'Cibersegurança: começando agora e adorando',
  'A Brief History of Time (Stephen Hawking)': 'Uma Breve História do Tempo (Stephen Hawking)',

  'Software Developer': 'Desenvolvedor de Software',
  'IT Intern': 'Estagiário de TI',
  'Support Analyst Intern': 'Analista de Suporte (estágio)',
  'Full Stack Developer': 'Desenvolvedor Full Stack',
  'Mid-Level Full Stack Developer': 'Desenvolvedor Full Stack Pleno',
  'Municipal Government of Campinas (SP), Brazil': 'Prefeitura Municipal de Campinas (SP)',

  Frontend: 'Frontend',
  Backend: 'Backend',
  'Db & Services': 'Dados e serviços',
  Graphics: 'Gráficos',
  'Currently Learning': 'Aprendendo agora',
  'AWS Services': 'AWS',
  'UI Design': 'Design de interface',

  'Hackathon - 3rd Place': 'Hackathon: 3º lugar'
}

export const corrections: Record<string, string> = {
  'Introducao a Ciencia da Computacao com Python': 'Introdução à Ciência da Computação com Python'
}

export const english: Record<string, string> = {
  Currículo: 'Resume',
  "The site you're on: a bento home with live Spotify and NASA cards, a Windows 11 desktop, a terminal, an archive of downloads and a 3D world to explore.":
    'My site: a bento home with live Spotify and NASA cards, a Windows 11 desktop, a terminal, an archive of downloads and a 3D world to explore.'
}

export const projects: Record<string, [of: string, text: string]> = {
  '1': [
    'xtefzj',
    'Cliente de Minecraft 1.8.9 de código aberto com interface própria: menu principal feito do zero, seis estilos de menu de módulos, mais de 60 temas de cor e um HUD que você arrasta para onde quiser. Por trás, mais de 350 módulos mudam a cara e o jeito do jogo enquanto ele roda. Escrito em Kotlin e Java, altera o jogo com Mixin, desenha a interface em OpenGL e publica cada versão pelo GitHub Actions.'
  ],
  '2': [
    '1qvfs8d',
    'Site oficial do FDP Client que funciona como o próprio cliente: a ClickGUI da página liga 37 dos módulos, uma roda repinta tudo em 67 temas e o HUD Designer deixa arrastar cada elemento para o lugar. Experimente 15 capas na sua própria skin, troque os céus ao vivo da Julia e explore uma demonstração do ZAVZ. Em cinco idiomas, com downloads, conferência de arquivos e histórico de versões. Feito com Next.js 15, React 19, TypeScript e WebGL, em exportação estática.'
  ],
  '3': [
    '1k09snx',
    'App de desktop para psicólogos, feito por uma equipe de seis na faculdade: prontuários, agenda que só oferece horários livres, anotações de sessão, pagamentos e um gráfico do faturamento do ano. Feito com Python, Flet e MySQL.'
  ],
  '4': [
    'sxfpcx',
    'Site que fiz em 2024 para a ERA, uma plataforma brasileira de atendimento por telefone e mensagens. O código é da empresa, e o site que está no ar hoje é uma versão mais nova.'
  ],
  '5': ['10msc0z', 'Launcher multiplataforma feito com Rust e Tauri.'],
  '8': [
    '1dfse1x',
    'Meu primeiro portfólio, no espaço: um astronauta comendo pizza num planeta com anéis, nove projetos com as estrelas do GitHub ao vivo, uma linha do tempo da carreira, 28 certificados e um robô ¥$ que responde por número. Feito com React, TypeScript, Styled Components e Vite.'
  ],
  '9': [
    'wbglpp',
    'Gerador e leitor de QR Code grátis, com 16 tipos de conteúdo, de links e Wi-Fi a contatos e Pix. Mude as cores, coloque um logo, uma foto ou uma moldura, e ele lê o código de volta antes de você baixar. Instala como aplicativo e continua funcionando sem internet. Feito com Next.js 16, React 19, TypeScript, Tailwind CSS, Radix UI e um leitor em WebAssembly, sem cadastro e sem banco de dados.'
  ],
  '10': [
    '1r6j3st',
    'Construtor visual de fluxos de atendimento: arraste e ligue 62 componentes, teste a conversa numa prévia embutida e exporte o JSON. Um copiloto de IA rascunha e edita o fluxo com você. Feito com Next.js 15, React 19, TypeScript, React Flow e Radix UI.'
  ],
  '11': [
    'othpyb',
    'Widget de desktop que mostra quanto ainda resta em cada uma das suas contas do Claude Code e troca para a que tem mais folga antes de você bater no limite. Feito com Electron, Node.js e Python, com uma capivara em pixel art que reage ao seu uso.'
  ],
  '12': [
    'o5w5y5',
    'Resolve sistemas lineares 2×2 e 3×3 com frações exatas enquanto você digita, desenha cada equação como uma reta ou um plano num gráfico que dá para girar e explica cada passo por Gauss–Jordan, regra de Cramer ou eliminação de Gauss. App nativo em Rust para Windows e Linux que também abre no navegador, sem instalar nada.'
  ],
  '13': [
    '137hpbu',
    'Caixa de ferramentas local para mídia: remove fundo, converte imagem em SVG, gera texturas KTX/KTX2, transcreve áudio e vídeo e edita PDF. Um painel em Next.js conversa com um serviço local em Python e FastAPI.'
  ],
  '14': ['1n5o7op', 'App de desktop que injeta um projeto Java à sua escolha num Minecraft 1.8.9 aberto, seja qual for o cliente que você usa.'],
  '15': [
    '12mclg7',
    'O meu site: uma home em blocos com cartões ao vivo do Spotify e da NASA, um desktop do Windows 11, um terminal, um acervo de downloads e um mundo 3D para explorar.'
  ],
  '16': [
    '1fi31vw',
    'Site bilíngue da Arcan, uma consultoria de software, com temas marfim, dourado e azul e painel de conteúdo próprio. Feito com Next.js 15, React 19, TypeScript, Tailwind CSS, Motion e Supabase, com um leque de pôsteres ilustrados que dá para arrastar.'
  ],
  '17': [
    '1hoedv7',
    'Mod de Minecraft Java 1.8.9 que transforma o celular em lanterna: para onde você aponta, o jogo acende, e todo o resto continua escuro. Feito com Java, GLSL e Node.js, com pareamento por QR Code e controle por movimento, câmera ou toque.'
  ],
  '18': [
    'pe1ds3',
    'Mod só do lado do cliente que muda a cara do Minecraft Java 1.8.9, não a jogabilidade: 35 céus animados, 36 armas em 3D, asas e capas, rastros, efeitos de golpe e de abate e um HUD só seu, que também mostra a música tocando no Spotify. Feito com Kotlin e shaders GLSL, roda no Forge e no Lunar Client.'
  ],
  '19': [
    'jiclp6',
    'Site de cinema em que você senta em qualquer poltrona livre e vê a tela dali antes de escolher, dentro de uma sala 3D montada a partir do mapa real de assentos. Feito com React, Three.js e Vercel Edge Functions, com sessões ao vivo e ingressos que abrem sem internet.'
  ],
  '20': [
    '28rirv',
    'Página para pedir alguém em namoro: o botão do NÃO foge do cursor e o do SIM abre um presente com um bilhete de amor. Escrita em HTML, CSS e JavaScript puros, com texto em cinco idiomas e nada para instalar: faça um fork, troque o nome, ligue o GitHub Pages e mande o link.'
  ],
  '21': [
    '15mj10z',
    'Jogo de navegador sobre um fantasma de gorro de Papai Noel que enrola pisca-piscas em volta de um planeta do tamanho de um globo de neve. Feito com Three.js e GLSL: laços fechados sobre uma esfera, cinco mundos desenhados a partir de uma semente, música escrita em código e um desafio diário com ranking online.'
  ],
  '22': [
    'ml394q',
    'Solte qualquer vídeo em cima de um arquivo e ele volta como areia, colunas derretendo, fios cinza e letrinhas, cortado no ritmo de bipes curtos. Escrito em Python com NumPy, OpenCV e FFmpeg, acha pele ou contornos sozinho e deixa uma música comandar a força do efeito.'
  ],
  '23': [
    'ugi60s',
    'Suas mãos viram a mesa de som: faça uma pinça na frente da webcam para mudar a velocidade e a frequência da música e afaste as mãos para aumentar o volume. Feito no TouchDesigner com MediaPipe, toca seus arquivos ou o Spotify e desenha o som entre os seus dedos.'
  ]
}

export const downloads: Record<string, [of: string, text: string]> = {
  fdpclient: ['1k32b7w', 'Framework popular de mods para Minecraft, grátis e de código aberto, feito em cima do Forge.'],
  'julia-visuals': ['17bqcb8', 'Efeitos visuais e personalização só do lado do cliente para Minecraft 1.8.9, no Lunar Client e no Forge.'],
  'zavz-inject': ['roaje7', 'Injetor de mods para Minecraft que carrega módulos externos num cliente já aberto.'],
  liquidlauncher: ['5hjx7l', 'Launcher de Minecraft multiplataforma com suporte a mods embutido.'],
  liquidbounce: ['10z2moc', 'Framework popular de mods para Minecraft, grátis e de código aberto, feito em cima do Fabric.'],
  'sistemas-lineares': ['16foike', 'Resolva sistemas lineares 2×2 e 3×3 com frações exatas no Windows, no Linux ou direto no navegador.']
}

export const lines: Record<string, Text> = {
  '1': { en: 'Open-source Minecraft 1.8.9 client with an interface of its own.', pt: 'Cliente de Minecraft 1.8.9 de código aberto com interface própria.' },
  '2': { en: 'The official FDP Client site, which works like the client itself.', pt: 'O site oficial do FDP Client, que funciona como o próprio cliente.' },
  '3': { en: 'Desktop app for psychologists, built by a team of six in college.', pt: 'App para psicólogos, feito por uma equipe de seis na faculdade.' },
  '4': { en: 'Website I built in 2024 for a customer service platform.', pt: 'Site que fiz em 2024 para uma plataforma de atendimento.' },
  '8': { en: 'My first portfolio, set in space.', pt: 'Meu primeiro portfólio, no espaço.' },
  '9': { en: 'Free QR code generator and scanner with 16 kinds of content.', pt: 'Gerador e leitor de QR Code grátis, com 16 tipos de conteúdo.' },
  '10': { en: 'Visual builder for customer service flows.', pt: 'Construtor visual de fluxos de atendimento.' },
  '11': { en: 'Shows how much is left in each Claude Code account and switches in time.', pt: 'Mostra quanto resta em cada conta do Claude Code e troca na hora certa.' },
  '12': { en: 'Solves 2×2 and 3×3 linear systems with exact fractions, step by step.', pt: 'Resolve sistemas lineares 2×2 e 3×3 com frações exatas, passo a passo.' },
  '13': { en: 'Local toolkit for images, textures, audio, video and PDF.', pt: 'Caixa de ferramentas local para imagem, textura, áudio, vídeo e PDF.' },
  '14': { en: 'Injects your Java project into a running Minecraft 1.8.9 client.', pt: 'Injeta o seu projeto Java num Minecraft 1.8.9 aberto.' },
  '15': { en: 'My site: a bento home, a Windows 11 desktop, a terminal and a 3D world.', pt: 'O meu site: home em blocos, desktop do Windows 11, terminal e um mundo 3D.' },
  '16': { en: 'Bilingual site for a software consultancy, in ivory, gold and blue.', pt: 'Site bilíngue de uma consultoria de software, em marfim, dourado e azul.' },
  '17': { en: 'Minecraft 1.8.9 mod that turns your phone into a flashlight.', pt: 'Mod de Minecraft 1.8.9 que transforma o celular em lanterna.' },
  '18': { en: 'Mod that changes how Minecraft 1.8.9 looks, not how it plays.', pt: 'Mod que muda a cara do Minecraft 1.8.9, não a jogabilidade.' },
  '19': { en: 'Sit in any free seat and see the screen from it before you choose.', pt: 'Sente em qualquer poltrona livre e veja a tela dali antes de escolher.' },
  '20': { en: 'A page for asking someone out: the NO button runs away.', pt: 'Página para pedir alguém em namoro: o botão do NÃO foge.' },
  '21': { en: 'A ghost in a Santa hat strings fairy lights around tiny planets.', pt: 'Um fantasma de gorro de Papai Noel enrola pisca-piscas em planetinhas.' },
  '22': { en: 'Drop a video and it comes back as sand, melting columns and tiny letters.', pt: 'Solte um vídeo e ele volta como areia, colunas derretendo e letrinhas.' },
  '23': { en: 'Your hands become the mixer.', pt: 'Suas mãos viram a mesa de som.' },
  fdpclient: { en: 'Free, open-source mod framework for Minecraft, on Forge.', pt: 'Framework de mods para Minecraft, grátis e aberto, no Forge.' },
  liquidbounce: { en: 'Free, open-source mod framework for Minecraft, on Fabric.', pt: 'Framework de mods para Minecraft, grátis e aberto, no Fabric.' },
  'julia-visuals': { en: 'Visual effects for Minecraft 1.8.9, on Lunar Client and Forge.', pt: 'Efeitos visuais para Minecraft 1.8.9, no Lunar Client e no Forge.' },
  'sistemas-lineares': { en: '2×2 and 3×3 linear systems with exact fractions.', pt: 'Sistemas lineares 2×2 e 3×3 com frações exatas.' }
}
