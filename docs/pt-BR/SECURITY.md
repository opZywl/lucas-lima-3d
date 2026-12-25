# Política de segurança

Read it in [English](../../SECURITY.md).

O mundo é uma página estática. Não tem contas, servidor próprio nem formulários.
Seu progresso e suas configurações ficam no seu navegador.

## Versões cobertas

As correções vão para a `main` e para a
[página publicada](https://opzywl.github.io/lucas-lima-3d/). Forks e commits
antigos não são cobertos.

## Avisar de uma falha

Escreva para `contato@lucas-lima.dev` com o assunto `Security report -
lucas-lima-3d`. Por favor, não abra uma issue pública com os detalhes.

Inclua, quando der:

- o arquivo, a página ou o workflow afetado;
- o que alguém mal-intencionado conseguiria fazer;
- os passos para reproduzir.

A resposta sai em até 72 horas, quando possível. Espere a correção antes de
publicar os detalhes.

## O que entra

- o código em `src/` e a página publicada;
- os workflows do GitHub Actions;
- os scripts em `tools/` e `blender/`;
- as dependências em `package-lock.json`.

Testes de negação de serviço, spam e ataques ao GitHub ou aos sites que o mundo
abre ficam de fora.
