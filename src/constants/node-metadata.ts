// ---------------------------------------------------------------------------
// FrostDeck  -  Node metadata (examples + per-field help)
// ---------------------------------------------------------------------------
// A single source of truth that enriches the node registry with a worked
// example and per-field metadata. It powers BOTH:
//   • agent discovery — the CLI / MCP `describe_node` returns these, so an AI
//     agent knows a node's required fields, types, and a copyable example; and
//   • a self-documenting config UI — a generic panel can render label + help +
//     placeholder + the right control from `fields`.
//
// Keyed by node type. Not every node needs an entry; nodes without one fall
// back to their defaultConfig. Enriched first for the most-used nodes.
// ---------------------------------------------------------------------------

import type { FieldMeta } from './node-definitions'

export interface NodeMeta {
  /** A complete, valid example config an agent or user can copy and adapt. */
  example?: Record<string, unknown>
  /** Per-field metadata, in display order. */
  fields?: FieldMeta[]
  /** Extra one-line guidance (e.g. handle/loop conventions) for agents. */
  hint?: string
}

export const nodeMetadata: Record<string, NodeMeta> = {
  'manual-trigger': {
    example: {},
    fields: [],
    hint: 'Entry point with no config. Every workflow starts with a trigger; use this one when a person runs it.',
  },

  'webhook-trigger': {
    example: { path: '/deploy', method: 'POST' },
    hint: 'Incoming HTTP call starts the workflow. Reference the payload downstream as {{trigger.body.field}}, {{trigger.headers.X}}, {{trigger.query.name}}.',
    fields: [
      { key: 'path', label: 'Path', type: 'text', required: true, placeholder: '/deploy', help: 'URL path this webhook listens on (relative to the local server).' },
      { key: 'method', label: 'Method', type: 'select', help: 'The method the caller uses. FrostDeck accepts any method.', options: [{ value: 'POST' }, { value: 'GET' }, { value: 'PUT' }, { value: 'DELETE' }] },
    ],
  },

  'schedule-trigger': {
    example: {},
    fields: [],
    hint: 'Entry point of a workflow that runs on a schedule. It does not start by itself: add the time on the Scheduler page of the app.',
  },

  'http-request': {
    example: {
      url: 'https://api.github.com/repos/octocat/hello-world',
      method: 'GET',
      headers: { Accept: 'application/vnd.github+json' },
    },
    hint: 'The workhorse. Outputs {status, headers, body, json, time}. For JSON APIs read {{http.json.field}} directly.',
    fields: [
      { key: 'url', label: 'URL', type: 'expression', required: true, supportsExpression: true, placeholder: 'https://api.example.com/items', help: 'Full URL. Supports {{expressions}}.' },
      { key: 'method', label: 'Method', type: 'select', help: 'HTTP method.', options: [{ value: 'GET' }, { value: 'POST' }, { value: 'PUT' }, { value: 'PATCH' }, { value: 'DELETE' }] },
      { key: 'headers', label: 'Headers', type: 'keyvalue', help: 'Request headers as key/value pairs.' },
      { key: 'body', label: 'Body', type: 'textarea', supportsExpression: true, placeholder: '{"key": "value"}', help: 'Request body for POST/PUT/PATCH. Supports {{expressions}}.' },
      { key: 'authType', label: 'Auth type', type: 'select', help: 'How to authenticate.', options: [{ value: 'none' }, { value: 'bearer' }, { value: 'basic' }, { value: 'api-key' }] },
      { key: 'authToken', label: 'Auth token / key', type: 'expression', supportsExpression: true, placeholder: '{{secrets.API_KEY}}', help: 'Token or key for bearer/api-key auth. Keep it in the vault: {{secrets.API_KEY}}.' },
    ],
  },

  'if-else': {
    example: { condition: '{{http.status}}', operator: 'equals', value: '200' },
    hint: "Two-way branch. Wire the next node from the 'true' or 'false' output handle (set the edge's sourceHandle).",
    fields: [
      { key: 'condition', label: 'Left value', type: 'expression', required: true, supportsExpression: true, placeholder: '{{http.status}}', help: 'The value to test, usually an upstream output like {{node.field}}.' },
      { key: 'operator', label: 'Operator', type: 'select', required: true, help: 'How to compare.', options: [
        { value: 'equals' }, { value: 'not-equals' }, { value: 'contains' }, { value: 'not-contains' },
        { value: 'greater-than' }, { value: 'greater-or-equal' }, { value: 'less-than' }, { value: 'less-or-equal' },
        { value: 'is-empty' }, { value: 'is-not-empty' },
      ] },
      { key: 'value', label: 'Right value', type: 'expression', supportsExpression: true, placeholder: '200', help: 'What to compare against (not needed for is-empty / is-not-empty).' },
    ],
  },

  loop: {
    example: { mode: 'for-each', items: '{{http.json.items}}' },
    hint: "Wire: loop --sourceHandle 'body'--> …work… --> loop-end --> loop (back-edge), and loop --'done'--> next. Inside the body use {{loop.item}} / {{loop.index}}.",
    fields: [
      { key: 'mode', label: 'Mode', type: 'select', required: true, help: 'How the loop repeats.', options: [
        { value: 'for-each', label: 'For each item' }, { value: 'count', label: 'Fixed count' }, { value: 'while', label: 'While condition' },
      ] },
      { key: 'items', label: 'Items', type: 'expression', supportsExpression: true, placeholder: '{{http.json.items}}', help: "Array to iterate (mode 'for-each'). Reference an upstream array." },
      { key: 'count', label: 'Count', type: 'number', placeholder: '5', help: "Number of iterations (mode 'count')." },
    ],
  },

  'set-variable': {
    example: { name: 'greeting', value: 'Hello {{trigger.body.name}}' },
    hint: 'Stores a value for later. Read it downstream as {{variables.<name>}}.',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'greeting', help: 'Variable name.' },
      { key: 'value', label: 'Value', type: 'expression', required: true, supportsExpression: true, placeholder: 'Hello {{trigger.body.name}}', help: 'The value to store. Supports {{expressions}}.' },
    ],
  },

  'run-cli': {
    example: { command: 'git', args: 'status --porcelain', cwd: '{{trigger.body.repoPath}}', shell: false },
    hint: 'Runs a command directly. Outputs {stdout, stderr, exitCode}. Turn on shell only if you need pipes / && / globs.',
    fields: [
      { key: 'command', label: 'Command', type: 'expression', required: true, supportsExpression: true, placeholder: 'npm', help: 'Executable to run.' },
      { key: 'args', label: 'Arguments', type: 'expression', supportsExpression: true, placeholder: 'install --save-dev', help: 'Arguments as a single string.' },
      { key: 'cwd', label: 'Working directory', type: 'expression', supportsExpression: true, placeholder: 'C:/path/to/project', help: 'Directory to run in (optional).' },
      { key: 'env', label: 'Environment', type: 'keyvalue', help: 'Extra environment variables.' },
      { key: 'timeout', label: 'Timeout (ms)', type: 'number', placeholder: '30000', help: 'Kill the process after this many milliseconds.' },
      { key: 'shell', label: 'Run through system shell', type: 'boolean', help: 'Enables pipes, globs and &&. Off runs the command directly (safer).' },
    ],
  },

  'slack-send-message': {
    example: { token: '{{secrets.SLACK_BOT_TOKEN}}', channel: '#alerts', message: 'Build {{trigger.body.status}} for {{trigger.body.repo}}' },
    hint: 'Posts to Slack. Keep the bot token in the vault.',
    fields: [
      { key: 'token', label: 'Bot token', type: 'expression', required: true, supportsExpression: true, placeholder: '{{secrets.SLACK_BOT_TOKEN}}', help: 'Slack bot token. Reference the vault: {{secrets.SLACK_BOT_TOKEN}}.' },
      { key: 'channel', label: 'Channel', type: 'text', required: true, placeholder: '#alerts', help: 'Channel id or #name the bot can post to.' },
      { key: 'message', label: 'Message', type: 'textarea', required: true, supportsExpression: true, placeholder: 'Deploy finished: {{http.status}}', help: 'Message text. Supports {{expressions}}.' },
    ],
  },

  'jev-decision': {
    example: {
      apiKey: '{{secrets.TYPESAFE_API_KEY}}',
      state: '{{trigger.body.message}}',
      questions: [
        { key: 'team', type: 'choice', instructions: 'Which team handles this', options: [{ value: 'billing', description: 'Payments' }, { value: 'technical', description: 'Bugs / integrations' }] },
        { key: 'urgent', type: 'noul', instructions: 'The message conveys urgency' },
      ],
    },
    hint: 'Typed AI decisions. Read a result as {{node.decisions.<key>}} and branch on it with if-else / switch-case.',
    fields: [
      { key: 'apiKey', label: 'TypeSafe API key', type: 'expression', required: true, supportsExpression: true, placeholder: '{{secrets.TYPESAFE_API_KEY}}', help: 'Keep the key in the vault: {{secrets.TYPESAFE_API_KEY}}.' },
      { key: 'model', label: 'Model', type: 'text', placeholder: 'jev-latest', help: 'Jev model version.' },
      { key: 'state', label: 'State', type: 'textarea', required: true, supportsExpression: true, placeholder: '{{trigger.body.message}}', help: 'The context Jev decides on. Reference upstream data.' },
      { key: 'questions', label: 'Questions', type: 'json', required: true, help: 'Typed questions: choice (options[]), noul (yes/no), or score (levels[]).' },
    ],
  },
}

/** Metadata for one node type, or undefined if not yet enriched. */
export function getNodeMeta(type: string): NodeMeta | undefined {
  return nodeMetadata[type]
}
