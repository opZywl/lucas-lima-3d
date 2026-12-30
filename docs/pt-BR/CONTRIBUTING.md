# Como contribuir

Read it in [English](../CONTRIBUTING.md).

## Avisar de um bug ou sugerir uma ideia

Abra uma [issue](https://github.com/opZywl/lucas-lima-3d/issues) para bugs e uma
[discussão](https://github.com/opZywl/lucas-lima-3d/discussions) para ideias e
dúvidas.

Num bug, diga qual navegador e qual placa de vídeo você usa, em que lugar do
mundo aconteceu e o que você esperava ver. Uma foto da tela ajuda muito: aperte
`P` no mundo, ou escolha Modo foto no menu, e salve a foto.

Para falhas de segurança, siga a [política de segurança](SECURITY.md).

## Rodar

Você precisa do Node.js 22.12 ou mais novo.

No Windows, o `abrir.cmd` instala o que falta, liga o servidor e abre o mundo no
Chrome. Em qualquer sistema:

```sh
npm ci
npm run dev
```

O mundo abre em `http://localhost:5199`.

## Onde fica cada coisa

| Pasta | O que tem nela |
| --- | --- |
| `src/` | O que roda no navegador, em TypeScript: motor, céu, água, física, jogo, interface |
| `blender/` | Os scripts em Python que modelam o mundo no Blender |
| `tools/` | Os scripts que erguem a ilha, plantam a mata, fazem as texturas e empacotam tudo |
| `shared/` | Dados que os dois lados leem: estradas, regiões, sóis, materiais e plantas |
| `public/assets/` | O que o navegador baixa. Os scripts escrevem, ninguém edita à mão |
| `tests/` | Testes automáticos da física, do jogo, dos controles e dos dados |
| `dev/` | Ferramentas que filmam o jogo, medem e refazem o que depende de uma região |

Blender e Python só são necessários para mudar um modelo, uma textura ou o
terreno. Para mexer no código, basta o Node.js: os arquivos gerados já estão no
repositório.

Depois de refazer uma região, refaça também as formas de colisão dela, para o
carro bater no que se vê e em mais nada. O segundo comando larga carros pelo
mapa todo e lista o que segura algum deles sem estar desenhado:

```sh
node --experimental-strip-types dev/fisica.solids.mjs praia --write
node --experimental-strip-types dev/fisica.blind.mjs
```

O terreno é desenhado um pouco mais baixo debaixo das estradas e dos pisos, para
a grama nunca aparecer por cima deles. Se você mudou uma estrada ou um piso,
atualize essa lista. O segundo comando mostra onde o terreno ainda fura o
asfalto:

```sh
node --experimental-strip-types tools/floors.mjs
node --experimental-strip-types dev/fisica.pierced.mjs
```

O mapa e o minimapa são fotos tiradas dentro do mundo. Se algo grande mudou de
lugar, apareceu ou sumiu, tire as fotos de novo com o `npm run dev` ligado. O
mesmo comando refaz as rotas e os pontos onde a viagem rápida deixa o carro. Ele
precisa do Google Chrome e foi feito no Windows:

```sh
node --experimental-strip-types dev/mapa.mjs
```

## Enviar uma mudança

1. Faça um fork e comece da `main`.
2. Faça a menor mudança possível, com um assunto só.
3. Rode as verificações.
4. Abra um pull request que diga o que muda para quem dirige. Se aparece na
   tela, anexe uma foto de antes e uma de depois.

As mensagens de commit seguem `tipo: (escopo) assunto`. Os tipos em uso são
`feat`, `fix`, `perf`, `refactor`, `test`, `docs`, `chore` e `ci`.

## Verificações

O GitHub Actions roda os mesmos comandos em todo pull request:

```sh
npm test
npm run build
```

O `npm run build` também confere os tipos.

## Regras simples

- Para mudar um modelo, uma textura ou um som, mude o script que o faz e rode de
  novo.
- Envie só trabalho seu ou em domínio público.
- Não envie arquivos `.blend`, renders nem downloads brutos.
- Texto que aparece no mundo precisa de inglês e português.
- Não faça commit de segredos nem do resultado do build.
