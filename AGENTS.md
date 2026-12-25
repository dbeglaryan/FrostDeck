# FrostDeck for AI agents

FrostDeck is a launcher and workflow automation program for Windows.
An agent can build and run automations two ways: the **MCP server** (best, call
FrostDeck's tools natively) or the **CLI** (JSON over the shell). Both reuse the
same registry, schemas, database, and engine.

## Option A: MCP server (recommended)

Build once, then point your MCP client at `bin/frostdeck-mcp.mjs`:

```json
{ "mcpServers": { "frostdeck": { "command": "node", "args": ["/abs/path/to/frostdeck/bin/frostdeck-mcp.mjs"] } } }
```

Tools: `list_nodes`, `list_categories`, `describe_node`, `workflow_schema`,
`validate_workflow`, `create_workflow`, `list_workflows`, `get_workflow`,
`run_workflow`, `delete_workflow`. See [`docs/MCP.md`](docs/MCP.md). The loop
below applies to the tools too (each maps to a command of the same name).

## Option B: CLI

```bash
npm install && npm run build
```

Invoke as `node ./bin/frostdeck.mjs <command>` (or `frostdeck <command>` if the
bin is on PATH). Always pass `--json`. Pass a workflow as a **file path** (stdin
is not reliable on every platform).

## The loop: discover → generate → validate → save → run

1. **Discover** what's available:
   ```bash
   frostdeck nodes --json                 # all node types (type, category, inputs, outputs)
   frostdeck nodes <type> --json          # one node's example + per-field metadata + outputs
   frostdeck schema --json                # JSON Schema for a workflow document
   ```
   `nodes <type>` returns a copyable `example` and each field's `required`/`type`/
   `options`/`help`, read it before writing a node.
2. **Generate** a workflow document (see the shape below) and write it to a file.
3. **Validate** before anything else, it reports every problem at once:
   ```bash
   frostdeck validate workflow.json --json
   ```
   Fix until `{ "ok": true }`.
4. **Save** it:
   ```bash
   frostdeck create workflow.json --json         # → { "ok": true, "id": "wf_…" }
   ```
5. **Run** it and read the result:
   ```bash
   frostdeck run <id> --json                      # → { "status": "success", "outputs": {…} }
   ```

## Workflow document shape

```json
{
  "name": "Short action-oriented name",
  "nodes": [
    { "id": "t", "type": "<trigger type>", "config": {}, "position": { "x": 0, "y": 0 } },
    { "id": "a", "type": "<node type>", "config": { }, "position": { "x": 260, "y": 0 } }
  ],
  "edges": [{ "id": "e1", "source": "t", "target": "a" }]
}
```

Rules:

- The **first node must be a trigger** (`manual-trigger`, `webhook-trigger`, `schedule-trigger`, `clipboard-change`).
  `schedule-trigger` does not start by itself: a person adds the time on the Scheduler page. Hotkeys and file
  changes cannot start a workflow.
- **Edges** default to `sourceHandle: "out"` / `targetHandle: "in"`. Only set `sourceHandle`
  on branching nodes: `if-else` → `true`/`false`; `loop` → `body`/`done`;
  `try-catch` → `success`/`catch`; `switch-case` → `case-1`/`case-2`/`default`;
  `parallel` → `path-1`/`path-2`/`path-3`.
- **Loops**: `loop --"body"--> …work… --> loop-end --> loop` (back-edge), plus `loop --"done"--> next`.
- Reference an upstream node's output with `{{nodeId.field}}`. What started the
  workflow is in `{{trigger.body}}`, `{{trigger.query}}` and `{{trigger.headers}}`.
- Reference a stored secret with `{{secrets.KEY}}`. **Never put a raw key into a config: it is saved as plain text.**

## Typed decisions with the `jev-decision` node

When the automation needs a *decision* (route this ticket, is this urgent, how
severe), prefer the `jev-decision` node over an LLM-text node. It returns typed,
calibrated decisions you can branch on directly.

```json
{
  "id": "route", "type": "jev-decision",
  "config": {
    "apiKey": "{{secrets.TYPESAFE_API_KEY}}",
    "state": "{{trigger.body.message}}",
    "questions": [
      { "key": "team", "type": "choice", "instructions": "Which team handles this",
        "options": [{ "value": "billing", "description": "Payments" },
                    { "value": "technical", "description": "Bugs / integrations" }] },
      { "key": "urgent", "type": "noul", "instructions": "The message conveys urgency" },
      { "key": "severity", "type": "score", "instructions": "How severe",
        "levels": ["minor", "major", "critical"] }
    ]
  },
  "position": { "x": 260, "y": 0 }
}
```

Then branch on it downstream with `{{route.decisions.team}}` (the chosen value),
`{{route.decisions.urgent}}` (a 0–1 probability), or the full detail at
`{{route.answers.team.probabilities.technical}}`. Run `frostdeck nodes jev-decision --json`
for the exact config and output shape.

## Conventions

- Read `frostdeck schema --json` and `frostdeck nodes <type> --json` rather than guessing config keys.
- Validate before create; create before run.
- Everything is local. No data leaves the machine unless a node you added calls out (HTTP, email, an AI provider, Jev).

See [`docs/CLI.md`](docs/CLI.md) for the complete command reference.
