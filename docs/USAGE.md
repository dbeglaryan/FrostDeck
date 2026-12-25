# FrostDeck guide

What the [readme](../README.md) leaves out. The program has its own help too: open **Documentation** in the sidebar.

- [Start a workflow](#start-a-workflow)
- [See what ran](#see-what-ran)
- [Macros](#macros)
- [Passwords and keys](#passwords-and-keys)
- [What goes to the internet](#what-goes-to-the-internet)
- [Command line and AI agents](#command-line-and-ai-agents)
- [Decisions instead of text](#decisions-instead-of-text)

## Start a workflow

By hand, from a tile, at set times with the Scheduler, when you copy something, or when another program calls a webhook.

The steps cover files, programs and windows, mouse and keyboard, text and data, web requests, e-mail, SQLite, Docker, SSH, Slack, Discord, Telegram, Teams, GitHub, Notion, Google Sheets, S3, and AI models from OpenAI, Anthropic or Ollama on your own computer. There are 28 templates to start from.

## See what ran

The History page lists what your tiles and schedules ran, with the result and how long it took. A workflow has its own history in the editor, step by step.

<img src="images/history.png" alt="The History page with the number of runs, the success rate, the activity of the last day and the most used tiles">

## Macros

Record the mouse and the keyboard and play it back, also once for each row of a table.

## Passwords and keys

What you type straight into a step is stored as **plain text** in the database of FrostDeck, and it goes into the file when you export the workflow.

Put every password, token and key on the **Secrets** page. Windows encrypts it for your user account. In a step write `{{secrets.NAME}}` instead of the value. An exported workflow then has only the name.

- Export on the Secrets page writes a file that is **not** encrypted.
- Any workflow can use any secret, and a workflow can run programs. Look at a workflow from somebody else before you run it.

[SECURITY.md](../SECURITY.md) has the details.

## What goes to the internet

- FrostDeck asks GitHub for a new version after it starts and every 6 hours. It downloads the new version and installs it when you quit.
- Reading text from the screen downloads its language file the first time.
- Everything else goes out only from tiles, widgets and steps that you make. The weather widget asks wttr.in.

## Command line and AI agents

Both use the same steps and the same engine as the program. For now they need the source code: run `npm install` and `npm run build` once.

```bash
node ./bin/frostdeck.mjs nodes --json                   # every step
node ./bin/frostdeck.mjs nodes http-request --json      # one step, with an example
node ./bin/frostdeck.mjs validate workflow.json --json  # every mistake at once
node ./bin/frostdeck.mjs create workflow.json --json    # save it
node ./bin/frostdeck.mjs run wf_ab12 --json             # run it
```

For an [MCP](https://modelcontextprotocol.io) client:

```json
{ "mcpServers": { "frostdeck": { "command": "node", "args": ["C:/path/to/FrostDeck/bin/frostdeck-mcp.mjs"] } } }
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

More in [CLI.md](CLI.md), [MCP.md](MCP.md) and [AGENTS.md](../AGENTS.md).

## Decisions instead of text

Most AI steps give back text that you have to take apart. The step **Jev Decision** asks [TypeSafe's Jev](https://typesafe.ai) typed questions and gets back a choice, a yes or no with a probability, or a score. The next step can use it as `{{stepId.decisions.key}}`. It needs a key from TypeSafe.
