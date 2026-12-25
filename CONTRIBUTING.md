# Contributing to FrostDeck

Thanks for your help. Here is how to get from zero to a pull request.

## What you need

- Windows 10 or 11
- Node.js 22.12 or later
- Git

## Start

```sh
git clone https://github.com/dbeglaryan/FrostDeck.git
cd FrostDeck
npm install
npm run dev
```

Changes to the interface show up at once. Changes in `electron/` restart the program.

## Before you open a pull request

```sh
npm run lint
npm run typecheck
npm run check:look      # src/frost is a copy, nobody edits it here
npm run rebuild:node    # the tests need the database module for Node
npm test
npm run rebuild:electron
npm run build
npm run check:build
```

- Say what changes for the person who uses FrostDeck, and why.
- Add a screenshot when something looks different.
- Add a test for new logic.
- One topic per pull request. For something big, open an issue first.
- ESLint runs on every commit. No `any`, and no `@ts-ignore` without a reason next to it.

To add a step to the workflow editor, read [docs/CONTRIBUTING_NODES.md](docs/CONTRIBUTING_NODES.md).

The Windows input module in `native/winput` is built already. To build it yourself you need the
Visual Studio Build Tools with C++: `npm run build:winput`, then copy `build/Release/winput.node`
to `native/winput/bin/win32-x64-132/`.

## Questions

Open an issue on [GitHub](https://github.com/dbeglaryan/FrostDeck/issues).
