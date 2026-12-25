<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="docs/images/logo-on-light.svg">
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-on-dark.svg">
    <img src="docs/images/logo-on-dark.svg" width="320" alt="FrostDeck">
  </picture>
</h1>

<p align="center">Open programs, run scripts and automate your work from one place, on your own Windows computer.</p>

<p align="center">
  <a href="https://github.com/dbeglaryan/FrostDeck/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/dbeglaryan/FrostDeck/ci.yml?branch=main&style=flat&label=CI&color=0B62B0" alt="CI"></a>
  <a href="https://github.com/dbeglaryan/FrostDeck/releases"><img src="https://img.shields.io/github/v/release/dbeglaryan/FrostDeck?include_prereleases&style=flat&label=release&color=0B62B0" alt="Release"></a>
  <a href="#install"><img src="https://img.shields.io/badge/Windows-10%20and%2011-0B62B0?style=flat" alt="Windows 10 and 11"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-0B62B0?style=flat" alt="MIT license"></a>
</p>

<p align="center">
  <a href="https://github.com/dbeglaryan/FrostDeck/releases">Download</a> &nbsp;·&nbsp;
  <a href="#what-it-does">What it does</a> &nbsp;·&nbsp;
  <a href="#install">Install</a> &nbsp;·&nbsp;
  <a href="docs/USAGE.md">Guide</a>
</p>

<p align="center">
  <img src="docs/images/workflow.png" alt="The workflow editor of FrostDeck. A workflow reads new orders and checks if there are any. Then it saves a packing list, keeps a copy and shows a message. Every step that ran says Done.">
</p>

FrostDeck is a launcher and a workflow editor in one window. There is no account, and nobody counts what you do. This is a beta: expect rough edges, and [tell us](https://github.com/dbeglaryan/FrostDeck/issues) what breaks.

## What it does

### Puts your day on one page

Tiles open programs, folders and pages, run a script or start a workflow. Clocks, notes and other widgets sit beside them.

<img src="docs/images/dashboard.png" alt="The dashboard with a clock, notes and tiles for programs, a folder, web pages, a script and workflows">

### Finds anything with Ctrl+K

Type a few letters to open a tile, a workflow, a macro or a page, without the mouse.

<img src="docs/images/search.png" alt="The search window. The words back up find a workflow and a tile.">

### Joins more than 160 steps

Files, programs, mouse and keyboard, web requests, e-mail, Slack, GitHub, SQLite and AI models. Join them with lines, and add if/else, loops, retries and parallel paths. A workflow counts as done only when every step that ran did its work.

<img src="docs/images/steps.png" alt="The list of steps, searched for the word send, beside a workflow that tells the team, writes a list and thanks the customer when an order comes in">

### Works on a schedule

Run a tile or a workflow every day, every Monday or at any time you set. Copied text or a webhook can start a workflow too.

<img src="docs/images/scheduler.png" alt="The Scheduler page with five schedules, for workflows and a tile, and a calendar of the month">

### Keeps your keys out of your workflows

Save a password or a key once on the Secrets page, where Windows encrypts it for your user account. In a step you write only its name: `{{secrets.NAME}}`.

<img src="docs/images/secrets.png" alt="The Secrets page with six saved keys. The values are hidden.">

There is more: [macros, a history of what ran, a command line and an MCP server for AI agents](docs/USAGE.md).

## Install

You need Windows 10 or 11, 64-bit.

1. Download `frostdeck-0.9.0-beta-setup.exe` from the [releases](https://github.com/dbeglaryan/FrostDeck/releases).
2. Start it. The installer is **not signed yet**, so Windows may show a blue warning. Choose **More info**, then **Run anyway**.
3. FrostDeck installs for your Windows user and starts.

When you close the window, FrostDeck stays in the tray next to the clock. To stop it, right-click the icon there and choose **Quit**.

## Good to know

> [!WARNING]
> What you type straight into a step is stored as **plain text**, and it goes into the file when you export the workflow. Put every password, token and key on the **Secrets** page.

- **Look before you run.** A workflow can run programs with your rights and use any of your secrets. Read a workflow from somebody else first.
- **Secrets export is not encrypted.** Export on the Secrets page writes a file that anyone can read.
- **It updates itself.** FrostDeck asks GitHub for a new version after it starts and every 6 hours, downloads it, and installs it when you quit. [All it sends to the internet](docs/USAGE.md#what-goes-to-the-internet).
- **Your data stays when you uninstall.** It is in `%APPDATA%\FrostDeck`.

### What does not work yet

- A workflow cannot start from a hotkey or when a file changes. A tile, a schedule, copied text or a webhook can start it.
- The webhook server does not start by itself after you restart FrostDeck. Press **Start** on the Webhooks page.
- A schedule that was due while FrostDeck was closed is not made up for.
- The command line cannot run steps that need a window, and for now it needs the source code.

<details>
<summary><b>Build it yourself</b></summary>

<br>

You need Node.js 22.12 or later.

```bash
git clone https://github.com/dbeglaryan/FrostDeck.git
cd FrostDeck
npm install
npm run dev     # start it, with changes shown at once
npm run dist    # make the installer in dist/
```

If the database module complains about `NODE_MODULE_VERSION`, it was built for the other runtime: `npm run rebuild:electron` for the program, `npm run rebuild:node` for the tests.

FrostDeck is made with Electron, React, TypeScript, Tailwind CSS, xyflow and SQLite.

</details>

## Help, security and license

- **Contributing**: [CONTRIBUTING.md](CONTRIBUTING.md) says how to help, and [this guide](docs/CONTRIBUTING_NODES.md) how to add a step.
- **Security**: [SECURITY.md](SECURITY.md) says how to report a problem in private.
- **License**: [MIT](LICENSE) © 2026 dbeglaryan. The fonts Figtree and Geist Mono are under the [SIL Open Font License](src/frost/fonts), the icons come from [Lucide](https://lucide.dev) (ISC).
