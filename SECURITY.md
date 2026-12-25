# Security Policy

Leia em [português](docs/pt-BR/SECURITY.md).

The world is a static page. It has no accounts, no server of its own and no
forms. Your progress and settings stay in your browser.

## Supported versions

Fixes target the `main` branch and the
[published page](https://opzywl.github.io/lucas-lima-3d/). Forks and older
commits are not covered.

## Report a vulnerability

Write to `contato@lucas-lima.dev` with the subject `Security report -
lucas-lima-3d`. Please do not open a public issue with the details.

Include, when possible:

- the file, page or workflow affected;
- what an attacker could do with it;
- the steps to reproduce it.

You should get an answer within 72 hours when possible. Please wait for the fix
before publishing the details.

## In scope

- the code in `src/` and the published page;
- the GitHub Actions workflows;
- the scripts in `tools/` and `blender/`;
- the dependencies in `package-lock.json`.

Denial-of-service tests, spam and attacks on GitHub or on the sites the world
links to are out of scope.
