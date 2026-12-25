<p align="center">
  <img src="docs/images/logo.png" width="96" alt="">
</p>
<h1 align="center">FrostDeck</h1>
<p align="center">Open programs, run scripts and automate your work from one place, on your own Windows computer.</p>

![FrostDeck with a workflow that sorts new orders: five steps joined by lines, and a button to run them](docs/images/workflow.png)

FrostDeck is two things in one window:

- **A launcher.** Tiles that open programs, folders and pages, run scripts, or start a workflow. `Ctrl+K` finds anything.
- **A workflow editor.** Steps joined by lines on a canvas, with if/else, loops, retries and parallel paths.

There is no account, and nobody counts what you do. This is a beta: expect rough edges, and
[tell us](https://github.com/dbeglaryan/frostdeck/issues) what breaks.

![The dashboard of FrostDeck with tiles for programs, pages and a workflow](docs/images/dashboard.png)

## What it does

- **More than 160 steps**: files, programs and windows, mouse and keyboard, text and data, web requests, e-mail, SQLite,
  Docker, SSH, Slack, Discord, Telegram, Teams, GitHub, Notion, Google Sheets, S3, and AI models from OpenAI, Anthropic
  or Ollama on your own computer.
- **Runs when you want**: by hand, from a tile, at set times with the Scheduler, when you copy something, or when another
  program calls a webhook.
- **Says the truth**: a workflow counts as done only when every step that ran did its work.
- **Macros**: record the mouse and the keyboard and play it back, also once for each row of a table.
- **A command line and an MCP server**, so scripts and AI agents can write, check and run workflows.

## Install

You need Windows 10 or 11, 64-bit.

1. Get `frostdeck-...-setup.exe` from the [releases](https://github.com/dbeglaryan/frostdeck/releases).
2. Start it. The installer is not signed yet, so Windows may show a blue warning. Choose **More info**, then **Run anyway**.
3. FrostDeck installs for your Windows user and starts.

The closed window stays in the tray, next to the clock. To stop FrostDeck, right-click the icon there and choose **Quit**.

## Passwords and keys

> **Careful:** what you type straight into a step is stored as **plain text** in the database of FrostDeck, and it goes
> into the file when you export the workflow.

Put every password, token and key on the **Secrets** page. Windows encrypts it for your user account. In a step write
`{{secrets.NAME}}` instead of the value. An exported workflow then has only the name.

- Export on the Secrets page writes a file that is **not** encrypted.
- Any workflow can use any secret, and a workflow can run programs. Look at a workflow from somebody else before you run it.

[SECURITY.md](SECURITY.md) has the details, and how to report a problem in private.

## What goes to the internet

- FrostDeck asks GitHub for a new version after it starts and every 6 hours. It downloads the new version and installs it
  when you quit.
- Reading text from the screen downloads its language file the first time.
- Everything else goes out only from tiles, widgets and steps that you make. The weather widget asks wttr.in.

Your data is in `%APPDATA%\FrostDeck`. Uninstalling does not delete it.

## What does not work yet

- A workflow cannot start from a hotkey or when a file changes. A tile, a schedule or a webhook can start it.
- The webhook server does not start by itself after you restart FrostDeck. Press **Start** on the Webhooks page.
- A schedule that was due while FrostDeck was closed is not made up for.
- The command line can not run steps that need a window.

## Command line and AI agents

Both use the same steps and the same engine as the program. For now they need the source code, see below.

```bash
node ./bin/frostdeck.mjs nodes --json                   # every step
node ./bin/frostdeck.mjs nodes http-request --json      # one step, with an example
node ./bin/frostdeck.mjs validate workflow.json --json  # every mistake at once
node ./bin/frostdeck.mjs create workflow.json --json    # save it
node ./bin/frostdeck.mjs run wf_ab12 --json             # run it
```

For an [MCP](https://modelcontextprotocol.io) client:

```json
{ "mcpServers": { "frostdeck": { "command": "node", "args": ["C:/path/to/frostdeck/bin/frostdeck-mcp.mjs"] } } }
```

A workflow is a small JSON file:

```json
{
  "name": "Check the shop",
  "nodes": [
    { "id": "start", "type": "manual-trigger", "config": {}, "position": { "x": 0, "y": 0 } },
    { "id": "shop", "type": "http-request",
      "config": { "url": "https://example.com", "method": "GET" }, "position": { "x": 260, "y": 0 } }
  ],
  "edges": [{ "id": "e1", "source": "start", "target": "shop" }]
}
```

More in [docs/CLI.md](docs/CLI.md), [docs/MCP.md](docs/MCP.md) and [AGENTS.md](AGENTS.md).

### Decisions instead of text

Most AI steps give back text that you have to take apart. The step **Jev Decision** asks
[TypeSafe's Jev](https://typesafe.ai) typed questions and gets back a choice, a yes or no with a probability, or a score.
The next step can use it as `{{stepId.decisions.key}}`. It needs a key from TypeSafe.

## Build it yourself

You need Node.js 22.12 or later.

```bash
git clone https://github.com/dbeglaryan/frostdeck.git
cd frostdeck
npm install
npm run dev     # start it, with changes shown at once
npm run dist    # make the installer in dist/
```

If the database module complains about `NODE_MODULE_VERSION`, it was built for the other runtime:
`npm run rebuild:electron` for the program, `npm run rebuild:node` for the tests.

It is made with Electron, React, TypeScript, Tailwind CSS, xyflow and SQLite. [CONTRIBUTING.md](CONTRIBUTING.md) says how to
help, [docs/CONTRIBUTING_NODES.md](docs/CONTRIBUTING_NODES.md) how to add a step.

## License

[MIT](LICENSE) © 2026 dbeglaryan. The fonts Figtree and Geist Mono are under the
[SIL Open Font License](src/frost/fonts), and the icons come from [Lucide](https://lucide.dev) (ISC).
