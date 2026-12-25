# Contributing a New Workflow Node

Adding a new workflow node to FrostDeck requires changes to exactly **4 files**. This guide walks you through each one. A real example (`base64`) is included in every step.

---

## Overview

Every node type has these four parts:

| # | File | Purpose |
|---|------|---------|
| 1 | `src/constants/node-definitions.ts` | Node metadata shown in the palette and canvas |
| 2 | `electron/services/workflow-executors/[your-executor].ts` | Runtime logic, what the node actually does |
| 3 | `electron/services/workflow-runner.ts` | Wires the node type to its executor |
| 4 | `src/components/workflow/panels/node-configs/` | React form for editing the node's config |

---

## Step 1: Add the Node Definition

Open `src/constants/node-definitions.ts` and add your entry to the `nodeDefinitions` array.

```ts
// In nodeDefinitions array, grouped with similar nodes:
{
  type: 'base64',                              // Must be unique, kebab-case
  label: 'Base64',                             // Human label in palette + canvas
  description: 'Encode or decode base64',      // Short description (1 sentence)
  category: 'data',                            // One of WorkflowNodeCategory
  icon: 'Binary',                              // Any Lucide icon name (exact string)
  inputs: [defaultInput],                      // Use defaultInput for most nodes
  outputs: [defaultOutput],                    // Use defaultOutput for most nodes
  defaultConfig: {                             // Pre-filled values for new instances
    operation: 'encode',
    input: '',
  },
  outputSchema: [                              // Documents what {{nodeid.xxx}} resolves to
    { key: 'result',    type: 'string',  description: 'Encoded or decoded string' },
    { key: 'operation', type: 'string',  description: '"encode" or "decode"' },
    { key: 'length',    type: 'number',  description: 'Character length of result' },
  ],
  isGroup: false,
  isTrigger: false,
},
```

### Categories

| Category | Use for |
|----------|---------|
| `trigger` | Entry-point nodes (no input handle) |
| `mouse` | Mouse click/move/scroll |
| `keyboard` | Key presses and text input |
| `timing` | Waits and delays |
| `flow-control` | if/else, loop, try-catch, switch |
| `system` | OS-level actions, window management |
| `data` | Data transformation, variables, JSON |
| `network` | HTTP, webhooks, web scraping |
| `file` | Read/write/copy/move files |
| `output` | Notifications, logs, clipboard |
| `integrations` | Third-party services (Slack, GitHub, etc.) |
| `annotation` | Canvas sticky notes (no executor needed) |

### Adding a new category

If none of the above fit, you may add a new category:

1. Add the value to `WorkflowNodeCategory` in `src/types/workflow.types.ts`
2. Add it to `CategoryName` and `labels` in `src/design-system/colors.ts`
3. Add a label in `src/components/workflow/WorkflowStepListView.tsx` → `CATEGORY_LABELS`
4. Add a label in `src/components/workflow/panels/NodePalette.tsx` → `categoryLabels`

---

## Step 2: Write the Executor

Create or add to a file in `electron/services/workflow-executors/`.

**Convention:** Group related nodes in one file (e.g., `utility-executor.ts` handles `base64`, `json-path`, `generate-uuid`). Only create a new file when the node is conceptually distinct or pulls in a new heavy dependency.

```ts
// electron/services/workflow-executors/utility-executor.ts

import type { WorkflowExecutorResult } from './types'

export async function executeBase64(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const operation = String(config.operation ?? 'encode')

  if (!input) throw new Error('Base64: no input provided')

  const result = operation === 'encode'
    ? Buffer.from(input, 'utf-8').toString('base64')
    : Buffer.from(input, 'base64').toString('utf-8')

  return {
    output: { result, operation, length: result.length },
    activeHandle: undefined,  // use a string handle name for if-else branching
  }
}
```

### Rules for executors

- **Always async.** Return `Promise<WorkflowExecutorResult>`.
- **Throw to fail.** Throwing a `new Error(...)` triggers the workflow's error handling (stop / continue / try-catch).
- **`activeHandle`** is `undefined` for most nodes. Use it when the node has named output branches (e.g., `'true'` / `'false'` for if-else, `'match'` / `'no-match'` for conditional nodes).
- **No Electron imports.** Executors run in the main process but should not import `BrowserWindow`, `dialog`, etc. directly, those belong in `workflow-runner.ts` helper methods.
- **No renderer imports.** Never import from `src/`.
- **Secrets via config.** Variables and secrets are substituted into `config` before the executor runs (by `substituteConfig` in `workflow-runner.ts`). You just read `config.apiKey`, etc.

---

## Step 3: Wire the Executor

Open `electron/services/workflow-runner.ts` and add a `case` in `executeNode()`:

```ts
// In the switch (node.type) { ... } block:

case 'base64': {
  const m = await getUtility()   // lazy import helper defined at top of file
  return m.executeBase64(config)
}
```

### Adding a new lazy loader (for new executor files)

If you created a **new executor file**, add a lazy loader at the top of `workflow-runner.ts`:

```ts
// At the top of the file, with the other module types:
type UtilityModule = typeof import('./workflow-executors/utility-executor')
let _utility: UtilityModule | null = null
const getUtility = (): Promise<UtilityModule> =>
  (_utility
    ? Promise.resolve(_utility)
    : import('./workflow-executors/utility-executor').then((m) => { _utility = m; return m }))
```

This pattern ensures the executor file is only loaded when a workflow actually uses that node type, keeping startup time fast.

---

## Step 4: Add the Config UI

Create a React component that renders a form for your node's config. Two options:

**A. Add to an existing config file** (when thematically related)

Open e.g. `UtilityConfig.tsx` and add:

```tsx
export function Base64Config({ config, onChange }: ConfigProps) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="mb-1 block text-small font-medium text-text-2">
          Operation
        </label>
        <select
          value={String(config.operation ?? 'encode')}
          onChange={(e) => onChange('operation', e.target.value)}
          className="w-full rounded-small border border-control bg-frost px-2 py-1.5 text-note"
        >
          <option value="encode">Encode</option>
          <option value="decode">Decode</option>
        </select>
      </div>
      <div>
        <label className="mb-1 block text-small font-medium text-text-2">
          Input
        </label>
        <input
          value={String(config.input ?? '')}
          onChange={(e) => onChange('input', e.target.value)}
          placeholder="Text to encode…"
          className="w-full rounded-small border border-control bg-frost px-2 py-1.5 text-note font-mono"
        />
      </div>
    </div>
  )
}
```

**B. Create a new config file** (for a brand-new category of nodes)

Create `src/components/workflow/panels/node-configs/MyNewConfig.tsx` with your exports.

**Then register it** in `src/components/workflow/panels/node-configs/index.tsx`:

```ts
// In CONFIG_COMPONENTS:
'base64': lazyNamed(() => import('./UtilityConfig'), 'Base64Config'),
```

### Config component contract

```ts
type ConfigProps = {
  config: Record<string, unknown>   // current config values
  onChange: (key: string, value: unknown) => void  // call to update one field
}
```

- Call `onChange('fieldName', newValue)` to update a field.
- Auto-save is handled by the store, you don't need to call any save function.
- If a node has no configurable options, just skip registering a config component; the fallback in `NodeConfigForm` will show a "No options" message automatically.
- Import only from `@/components/ui` (Button, Input, Textarea, Select, etc.), these are already styled for the node config panel's look.

---

## Step 5 (optional): Add Runtime Schema Validation

For type-safety and better error messages, add a Zod schema in `src/types/workflow-runtime-schemas.ts`:

```ts
// In workflowRuntimeConfigSchemas:
'base64': z.object({
  operation: z.enum(['encode', 'decode']).default('encode'),
  input: z.string().default(''),
}),
```

This checks the config before the step runs. Keys the schema does not know are kept.

---

## Checklist

Before submitting a PR:

- [ ] Node type key is unique (check with `grep -r "'your-type'" src/constants/`)
- [ ] Icon name is a valid Lucide icon (check at [lucide.dev](https://lucide.dev))
- [ ] `outputSchema` documents every key the executor puts in `output`
- [ ] Executor never throws synchronously (always `async`)
- [ ] The step reads every setting the config UI saves, under the same name
- [ ] Config UI uses `@/components/ui` primitives only
- [ ] Lazy loader added to `workflow-runner.ts` if a new executor file was created
- [ ] `case 'your-type':` added to the switch in `workflow-runner.ts`
- [ ] Config component registered in `node-configs/index.tsx`
- [ ] The category has a name in every list above, if you added one
- [ ] Tests added in `electron/services/workflow-executors/your-executor.test.ts`

---

## Testing your executor

Create `electron/services/workflow-executors/utility-executor.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { executeBase64 } from './utility-executor'

describe('utility executor', () => {
  it('encodes text to base64', async () => {
    const result = await executeBase64({ operation: 'encode', input: 'hello' })
    expect(result.output).toMatchObject({ result: 'aGVsbG8=', operation: 'encode' })
  })

  it('decodes base64 to text', async () => {
    const result = await executeBase64({ operation: 'decode', input: 'aGVsbG8=' })
    expect(result.output).toMatchObject({ result: 'hello', operation: 'decode' })
  })

  it('throws when no input is provided', async () => {
    await expect(executeBase64({ operation: 'encode' })).rejects.toThrow('Base64: no input provided')
  })
})
```

Run with: `npm test`

---

## Quick-add cheat sheet

```bash
# 1. Register definition
edit src/constants/node-definitions.ts

# 2. Write executor
edit electron/services/workflow-executors/utility-executor.ts  # or create new file

# 3. Wire executor
edit electron/services/workflow-runner.ts

# 4. Add config UI
edit src/components/workflow/panels/node-configs/UtilityConfig.tsx
edit src/components/workflow/panels/node-configs/index.tsx

# 5. Test
npm test
```
