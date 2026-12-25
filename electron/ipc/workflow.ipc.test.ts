// ---------------------------------------------------------------------------
// FrostDeck  -  Workflow IPC Handler Tests
// ---------------------------------------------------------------------------
//
// NOTE ON TEST APPROACH
// ---------------------
// All workflow IPC handlers are defined as inline lambdas inside
// `registerWorkflowIPC()` (workflow.ipc.ts) and `setupAllIPC()` (index.ts).
// Because there are no separately exported handler functions to import, the
// strategy used here is:
//
//   1. Mock `electron` so that `ipcMain.handle()` stores each callback in a
//      map keyed by channel name.
//   2. Mock every repo / service the handlers depend on.
//   3. Call the register function to populate the map.
//   4. Look up individual callbacks and invoke them directly in each test,
//      passing a synthetic `_event` placeholder as the first argument.
//
// This lets us test handler logic without a running Electron process.
// ---------------------------------------------------------------------------

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// ---------------------------------------------------------------------------
// Electron mock  (must be declared before any import that transitively uses
// electron, so vi.mock hoisting fires first)
// ---------------------------------------------------------------------------

const picked = vi.hoisted(() => ({ path: '' }))
const handlers = new Map<string, (...args: unknown[]) => unknown>()

vi.mock('electron', () => {
  const ipcMain = {
    handle: vi.fn((channel: string, handler: (...args: unknown[]) => unknown) => {
      handlers.set(channel, handler)
    }),
  }

  const mockWebContents = {
    send: vi.fn(),
  }

  const mockWindow = {
    webContents: mockWebContents,
  }

  const BrowserWindow = {
    getFocusedWindow: vi.fn().mockReturnValue(mockWindow),
    getAllWindows: vi.fn().mockReturnValue([mockWindow]),
  }

  const dialog = { showOpenDialog: vi.fn(async () => ({ canceled: false, filePaths: [picked.path] })) }
  return { ipcMain, BrowserWindow, dialog }
})

// ---------------------------------------------------------------------------
// Repo mocks
// ---------------------------------------------------------------------------

vi.mock('../db/repositories/workflows.repo', () => ({
  getAllWorkflows: vi.fn(),
  getWorkflowById: vi.fn(),
  createWorkflow: vi.fn(),
  updateWorkflow: vi.fn(),
  deleteWorkflow: vi.fn(),
}))

vi.mock('../db/repositories/workflow-versions.repo', () => ({
  getVersionSummaries: vi.fn(),
  getVersion: vi.fn(),
  restoreVersion: vi.fn(),
}))

vi.mock('../db/repositories/workflow-executions.repo', () => ({
  addExecution: vi.fn(),
  getExecutionsByWorkflow: vi.fn(),
}))

// WorkflowRunner mock — used only by workflow:execute / workflow:test-node
vi.mock('../services/workflow-runner', () => ({
  WorkflowRunner: vi.fn().mockImplementation(function () { return {
    execute: vi.fn().mockResolvedValue(undefined),
    executeNodeAlone: vi.fn().mockResolvedValue({ result: 'ok' }),
    isRunning: vi.fn().mockReturnValue(false),
    pause: vi.fn(),
    resume: vi.fn(),
    stop: vi.fn(),
    stepOver: vi.fn(),
    setSpeed: vi.fn(),
  } }),
}))

// getDatabase / nanoid
vi.mock('../db/database', () => ({
  getDatabase: vi.fn().mockReturnValue({
    prepare: vi.fn().mockReturnValue({ run: vi.fn() }),
  }),
  saveDatabase: vi.fn(),
}))

vi.mock('nanoid', () => ({ nanoid: vi.fn().mockReturnValue('test-exec-id') }))

// @shared validation schemas — let validateWorkflowExecuteRequest pass the id
// through unchanged and validateWorkflowForExecution return the workflow as-is
vi.mock('@shared/workflow-runtime-schemas', () => ({
  validateWorkflowExecuteRequest: vi.fn((id: string) => id),
  validateWorkflowForExecution: vi.fn((wf: unknown) => wf),
  // The handler destructures { workflowId, nodeId, pinnedData } from the
  // return value, so the mock must return an object with those same keys.
  validateWorkflowTestNodeRequest: vi.fn(
    (req: { workflowId: string; nodeId: string; pinnedData?: Record<string, unknown> }) => req,
  ),
}))

// Other repos referenced by setupAllIPC (needed so the import doesn't fail)
vi.mock('../db/repositories/pages.repo', () => ({}))
vi.mock('../db/repositories/tiles.repo', () => ({}))
vi.mock('../db/repositories/settings.repo', () => ({}))
vi.mock('../db/repositories/history.repo', () => ({}))
vi.mock('../db/repositories/snippets.repo', () => ({}))
vi.mock('../db/repositories/variables.repo', () => ({}))
vi.mock('../db/repositories/webhooks.repo', () => ({}))
vi.mock('../db/repositories/schedules.repo', () => ({}))
vi.mock('../db/repositories/analytics.repo', () => ({}))
vi.mock('../db/repositories/macros.repo', () => ({}))
vi.mock('./launcher.ipc', () => ({ registerLauncherIPC: vi.fn() }))
// setupAllIPC now pulls in guarded-fetch, which imports @electron-toolkit/utils
// (it loads electron via a CJS/ESM interop the electron mock here doesn't cover).
// guardedFetch only reads is.dev, so a minimal stub suffices for registration.
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))

// ---------------------------------------------------------------------------
// Import repos (resolved after mocks are set up)
// ---------------------------------------------------------------------------

import * as workflowsRepo from '../db/repositories/workflows.repo'
import * as workflowVersionsRepo from '../db/repositories/workflow-versions.repo'
import { registerWorkflowIPC } from './workflow.ipc'

// A synthetic IPC event placeholder — matches the `_event` shape handlers
// expect. It carries a trusted senderFrame url so the origin check applied to
// guarded handlers (defineTrustedHandler / defineHandler) accepts it, the same
// way the real renderer (loaded from localhost in dev, file:// in prod) would.
const fakeEvent = {
  senderFrame: { url: 'http://localhost:5173/' },
} as unknown as Electron.IpcMainInvokeEvent

// ---------------------------------------------------------------------------
// Build the minimal Workflow fixture used across tests
// ---------------------------------------------------------------------------

const baseWorkflow = {
  id: 'wf-test-1',
  name: 'Test Workflow',
  description: '',
  icon: { type: 'lucide', value: 'Workflow' },
  tags: [],
  nodes: [],
  edges: [],
  variables: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  defaultView: 'canvas' as const,
  errorHandling: 'stop' as const,
  maxRetries: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  runCount: 0,
}

// ---------------------------------------------------------------------------
// Register handlers once before all tests in this suite
// ---------------------------------------------------------------------------

beforeEach(() => {
  handlers.clear()
  vi.clearAllMocks()
  registerWorkflowIPC()
})

// Helper to invoke a registered handler
function invoke(channel: string, ...args: unknown[]): unknown {
  const handler = handlers.get(channel)
  if (!handler) throw new Error(`No handler registered for channel: ${channel}`)
  return handler(fakeEvent, ...args)
}

// ---------------------------------------------------------------------------
// workflows:list  (channel: workflow:execute — see note below)
// The workflow CRUD list/get/save/versions/restore channels are registered
// in setupAllIPC() from index.ts. The registerWorkflowIPC() in workflow.ipc.ts
// registers the execution control channels. Both are tested here.
// ---------------------------------------------------------------------------

describe('workflow:pause', () => {
  it('returns success: false when no runner is active', async () => {
    const result = await invoke('workflow:pause')
    expect(result).toMatchObject({ success: false, error: expect.stringContaining('No workflow') })
  })
})

describe('workflow:resume', () => {
  it('returns success: false when no runner is paused', async () => {
    const result = await invoke('workflow:resume')
    expect(result).toMatchObject({ success: false, error: expect.stringContaining('No workflow') })
  })
})

describe('workflow:stop', () => {
  it('returns success: false when no runner is active', async () => {
    const result = await invoke('workflow:stop')
    expect(result).toMatchObject({ success: false, error: expect.stringContaining('No workflow') })
  })
})

describe('workflow:step-over', () => {
  it('returns success: false when no runner is active', async () => {
    const result = await invoke('workflow:step-over')
    expect(result).toMatchObject({ success: false, error: expect.stringContaining('No workflow') })
  })
})

describe('workflow:execute', () => {
  it('throws when no BrowserWindow is available', async () => {
    const { BrowserWindow } = await import('electron')
    vi.mocked(BrowserWindow.getFocusedWindow).mockReturnValueOnce(null as unknown as Electron.BrowserWindow)
    vi.mocked(BrowserWindow.getAllWindows).mockReturnValueOnce([])

    await expect(invoke('workflow:execute', 'wf-test-1')).rejects.toThrow(
      /No browser window available/,
    )
  })

  it('throws when the workflow is not found in the DB', async () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce(null)

    await expect(invoke('workflow:execute', 'wf-missing')).rejects.toThrow(
      /Workflow not found/,
    )

    expect(workflowsRepo.getWorkflowById).toHaveBeenCalledWith('wf-missing')
  })

  it('returns { success: true } immediately when a workflow is found', async () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce(baseWorkflow)

    const result = await invoke('workflow:execute', 'wf-test-1')

    expect(result).toEqual({ success: true })
  })
})

describe('workflow:test-node', () => {
  it('returns error when the workflow is not found', async () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce(null)

    const result = await invoke('workflow:test-node', 'wf-missing', 'node-1')

    expect(result).toMatchObject({ output: null, error: 'Workflow not found' })
  })

  it('returns error when the node id is not in the workflow', async () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce({
      ...baseWorkflow,
      nodes: [
        {
          id: 'node-other',
          type: 'manual-trigger',
          category: 'trigger',
          label: 'Start',
          description: '',
          config: {},
          position: { x: 0, y: 0 },
          collapsed: false,
          disabled: false,
          breakpoint: false,
        },
      ],
    })

    const result = await invoke('workflow:test-node', 'wf-test-1', 'node-missing')

    expect(result).toMatchObject({ output: null, error: 'Node not found' })
  })

  it('executes the node and returns output on success', async () => {
    const node = {
      id: 'node-1',
      type: 'manual-trigger',
      category: 'trigger' as const,
      label: 'Start',
      description: '',
      config: {},
      position: { x: 0, y: 0 },
      collapsed: false,
      disabled: false,
      breakpoint: false,
    }
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce({
      ...baseWorkflow,
      nodes: [node],
    })

    const result = await invoke('workflow:test-node', 'wf-test-1', 'node-1')

    expect(result).toMatchObject({ output: { result: 'ok' }, error: null })
    expect(typeof (result as { duration: number }).duration).toBe('number')
  })
})

// ---------------------------------------------------------------------------
// Handlers from index.ts / setupAllIPC()
//
// These are registered by setupAllIPC(), which lives in index.ts. Because
// that function also sets up dozens of unrelated handlers (pages, tiles,
// settings, etc.) and depends on ipcMain being global, we test the
// *logical contract* of those handlers via the same capture mechanism,
// but we call setupAllIPC() in a separate describe block to avoid
// re-registering the workflow:execute family from workflow.ipc.ts (which
// registerWorkflowIPC() already covered above).
// ---------------------------------------------------------------------------

describe('workflow CRUD IPC handlers (from setupAllIPC)', () => {
  beforeEach(async () => {
    handlers.clear()
    vi.clearAllMocks()

    // Import and call setupAllIPC to populate the handler map
    const { setupAllIPC } = await import('./index')
    setupAllIPC()
  })

  it('workflows:get-all returns the list from the repo', () => {
    vi.mocked(workflowsRepo.getAllWorkflows).mockReturnValueOnce([baseWorkflow])

    const result = invoke('workflows:get-all')

    expect(result).toEqual([baseWorkflow])
    expect(workflowsRepo.getAllWorkflows).toHaveBeenCalledOnce()
  })

  it('workflows:get-by-id delegates to getWorkflowById and returns the workflow', () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce(baseWorkflow)

    const result = invoke('workflows:get-by-id', 'wf-test-1')

    expect(result).toEqual(baseWorkflow)
    expect(workflowsRepo.getWorkflowById).toHaveBeenCalledWith('wf-test-1')
  })

  it('workflows:get-by-id returns null for an unknown id', () => {
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce(null)

    const result = invoke('workflows:get-by-id', 'wf-unknown')

    expect(result).toBeNull()
  })

  it('workflows:create calls createWorkflow with the provided workflow', () => {
    invoke('workflows:create', baseWorkflow)

    expect(workflowsRepo.createWorkflow).toHaveBeenCalledWith(baseWorkflow)
  })

  it('workflows:update calls updateWorkflow with id and partial updates', () => {
    invoke('workflows:update', 'wf-test-1', { name: 'Updated Name' })

    expect(workflowsRepo.updateWorkflow).toHaveBeenCalledWith('wf-test-1', { name: 'Updated Name' })
  })

  it('workflows:delete calls deleteWorkflow with the given id', () => {
    invoke('workflows:delete', 'wf-test-1')

    expect(workflowsRepo.deleteWorkflow).toHaveBeenCalledWith('wf-test-1')
  })

  it('workflows:get-versions delegates to getVersionSummaries', () => {
    const versions = [
      {
        id: 'ver-1',
        workflowId: 'wf-test-1',
        versionNumber: 1,
        savedAt: '2026-01-01T00:00:00.000Z',
        description: 'Initial',
        nodeCount: 0,
        edgeCount: 0,
        variableCount: 0,
      },
    ]
    vi.mocked(workflowVersionsRepo.getVersionSummaries).mockReturnValueOnce(versions)

    const result = invoke('workflows:get-versions', 'wf-test-1', 10)

    expect(result).toEqual(versions)
    expect(workflowVersionsRepo.getVersionSummaries).toHaveBeenCalledWith('wf-test-1', 10)
  })

  it('workflows:restore-version returns null when restoreVersion returns false', () => {
    vi.mocked(workflowVersionsRepo.restoreVersion).mockReturnValueOnce(false)

    const result = invoke('workflows:restore-version', 'wf-test-1', 'ver-old')

    expect(result).toBeNull()
    expect(workflowVersionsRepo.restoreVersion).toHaveBeenCalledWith('wf-test-1', 'ver-old')
  })

  it('workflows:restore-version fetches and returns the updated workflow on success', () => {
    vi.mocked(workflowVersionsRepo.restoreVersion).mockReturnValueOnce(true)
    vi.mocked(workflowsRepo.getWorkflowById).mockReturnValueOnce({
      ...baseWorkflow,
      name: 'Restored Workflow',
    })

    const result = invoke('workflows:restore-version', 'wf-test-1', 'ver-1')

    expect(result).toMatchObject({ id: 'wf-test-1', name: 'Restored Workflow' })
    expect(workflowsRepo.getWorkflowById).toHaveBeenCalledWith('wf-test-1')
  })
})

describe('workflows:import-file', () => {
  const importing = async (content: unknown) => {
    const folder = await mkdtemp(join(tmpdir(), 'frostdeck-import-'))
    picked.path = join(folder, 'in.json')
    await writeFile(picked.path, JSON.stringify(content))
    try {
      return await invoke('workflows:import-file')
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  }
  const node = { id: 'a', type: 'http-request', config: { token: '{{SECRET:API_KEY}}' }, position: { x: 0, y: 0 } }

  it('turns the names of the secrets back into {{secrets.NAME}}', async () => {
    const result = await importing({ version: '1.0.0', workflow: { ...baseWorkflow, nodes: [node] } })
    expect(result).toMatchObject({ success: true, placeholders: ['API_KEY'] })
    const saved = vi.mocked(workflowsRepo.createWorkflow).mock.calls[0][0]
    expect(saved.nodes[0].config.token).toBe('{{secrets.API_KEY}}')
    expect(saved).toMatchObject({ runCount: 0 })
  })

  it.each([[{ hello: 1 }], [[]], [null], [{ workflow: { name: 'x', nodes: 'no' } }]])('refuses %j, which is no workflow', async (content) => {
    expect(await importing(content)).toMatchObject({ success: false, error: expect.stringContaining('not a FrostDeck workflow') })
    expect(workflowsRepo.createWorkflow).not.toHaveBeenCalled()
  })
})
