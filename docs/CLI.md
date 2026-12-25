# FrostDeck CLI

`frostdeck` runs the FrostDeck app **headlessly** and reuses the same node
registry, schemas, database, and workflow engine as the desktop app, so the CLI
can never drift from the app. Every command accepts `--json` for
machine-readable output, which makes it a first-class surface for AI agents.

> For AI agents, the [MCP server](MCP.md) is usually the better interface, it
> exposes these same operations as native tools. The CLI is ideal for terminals,
> scripts, and CI.

> **Pass a workflow as a file path** (`frostdeck validate workflow.json`). A `-`
> reads stdin, which the app can receive where the platform delivers it, but a
> file path always works.

## Install / run

The CLI runs the built app, so build once, then invoke the bin:

```bash
npm install
npm run build
node ./bin/frostdeck.mjs <command> [options]   # or: npx frostdeck <command>
```

The installed program accepts `--cli` too. It is a window program, so a terminal shows its output only through a
pipe: `& "$env:LOCALAPPDATA\Programs\frostdeck\FrostDeck.exe" --cli nodes --json | Out-String`.

## Global options

| Option | Meaning |
| --- | --- |
| `--json`, `-j` | Emit machine-readable JSON. Recommended for agents. |
| `--help`, `-h` | Show help. |
| `--version`, `-v` | Show the version. |

Exit code is `0` on success, `1` on any error (invalid input, not found, a
failed run). Errors go to stderr; with `--json` a `{ "ok": false, "error": … }`
object is written to stdout as well.

## Commands

### Discovery

```bash
frostdeck nodes [--category <c>] [--json]   # list every node type
frostdeck nodes <type> [--json]             # full detail + config shape for one type
frostdeck categories [--json]               # list node categories
frostdeck schema [--json]                   # JSON Schema for a workflow document
```

`nodes <type>` returns the node's `defaultConfig` (the config keys you fill in),
its `inputs`/`outputs` handles, and its `outputs_schema` (the fields it emits,
referenceable downstream as `{{nodeId.key}}`).

### Authoring

```bash
frostdeck validate [<file>|-] [--json]   # validate a workflow JSON (- reads stdin)
frostdeck create   [<file>|-] [--json]   # validate then save it to the app database
frostdeck list [--json]                  # list saved workflows
frostdeck show   <id> [--json]           # print a saved workflow as JSON
frostdeck delete <id> [--json]           # delete a saved workflow
```

`validate` never throws, it returns every problem at once:

```json
{ "ok": false, "errors": ["node \"h\" (http-request): url: Required"], "warnings": [], "nodeCount": 2, "edgeCount": 1 }
```

### Execution

```bash
frostdeck run <id> [--json]              # run a saved workflow
frostdeck run --file <path> [--json]     # validate + run a workflow file
```

`run` returns the engine's honest result:

```json
{ "status": "success", "durationMs": 812, "outputs": { "h": { "status": 200 } } }
```

On failure, `status` is `"error"` and `failedNodeLabel` names the node that
failed. Exit code mirrors the status.

> Headless `run` executes the logic / network / file / data / AI node classes.
> Nodes that require the desktop UI or a sub-workflow window may be limited when
> run headlessly; use the app for those.

## The workflow document

`frostdeck schema --json` is the authoritative shape. In short:

```json
{
  "name": "Fetch and notify",
  "nodes": [
    { "id": "t", "type": "manual-trigger", "config": {}, "position": { "x": 0, "y": 0 } },
    { "id": "h", "type": "http-request",
      "config": { "url": "https://api.example.com/status", "method": "GET" },
      "position": { "x": 260, "y": 0 } }
  ],
  "edges": [{ "id": "e1", "source": "t", "target": "h" }]
}
```

Rules an agent should know:

- **First node is a trigger** (`manual-trigger`, `webhook-trigger`, `schedule-trigger`, `clipboard-change`).
- **Edges default** to `sourceHandle: "out"`, `targetHandle: "in"`. Set `sourceHandle`
  only on **branching** nodes:
  - `if-else` → `"true"` / `"false"`
  - `loop` → `"body"` (into the body) / `"done"` (after the loop)
  - `try-catch` → `"success"` / `"catch"`
  - `switch-case` → `"case-1"` / `"case-2"` / `"default"`
  - `parallel` → `"path-1"` / `"path-2"` / `"path-3"`
- **Loops** use the `loop` + `loop-end` pair: `loop --"body"--> … --> loop-end --> loop`
  (back-edge), and `loop --"done"--> next`.
- **Secrets** are referenced as `{{secrets.KEY}}` and resolved in the main process
  at run time. A raw password or key in a config field is saved as plain text, so never put one there.

## Example: an agent building an automation

```bash
# 1. Discover the nodes you need
frostdeck nodes --category integrations --json

# 2. Learn one node's exact config
frostdeck nodes http-request --json

# 3. Generate workflow.json, then check it before saving
frostdeck validate workflow.json --json

# 4. Save and run
frostdeck create workflow.json --json      # → { "ok": true, "id": "wf_…" }
frostdeck run wf_… --json
```
