# FrostDeck MCP server

FrostDeck ships a [Model Context Protocol](https://modelcontextprotocol.io)
server so an AI agent (Claude Desktop, Claude Code, or any MCP-capable client)
can build and run automations by calling FrostDeck's tools directly, no shell
scripting, no wasted context. It reuses the same node registry, schemas,
database, and engine as the app.

## Setup

Build the app once, then point an MCP client at the server entry:

```bash
npm install
npm run build
```

### Claude Desktop / Claude Code

Add to your MCP client config (for Claude Desktop, `claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "frostdeck": {
      "command": "node",
      "args": ["/absolute/path/to/frostdeck/bin/frostdeck-mcp.mjs"]
    }
  }
}
```

Restart the client. FrostDeck's tools appear automatically.

## Tools

| Tool | Arguments | What it does |
| --- | --- | --- |
| `list_nodes` | `category?` | Every node type (type, category, description, I/O). |
| `list_categories` | none | The node categories. |
| `describe_node` | `type` | Full detail for one node: default config, a worked **example**, per-field metadata (required / type / options / help), the outputs it emits, and handle/loop hints. Read this before generating a node. |
| `workflow_schema` | none | JSON Schema for a workflow document. |
| `validate_workflow` | `workflow` | Validate a document; returns every problem at once. |
| `create_workflow` | `workflow` | Validate then save; returns the new id. |
| `list_workflows` | none | Saved workflows. |
| `get_workflow` | `id` | One workflow as JSON. |
| `run_workflow` | `id` or `workflow` | Run headlessly; returns `{ status, outputs, durationMs }`. |
| `delete_workflow` | `id` | Delete a saved workflow. |

## A typical agent session

1. `list_nodes` (optionally by category) to see what's available.
2. `describe_node` on each node you'll use, it returns a copyable example and
   the required fields, so you generate correct config the first time.
3. Build a workflow document (see `workflow_schema`).
4. `validate_workflow`, fix until it's clean.
5. `create_workflow` to save it, then `run_workflow` to execute and read the
   result.

## Notes

- Each tool call runs the headless app briefly; discovery results are cached for
  the session.
- Everything is local. A workflow only reaches the network if it contains a node
  that calls out (HTTP, email, an AI provider, Jev).
- Prefer `describe_node` over guessing, the per-field metadata and example are
  the fastest path to a valid node.
