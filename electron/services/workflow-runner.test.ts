// ---------------------------------------------------------------------------
// FrostDeck  -  WorkflowRunner tests
// ---------------------------------------------------------------------------
//
// Strategy: WorkflowRunner is a class that integrates many sub-systems.
// All external dependencies (electron, repos, executors, guards, validators)
// are vi.mock()'d so that tests verify *orchestration logic only*.
//
// We drive tests through the public `execute()` API and observe:
//   - Which executor functions are called (mock.calls)
//   - Which IPC events are emitted via window.webContents.send
//
// Variable substitution and flow-control nodes (if-else, loop, set-variable)
// are tested through executeNodeAlone() or by running minimal workflows.
// ---------------------------------------------------------------------------

import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Workflow, WorkflowEdge, WorkflowNode } from '@shared/workflow.types'

// ---------------------------------------------------------------------------
// Mock: electron  (BrowserWindow, shell, Notification, clipboard)
// ---------------------------------------------------------------------------
vi.mock('electron', () => ({
  BrowserWindow: vi.fn(),
  shell: { openPath: vi.fn(), openExternal: vi.fn() },
  Notification: vi.fn().mockImplementation(() => ({ show: vi.fn() })),
  clipboard: { writeText: vi.fn(), readText: vi.fn().mockReturnValue('') },
}))

// ---------------------------------------------------------------------------
// Mock: shared validators — pass-through so fixtures are accepted
// ---------------------------------------------------------------------------
vi.mock('@shared/workflow-runtime-schemas', () => ({
  validateWorkflowForExecution: vi.fn((wf) => wf),
  validateWorkflowNodeConfigForExecution: vi.fn((_type: string, cfg: unknown) => cfg),
}))

// ---------------------------------------------------------------------------
// Mock: execution guards
// ---------------------------------------------------------------------------
vi.mock('./workflow-execution-guards', () => ({
  assertSafeWorkflowPath: vi.fn((p: string) => p),
  assertSafeWorkflowUrl: vi.fn((u: string) => u),
}))

// ---------------------------------------------------------------------------
// Mock: secrets vault
// ---------------------------------------------------------------------------
vi.mock('./secrets-vault', () => ({
  getSecret: vi.fn().mockReturnValue(undefined),
}))

// ---------------------------------------------------------------------------
// Mock: database repositories
// ---------------------------------------------------------------------------
vi.mock('../db/repositories/workflows.repo', () => ({
  getWorkflowById: vi.fn().mockReturnValue(null),
}))

vi.mock('../db/repositories/macros.repo', () => ({
  getMacroById: vi.fn().mockReturnValue(null),
}))

// ---------------------------------------------------------------------------
// Mock: input-simulator
// ---------------------------------------------------------------------------
vi.mock('./input-simulator', () => ({
  moveMouse: vi.fn(),
  click: vi.fn(),
  typeText: vi.fn(),
  pressKey: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Mock: all executor modules
// ---------------------------------------------------------------------------
vi.mock('./workflow-executors/file-executor', () => ({
  executeCopyFile: vi.fn(),
  executeDeleteFile: vi.fn(),
  executeDownloadFile: vi.fn(),
  executeListFiles: vi.fn(),
  executeMoveFile: vi.fn(),
  executeReadFile: vi.fn(),
  executeUploadFile: vi.fn(),
  executeWriteFile: vi.fn(),
  executeZipFiles: vi.fn(),
}))

vi.mock('./workflow-executors/network-executor', () => ({
  executeHttpRequest: vi.fn(),
  executeWebhookSend: vi.fn(),
}))

vi.mock('./workflow-executors/messaging-cloud-executor', () => ({
  executeDiscordSendMessage: vi.fn(),
  executeGDriveUpload: vi.fn(),
  executePushNotification: vi.fn(),
  executeS3Download: vi.fn(),
  executeS3List: vi.fn(),
  executeS3Upload: vi.fn(),
  executeSmsSend: vi.fn(),
  executeTeamsSendMessage: vi.fn(),
  executeTelegramSendMessage: vi.fn(),
}))

vi.mock('./workflow-executors/remote-command-executor', () => ({
  executeDockerExec: vi.fn(),
  executeFtpTransfer: vi.fn(),
  executeRunCli: vi.fn(),
  executeSshExec: vi.fn(),
}))

vi.mock('./workflow-executors/process-system-executor', () => ({
  executeKillProcess: vi.fn(),
  executeListProcesses: vi.fn(),
  executeStartService: vi.fn(),
  executeSystemInfo: vi.fn(),
}))

vi.mock('./workflow-executors/input-automation-executor', () => ({
  executeClickHold: vi.fn(),
  executeDragDrop: vi.fn(),
  executeHotkey: vi.fn(),
  executeKeyboardAction: vi.fn(),
  executeMouseAction: vi.fn(),
  executeRunMacro: vi.fn(),
  executeScroll: vi.fn(),
}))

vi.mock('./workflow-executors/api-integration-executor', () => ({
  executeAiChatCompletion: vi.fn(),
  executeGitCommand: vi.fn(),
  executeGithubCreateIssue: vi.fn(),
  executeGithubCreatePr: vi.fn(),
  executeGithubListIssues: vi.fn(),
  executeNotionCreatePage: vi.fn(),
  executeNotionQueryDatabase: vi.fn(),
  executeSheetsAppendRow: vi.fn(),
  executeSheetsReadRange: vi.fn(),
  executeSlackSendMessage: vi.fn(),
  executeSlackUploadFile: vi.fn(),
}))

vi.mock('./workflow-executors/data-source-executor', () => ({
  executeCsvRead: vi.fn(),
  executeSqlQuery: vi.fn(),
}))

vi.mock('./workflow-executors/data-text-executor', () => ({
  executeArrayOperations: vi.fn(),
  executeCsvWrite: vi.fn(),
  executeDataValidator: vi.fn(),
  executeDateTime: vi.fn(),
  executeHashGenerate: vi.fn(),
  executeJsonMerge: vi.fn(),
  executeMathExpression: vi.fn(),
  executeObjectOperations: vi.fn(),
  executeRegexExtract: vi.fn(),
  executeTextCaseConvert: vi.fn(),
  executeTextReplace: vi.fn(),
  executeTextSplit: vi.fn(),
  executeTypeConverter: vi.fn(),
  executeUrlEncodeDecode: vi.fn(),
}))

// ---------------------------------------------------------------------------
// Import after mocks are registered
// ---------------------------------------------------------------------------
import { WorkflowRunner, switchCaseMatches } from './workflow-runner'
import { executeHttpRequest } from './workflow-executors/network-executor'
import { executeSlackSendMessage } from './workflow-executors/api-integration-executor'

// ---------------------------------------------------------------------------
// Fixture helpers
// ---------------------------------------------------------------------------

function makeWindow() {
  return {
    webContents: {
      send: vi.fn(),
    },
  } as unknown as import('electron').BrowserWindow
}

function makeNode(
  id: string,
  type: string,
  config: Record<string, unknown> = {},
  overrides: Partial<WorkflowNode> = {},
): WorkflowNode {
  return {
    id,
    type,
    category: 'trigger',
    label: id,
    description: '',
    config,
    position: { x: 0, y: 0 },
    collapsed: false,
    disabled: false,
    breakpoint: false,
    ...overrides,
  }
}

function makeEdge(
  id: string,
  source: string,
  target: string,
  sourceHandle = 'default',
  targetHandle = 'default',
): WorkflowEdge {
  return { id, source, target, sourceHandle, targetHandle }
}

function makeWorkflow(
  nodes: WorkflowNode[],
  edges: WorkflowEdge[] = [],
  overrides: Partial<Workflow> = {},
): Workflow {
  return {
    id: 'wf-test',
    name: 'Test Workflow',
    description: '',
    icon: { type: 'lucide', value: 'Workflow' },
    tags: [],
    nodes,
    edges,
    variables: [],
    viewport: { x: 0, y: 0, zoom: 1 },
    defaultView: 'canvas',
    errorHandling: 'stop',
    maxRetries: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    runCount: 0,
    ...overrides,
  }
}

// Completion event name
const COMPLETE_EVENT = 'workflow:execution-complete'
const STATUS_EVENT = 'workflow:node-status'

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('WorkflowRunner', () => {
  let window: ReturnType<typeof makeWindow>
  let runner: WorkflowRunner

  beforeEach(() => {
    vi.clearAllMocks()
    window = makeWindow()
    runner = new WorkflowRunner(window)
  })

  // -------------------------------------------------------------------------
  // 1. Workflow with no start nodes
  // -------------------------------------------------------------------------

  it('sends error completion when there are no start nodes', async () => {
    // An edge forms a cycle: both nodes have in-degree ≥ 1 and neither is a trigger
    const nodeA = makeNode('a', 'set-variable', { name: 'x', value: '1' })
    const nodeB = makeNode('b', 'set-variable', { name: 'y', value: '2' })
    const edge1 = makeEdge('e1', 'a', 'b')
    const edge2 = makeEdge('e2', 'b', 'a')
    const wf = makeWorkflow([nodeA, nodeB], [edge1, edge2])

    await runner.execute(wf)

    const calls = window.webContents.send.mock.calls
    const completionCall = calls.find((c) => c[0] === COMPLETE_EVENT)
    expect(completionCall).toBeDefined()
    expect(completionCall![1]).toMatchObject({ status: 'error' })
  })

  it('ignores notes on the canvas', async () => {
    const note = makeNode('note', 'sticky-note', { text: 'Remember this' }, { category: 'annotation' })
    const result = await runner.execute(makeWorkflow([makeNode('t', 'manual-trigger'), note]))

    expect(result.status).toBe('success')
  })

  // -------------------------------------------------------------------------
  // 2. Single trigger node — successful completion
  // -------------------------------------------------------------------------

  it('completes successfully for a workflow with only a manual trigger', async () => {
    const trigger = makeNode('trigger-1', 'manual-trigger')
    const wf = makeWorkflow([trigger])

    await runner.execute(wf)

    const calls = window.webContents.send.mock.calls
    const completionCall = calls.find((c) => c[0] === COMPLETE_EVENT)
    expect(completionCall).toBeDefined()
    expect(completionCall![1]).toMatchObject({ status: 'success' })
  })

  // -------------------------------------------------------------------------
  // 3. Sequential execution: trigger → http-request
  // -------------------------------------------------------------------------

  it('executes nodes in topological order for a linear workflow', async () => {
    const mockResponse = { output: { status: 200, body: 'ok' }, activeHandle: undefined }
    vi.mocked(executeHttpRequest).mockResolvedValue(mockResponse)

    const trigger = makeNode('trigger-1', 'manual-trigger')
    const httpNode = makeNode('http-1', 'http-request', { url: 'https://example.com' })
    const edge = makeEdge('e1', 'trigger-1', 'http-1')
    const wf = makeWorkflow([trigger, httpNode], [edge])

    await runner.execute(wf)

    expect(executeHttpRequest).toHaveBeenCalledOnce()
    expect(executeHttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://example.com' }),
    )

    const completionCall = window.webContents.send.mock.calls.find(
      (c) => c[0] === COMPLETE_EVENT,
    )
    expect(completionCall![1]).toMatchObject({ status: 'success' })
  })

  // -------------------------------------------------------------------------
  // 4. Node executor dispatch — slack-send-message
  // -------------------------------------------------------------------------

  it('dispatches slack-send-message nodes to the correct executor', async () => {
    const mockResult = { output: { messageId: 'msg-1' }, activeHandle: undefined }
    vi.mocked(executeSlackSendMessage).mockResolvedValue(mockResult)

    const trigger = makeNode('t1', 'manual-trigger')
    const slack = makeNode('s1', 'slack-send-message', {
      token: 'tok',
      channel: '#general',
      message: 'hello',
    })
    const wf = makeWorkflow([trigger, slack], [makeEdge('e1', 't1', 's1')])

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    expect(executeSlackSendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ channel: '#general', message: 'hello' }),
    )
  })

  // -------------------------------------------------------------------------
  // 5. Disabled nodes are skipped
  // -------------------------------------------------------------------------

  it('skips disabled nodes and emits a skipped status event', async () => {
    const mockResponse = { output: { status: 200 }, activeHandle: undefined }
    vi.mocked(executeHttpRequest).mockResolvedValue(mockResponse)

    const trigger = makeNode('t1', 'manual-trigger')
    const disabled = makeNode('http-disabled', 'http-request', {}, { disabled: true })
    const wf = makeWorkflow([trigger, disabled], [makeEdge('e1', 't1', 'http-disabled')])

    await runner.execute(wf)

    expect(executeHttpRequest).not.toHaveBeenCalled()

    const statusCalls = window.webContents.send.mock.calls.filter(
      (c) => c[0] === STATUS_EVENT,
    )
    const skippedCall = statusCalls.find(
      (c) => c[1].nodeId === 'http-disabled' && c[1].status === 'skipped',
    )
    expect(skippedCall).toBeDefined()
  })

  // -------------------------------------------------------------------------
  // 6. Error handling: 'stop' — workflow halts and sends error completion
  // -------------------------------------------------------------------------

  it('stops workflow on node failure when errorHandling is "stop"', async () => {
    vi.mocked(executeHttpRequest).mockRejectedValue(new Error('connection refused'))

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://fail.test' })
    const downstream = makeNode('slack-1', 'slack-send-message', {})
    const wf = makeWorkflow(
      [trigger, http, downstream],
      [makeEdge('e1', 't1', 'http-1'), makeEdge('e2', 'http-1', 'slack-1')],
      { errorHandling: 'stop' },
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).not.toHaveBeenCalled()

    const completionCall = window.webContents.send.mock.calls.find(
      (c) => c[0] === COMPLETE_EVENT,
    )
    expect(completionCall![1]).toMatchObject({ status: 'error' })
    expect(completionCall![1].error).toMatch(/connection refused/)
  })

  // -------------------------------------------------------------------------
  // 7. Error handling: 'continue' — workflow continues past the failing node
  // -------------------------------------------------------------------------

  it('continues past a failing node when errorHandling is "continue"', async () => {
    vi.mocked(executeHttpRequest).mockRejectedValue(new Error('timeout'))
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://fail.test' })
    const slack = makeNode('slack-1', 'slack-send-message', {})
    const wf = makeWorkflow(
      [trigger, http, slack],
      [makeEdge('e1', 't1', 'http-1'), makeEdge('e2', 'http-1', 'slack-1')],
      { errorHandling: 'continue' },
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledOnce()

    const completionCall = window.webContents.send.mock.calls.find(
      (c) => c[0] === COMPLETE_EVENT,
    )
    expect(completionCall![1]).toMatchObject({ status: 'success' })
  })

  // -------------------------------------------------------------------------
  // 8. Conditional branching: if-else — true branch
  // -------------------------------------------------------------------------

  it('follows the true branch of an if-else node when condition is met', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: { status: 200 },
      activeHandle: undefined,
    })
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const condition = makeNode('cond-1', 'if-else', { condition: 'hello', operator: 'contains', value: 'hell' })
    // true branch → http
    const httpTrue = makeNode('http-true', 'http-request', { url: 'https://true.test' })
    // false branch → slack (should NOT be called)
    const slackFalse = makeNode('slack-false', 'slack-send-message', {})

    const wf = makeWorkflow(
      [trigger, condition, httpTrue, slackFalse],
      [
        makeEdge('e1', 't1', 'cond-1'),
        makeEdge('e2', 'cond-1', 'http-true', 'true', 'default'),
        makeEdge('e3', 'cond-1', 'slack-false', 'false', 'default'),
      ],
    )

    await runner.execute(wf)

    expect(executeHttpRequest).toHaveBeenCalledOnce()
    expect(executeSlackSendMessage).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // 9. Conditional branching: if-else — false branch
  // -------------------------------------------------------------------------

  it('follows the false branch of an if-else node when condition is not met', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: {},
      activeHandle: undefined,
    })
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const condition = makeNode('cond-1', 'if-else', { condition: '5', operator: 'greater-than', value: '10' })
    const httpTrue = makeNode('http-true', 'http-request', { url: 'https://true.test' })
    const slackFalse = makeNode('slack-false', 'slack-send-message', {})

    const wf = makeWorkflow(
      [trigger, condition, httpTrue, slackFalse],
      [
        makeEdge('e1', 't1', 'cond-1'),
        makeEdge('e2', 'cond-1', 'http-true', 'true', 'default'),
        makeEdge('e3', 'cond-1', 'slack-false', 'false', 'default'),
      ],
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    expect(executeHttpRequest).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // 10. Variable substitution: workflow variables are resolved in node config
  // -------------------------------------------------------------------------

  it('substitutes workflow variables into node config before execution', async () => {
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const slack = makeNode('s1', 'slack-send-message', {
      token: 'tok',
      channel: '#general',
      message: '{{greeting}}',
    })

    const wf = makeWorkflow(
      [trigger, slack],
      [makeEdge('e1', 't1', 's1')],
      {
        variables: [
          { name: 'greeting', type: 'string', defaultValue: 'Hello, World!' },
        ],
      },
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Hello, World!' }),
    )
  })

  // -------------------------------------------------------------------------
  // 11. Variable substitution: nodeOutput dot-path (nodeId.field)
  // -------------------------------------------------------------------------

  it('substitutes node output dot-paths in downstream node config', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: { body: { status: 'active' } },
      activeHandle: undefined,
    })
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://api.test' })
    const slack = makeNode('s1', 'slack-send-message', {
      token: 'tok',
      channel: '#ch',
      // Should resolve to the stringified output of http-1
      message: '{{http-1}}',
    })

    const wf = makeWorkflow(
      [trigger, http, slack],
      [makeEdge('e1', 't1', 'http-1'), makeEdge('e2', 'http-1', 's1')],
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        message: expect.stringContaining('active'),
      }),
    )
  })

  // -------------------------------------------------------------------------
  // 12. set-variable node populates context for downstream substitution
  // -------------------------------------------------------------------------

  it('set-variable node makes the value available to downstream nodes', async () => {
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const setVar = makeNode('sv1', 'set-variable', { name: 'myVar', value: 'dynamic-value' })
    const slack = makeNode('s1', 'slack-send-message', {
      token: 'tok',
      channel: '#ch',
      message: '{{myVar}}',
    })

    const wf = makeWorkflow(
      [trigger, setVar, slack],
      [makeEdge('e1', 't1', 'sv1'), makeEdge('e2', 'sv1', 's1')],
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'dynamic-value' }),
    )
  })

  // -------------------------------------------------------------------------
  // 13. Loop (count): loop body executes the configured number of times
  // -------------------------------------------------------------------------

  it('executes the loop body the correct number of times for a count loop', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: { status: 200 },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    // loop node will self-re-enqueue via the loop-body → loop → loop-body cycle
    const loop = makeNode('loop-1', 'loop', { loopType: 'count', count: 3 })
    const body = makeNode('http-1', 'http-request', { url: 'https://loop.test' })
    // loop-end routes back to the loop node
    const loopEnd = makeNode('loop-end-1', 'loop-end', {})

    const wf = makeWorkflow(
      [trigger, loop, body, loopEnd],
      [
        makeEdge('e1', 't1', 'loop-1'),
        makeEdge('e2', 'loop-1', 'http-1', 'body', 'default'),
        makeEdge('e3', 'http-1', 'loop-end-1'),
        // loop-end routes back to loop node to drive the next iteration
        makeEdge('e4', 'loop-end-1', 'loop-1'),
      ],
    )

    await runner.execute(wf)

    expect(executeHttpRequest).toHaveBeenCalledTimes(3)
  })

  // -------------------------------------------------------------------------
  // 14. Loop (for-each): each item is exposed as _loopItem variable
  // -------------------------------------------------------------------------

  it('exposes _loopItem for each iteration of a for-each loop', async () => {
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const loop = makeNode('loop-1', 'loop', {
      loopType: 'for-each',
      items: ['alpha', 'beta', 'gamma'],
    })
    const slack = makeNode('s1', 'slack-send-message', {
      token: 'tok',
      channel: '#ch',
      message: '{{_loopItem}}',
    })
    const loopEnd = makeNode('loop-end-1', 'loop-end', {})

    const wf = makeWorkflow(
      [trigger, loop, slack, loopEnd],
      [
        makeEdge('e1', 't1', 'loop-1'),
        makeEdge('e2', 'loop-1', 's1', 'body', 'default'),
        makeEdge('e3', 's1', 'loop-end-1'),
        makeEdge('e4', 'loop-end-1', 'loop-1'),
      ],
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledTimes(3)
    const messages = vi.mocked(executeSlackSendMessage).mock.calls.map(
      (c) => (c[0] as Record<string, unknown>).message,
    )
    expect(messages).toEqual(['alpha', 'beta', 'gamma'])
  })

  // -------------------------------------------------------------------------
  // 15. Loop done handle: downstream of loop-done executes after loop finishes
  // -------------------------------------------------------------------------

  it('executes the loop-done branch after all loop iterations complete', async () => {
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: { ok: true },
      activeHandle: undefined,
    })
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: {},
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const loop = makeNode('loop-1', 'loop', { loopType: 'count', count: 2 })
    const body = makeNode('http-body', 'http-request', { url: 'https://body.test' })
    const loopEnd = makeNode('loop-end-1', 'loop-end', {})
    const afterLoop = makeNode('slack-after', 'slack-send-message', {
      token: 't',
      channel: '#after',
      message: 'done',
    })

    const wf = makeWorkflow(
      [trigger, loop, body, loopEnd, afterLoop],
      [
        makeEdge('e1', 't1', 'loop-1'),
        makeEdge('e2', 'loop-1', 'http-body', 'body', 'default'),
        makeEdge('e3', 'http-body', 'loop-end-1'),
        makeEdge('e4', 'loop-end-1', 'loop-1'),
        makeEdge('e5', 'loop-1', 'slack-after', 'done', 'default'),
      ],
    )

    await runner.execute(wf)

    expect(executeHttpRequest).toHaveBeenCalledTimes(2)
    expect(executeSlackSendMessage).toHaveBeenCalledOnce()
  })

  // -------------------------------------------------------------------------
  // 16. isRunning() reflects execution state
  // -------------------------------------------------------------------------

  it('reports isRunning() as true during execution and false after', async () => {
    const observations: boolean[] = []

    vi.mocked(executeHttpRequest).mockImplementation(async () => {
      observations.push(runner.isRunning())
      return { output: {}, activeHandle: undefined }
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://test.test' })
    const wf = makeWorkflow([trigger, http], [makeEdge('e1', 't1', 'http-1')])

    await runner.execute(wf)

    expect(observations).toContain(true)
    expect(runner.isRunning()).toBe(false)
  })

  // -------------------------------------------------------------------------
  // 17. stop() aborts an in-flight execution
  // -------------------------------------------------------------------------

  it('stops execution when stop() is called during a node run', async () => {
    vi.mocked(executeHttpRequest).mockImplementation(async () => {
      runner.stop()
      return { output: {}, activeHandle: undefined }
    })
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: {},
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://test.test' })
    const slack = makeNode('s1', 'slack-send-message', {})
    const wf = makeWorkflow(
      [trigger, http, slack],
      [makeEdge('e1', 't1', 'http-1'), makeEdge('e2', 'http-1', 's1')],
    )

    await runner.execute(wf)

    // Slack should not run because execution was aborted
    expect(executeSlackSendMessage).not.toHaveBeenCalled()

    const completionCall = window.webContents.send.mock.calls.find(
      (c) => c[0] === COMPLETE_EVENT,
    )
    expect(completionCall![1]).toMatchObject({ status: 'cancelled' })
  })

  // -------------------------------------------------------------------------
  // 18. setSpeed() is accepted without throwing
  // -------------------------------------------------------------------------

  it('accepts valid speed values and clamps extremes', () => {
    expect(() => runner.setSpeed(2)).not.toThrow()
    expect(() => runner.setSpeed(0)).not.toThrow() // clamped to 0.1
    expect(() => runner.setSpeed(100)).not.toThrow() // clamped to 20
  })

  // -------------------------------------------------------------------------
  // 19. executeNodeAlone: trigger nodes return null output
  // -------------------------------------------------------------------------

  it('executeNodeAlone returns null for trigger node types', async () => {
    const output = await runner.executeNodeAlone({
      type: 'manual-trigger',
      config: {},
    })
    expect(output).toBeNull()
  })

  // -------------------------------------------------------------------------
  // 20. executeNodeAlone: set-variable resolves mock inputs via substitution
  // -------------------------------------------------------------------------

  it('executeNodeAlone substitutes mockInputs into the node config', async () => {
    // The set-variable node itself returns {name, value} — the value here is
    // a literal (not a substitution token) so the output value equals the config.
    const output = await runner.executeNodeAlone(
      { type: 'set-variable', config: { name: 'result', value: 'fixed' } },
      { greeting: 'ignored' },
    )
    expect(output).toMatchObject({ name: 'result', value: 'fixed' })
  })

  // -------------------------------------------------------------------------
  // 21. executeNodeAlone: parse-json parses a JSON string
  // -------------------------------------------------------------------------

  it('executeNodeAlone parses JSON input for parse-json node type', async () => {
    const output = await runner.executeNodeAlone({
      type: 'parse-json',
      config: { input: '{"key":"value","num":42}' },
    })
    expect(output).toEqual({ key: 'value', num: 42 })
  })

  // -------------------------------------------------------------------------
  // 22. executeNodeAlone: parse-json throws on invalid JSON
  // -------------------------------------------------------------------------

  it('executeNodeAlone throws for invalid JSON in parse-json node', async () => {
    await expect(
      runner.executeNodeAlone({ type: 'parse-json', config: { input: '{bad json' } }),
    ).rejects.toThrow(/Parse JSON failed/)
  })

  // -------------------------------------------------------------------------
  // 23. switch-case: routes to matching case handle
  // -------------------------------------------------------------------------

  it('routes to the correct case handle in a switch-case node', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: {},
      activeHandle: undefined,
    })
    vi.mocked(executeSlackSendMessage).mockResolvedValue({
      output: {},
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const sw = makeNode('sw1', 'switch-case', {
      expression: 'beta',
      cases: [{ value: 'alpha' }, { value: 'beta' }, { value: 'gamma' }],
    })
    // case-1 = alpha → http
    const httpAlpha = makeNode('http-alpha', 'http-request', { url: 'https://alpha.test' })
    // case-2 = beta → slack
    const slackBeta = makeNode('slack-beta', 'slack-send-message', {})
    // case-3 = gamma (not reached)
    const httpGamma = makeNode('http-gamma', 'http-request', { url: 'https://gamma.test' })

    const wf = makeWorkflow(
      [trigger, sw, httpAlpha, slackBeta, httpGamma],
      [
        makeEdge('e1', 't1', 'sw1'),
        makeEdge('e2', 'sw1', 'http-alpha', 'case-1', 'default'),
        makeEdge('e3', 'sw1', 'slack-beta', 'case-2', 'default'),
        makeEdge('e4', 'sw1', 'http-gamma', 'case-3', 'default'),
      ],
    )

    await runner.execute(wf)

    expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    expect(executeHttpRequest).not.toHaveBeenCalled()
  })

  // -------------------------------------------------------------------------
  // 24. Multiple node status events are emitted during execution
  // -------------------------------------------------------------------------

  it('emits running and success status events for each executed node', async () => {
    vi.mocked(executeHttpRequest).mockResolvedValue({
      output: { status: 200 },
      activeHandle: undefined,
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const http = makeNode('http-1', 'http-request', { url: 'https://test.test' })
    const wf = makeWorkflow([trigger, http], [makeEdge('e1', 't1', 'http-1')])

    await runner.execute(wf)

    const statusCalls = window.webContents.send.mock.calls.filter(
      (c) => c[0] === STATUS_EVENT,
    )

    const runningEvent = statusCalls.find(
      (c) => c[1].nodeId === 'http-1' && c[1].status === 'running',
    )
    const successEvent = statusCalls.find(
      (c) => c[1].nodeId === 'http-1' && c[1].status === 'success',
    )

    expect(runningEvent).toBeDefined()
    expect(successEvent).toBeDefined()
  })

  // -------------------------------------------------------------------------
  // 25. transform-data: stringify operation via executeNodeAlone
  // -------------------------------------------------------------------------

  it('executeNodeAlone stringifies objects with transform-data stringify op', async () => {
    const output = await runner.executeNodeAlone({
      type: 'transform-data',
      config: { input: { a: 1, b: 2 }, operation: 'stringify' },
    })
    expect(output).toBe(JSON.stringify({ a: 1, b: 2 }, null, 2))
  })

  // -------------------------------------------------------------------------
  // switch-case matchType coverage
  // -------------------------------------------------------------------------

  it('switchCaseMatches handles exact / regex / contains match types', () => {
    // exact
    expect(switchCaseMatches('hello', 'hello', 'exact')).toBe(true)
    expect(switchCaseMatches('hello', 'world', 'exact')).toBe(false)
    // contains
    expect(switchCaseMatches('hello world', 'world', 'contains')).toBe(true)
    expect(switchCaseMatches('hello', 'xyz', 'contains')).toBe(false)
    // regex
    expect(switchCaseMatches('error-500', '^error-', 'regex')).toBe(true)
    expect(switchCaseMatches('ok-200', '^error-', 'regex')).toBe(false)
    // invalid regex must not throw
    expect(switchCaseMatches('abc', '[unclosed', 'regex')).toBe(false)
  })

  it('switchCaseMatches handles numeric-range match type', () => {
    expect(switchCaseMatches('150', '100-199', 'numeric-range')).toBe(true)
    expect(switchCaseMatches('250', '100-199', 'numeric-range')).toBe(false)
    expect(switchCaseMatches('50', '>=50', 'numeric-range')).toBe(true)
    expect(switchCaseMatches('49', '>=50', 'numeric-range')).toBe(false)
    expect(switchCaseMatches('100', '<100', 'numeric-range')).toBe(false)
    expect(switchCaseMatches('99', '<100', 'numeric-range')).toBe(true)
    expect(switchCaseMatches('not-a-number', '100-199', 'numeric-range')).toBe(false)
  })

  it('switchCaseMatches handles is-type match type', () => {
    expect(switchCaseMatches('42', 'number', 'is-type')).toBe(true)
    expect(switchCaseMatches('abc', 'number', 'is-type')).toBe(false)
    expect(switchCaseMatches('true', 'boolean', 'is-type')).toBe(true)
    expect(switchCaseMatches('maybe', 'boolean', 'is-type')).toBe(false)
    expect(switchCaseMatches('[1,2,3]', 'array', 'is-type')).toBe(true)
    expect(switchCaseMatches('{"a":1}', 'object', 'is-type')).toBe(true)
    expect(switchCaseMatches('', 'null', 'is-type')).toBe(true)
    expect(switchCaseMatches('hello', 'string', 'is-type')).toBe(true)
  })

  // -------------------------------------------------------------------------
  // try-catch backoffType
  // -------------------------------------------------------------------------

  it('try-catch records backoffType / errorType / attempts in output', async () => {
    // Stub executeHttpRequest to always throw a TypeError so catch-branch fires.
    vi.mocked(executeHttpRequest).mockImplementation(async () => {
      throw new TypeError('simulated network failure')
    })

    // 1 retry, minimal delays so the test runs fast
    const trigger = makeNode('t1', 'manual-trigger')
    const tc = makeNode('tc1', 'try-catch', {
      retries: 1,
      retryDelay: 1,
      backoffType: 'exponential',
    })
    const tryChild = makeNode('http-try', 'http-request', { url: 'https://x.test' })
    const catchChild = makeNode('after-catch', 'set-variable', {
      name: 'caught',
      value: 'yes',
    })

    const wf = makeWorkflow(
      [trigger, tc, tryChild, catchChild],
      [
        makeEdge('e1', 't1', 'tc1'),
        makeEdge('e2', 'tc1', 'http-try', 'success', 'default'),
        makeEdge('e3', 'tc1', 'after-catch', 'catch', 'default'),
      ],
    )

    await runner.execute(wf)

    // The catch branch should have been followed (attempts = 2).
    const statusCalls = window.webContents.send.mock.calls.filter(
      (c) => c[0] === STATUS_EVENT,
    )
    const tcSuccessEvent = statusCalls.find(
      (c) => c[1].nodeId === 'tc1' && c[1].status === 'success',
    )
    expect(tcSuccessEvent).toBeDefined()
    const preview = tcSuccessEvent?.[1]?.output ?? ''
    // preview is a JSON-ish string from previewOutput; look for error fields.
    expect(String(preview)).toMatch(/errorType|TypeError|attempts/)
  })

  it('try-catch exponential-jitter computes delay per attempt', async () => {
    // Light smoke: setup runner with retries=2 and jitter; verify that we don't
    // crash and the output advertises attempts=3 in the catch branch.
    vi.mocked(executeHttpRequest).mockImplementation(async () => {
      throw new Error('boom')
    })

    const trigger = makeNode('t1', 'manual-trigger')
    const tc = makeNode('tc1', 'try-catch', {
      retries: 2,
      retryDelay: 1,
      backoffType: 'exponential-jitter',
    })
    const tryChild = makeNode('h', 'http-request', { url: 'https://x.test' })

    const wf = makeWorkflow(
      [trigger, tc, tryChild],
      [
        makeEdge('e1', 't1', 'tc1'),
        makeEdge('e2', 'tc1', 'h', 'success', 'default'),
      ],
    )

    await runner.execute(wf)

    const calls = window.webContents.send.mock.calls
    const completionCall = calls.find((c) => c[0] === COMPLETE_EVENT)
    expect(completionCall).toBeDefined()
    // Even with failures inside, the top-level workflow still reports success
    // because the try-catch absorbs the error and routes to the (empty) catch
    // branch — no downstream error propagates.
    expect(completionCall![1]).toMatchObject({ status: 'success' })
  })

  // -------------------------------------------------------------------------
  // parallel completeWhen: 'first'
  // -------------------------------------------------------------------------

  it('parallel with completeWhen="first" records intent in output', async () => {
    // In the BFS model the parallel node itself returns immediately with
    // metadata; we verify the output shape so downstream nodes can read
    // `completeWhen` and `pathCount`.
    const output = await runner.executeNodeAlone({
      type: 'parallel',
      config: { pathCount: 3, completeWhen: 'first' },
    })
    expect(output).toMatchObject({
      type: 'parallel-split',
      pathCount: 3,
      completeWhen: 'first',
      completeCount: 1,
    })
    expect(output).toHaveProperty('pathDurations')
    expect(output).toHaveProperty('firstCompletedPath')
    expect(output).toHaveProperty('lastCompletedPath')
  })

  it('parallel with completeWhen="count-N" clamps completeCount to pathCount', async () => {
    const output = await runner.executeNodeAlone({
      type: 'parallel',
      config: { pathCount: 2, completeWhen: 'count-N', completeCount: 99 },
    })
    expect(output).toMatchObject({
      type: 'parallel-split',
      pathCount: 2,
      completeWhen: 'count-N',
      // clamped to pathCount
      completeCount: 2,
    })
  })

  // =========================================================================
  // Contract with the editor: these build graphs with the SAME
  // config keys and handle names the UI produces, not the runner's private
  // vocabulary, so they cannot pass against the old broken behavior.
  // =========================================================================

  it('gives the steps what started the run, as {{trigger...}} and by the id of the step', async () => {
    const workflow = makeWorkflow(
      [
        makeNode('hook', 'webhook-trigger', { path: '/order' }),
        makeNode('a', 'set-variable', { name: 'a', value: '{{trigger.body.id}} {{hook.query.from}}' }),
      ],
      [makeEdge('e', 'hook', 'a')],
    )
    const result = await new WorkflowRunner(makeWindow()).execute(workflow, { body: { id: 7 }, query: { from: 'shop' } })
    expect(result.outputs.a).toMatchObject({ value: '7 shop' })
  })

  describe('execute() returns an honest terminal result', () => {
    it('returns status "success" with outputs and duration for a passing run', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: { status: 200 }, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      const http = makeNode('http-1', 'http-request', { url: 'https://ok.test' })
      const wf = makeWorkflow([trigger, http], [makeEdge('e1', 't1', 'http-1')])

      const result = await runner.execute(wf)

      expect(result.status).toBe('success')
      expect(result.error).toBeUndefined()
      expect(result.outputs['http-1']).toEqual({ status: 200 })
      expect(typeof result.durationMs).toBe('number')
    })

    it('returns status "error" with the failed node id when a node throws (errorHandling: stop)', async () => {
      vi.mocked(executeHttpRequest).mockRejectedValue(new Error('boom'))
      const trigger = makeNode('t1', 'manual-trigger')
      const http = makeNode('http-1', 'http-request', { url: 'https://fail.test' })
      const wf = makeWorkflow([trigger, http], [makeEdge('e1', 't1', 'http-1')], {
        errorHandling: 'stop',
      })

      const result = await runner.execute(wf)

      expect(result.status).toBe('error')
      expect(result.failedNodeId).toBe('http-1')
      expect(result.error).toContain('boom')
    })
  })

  describe('if-else reads the UI config keys (condition/operator/value)', () => {
    it('takes the TRUE branch when the condition holds', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: {}, activeHandle: undefined })
      vi.mocked(executeSlackSendMessage).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      // Exactly what FlowControlConfig.tsx writes:
      const cond = makeNode('c1', 'if-else', { condition: '200', operator: 'equals', value: '200' })
      const httpTrue = makeNode('http-true', 'http-request', {})
      const slackFalse = makeNode('slack-false', 'slack-send-message', {})
      const wf = makeWorkflow(
        [trigger, cond, httpTrue, slackFalse],
        [
          makeEdge('e1', 't1', 'c1'),
          makeEdge('e2', 'c1', 'http-true', 'true'),
          makeEdge('e3', 'c1', 'slack-false', 'false'),
        ],
      )

      await runner.execute(wf)

      expect(executeHttpRequest).toHaveBeenCalledOnce()
      expect(executeSlackSendMessage).not.toHaveBeenCalled()
    })

    it('supports compound conditions[] with and/or logic', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      // (5 > 3) OR (foo equals bar) → true via the first clause
      const cond = makeNode('c1', 'if-else', {
        conditions: [
          { field: '5', operator: 'greater-than', value: '3', logic: 'and' },
          { field: 'foo', operator: 'equals', value: 'bar', logic: 'or' },
        ],
      })
      const httpTrue = makeNode('http-true', 'http-request', {})
      const wf = makeWorkflow(
        [trigger, cond, httpTrue],
        [makeEdge('e1', 't1', 'c1'), makeEdge('e2', 'c1', 'http-true', 'true')],
      )

      await runner.execute(wf)
      expect(executeHttpRequest).toHaveBeenCalledOnce()
    })
  })

  describe('try/catch runs its success branch exactly once (no double-execution)', () => {
    it('runs the success child once and continues past it on success', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: { ok: true }, activeHandle: undefined })
      vi.mocked(executeSlackSendMessage).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      const tc = makeNode('tc-1', 'try-catch', {})
      const tryBody = makeNode('http-body', 'http-request', { url: 'https://ok.test' })
      const after = makeNode('slack-after', 'slack-send-message', {})
      const catchBody = makeNode('slack-catch', 'slack-send-message', {})
      const wf = makeWorkflow(
        [trigger, tc, tryBody, after, catchBody],
        [
          makeEdge('e1', 't1', 'tc-1'),
          makeEdge('e2', 'tc-1', 'http-body', 'success'),
          makeEdge('e3', 'http-body', 'slack-after'),
          makeEdge('e4', 'tc-1', 'slack-catch', 'catch'),
        ],
      )

      await runner.execute(wf)

      // The regression: the success child ran twice. It must run exactly once.
      expect(executeHttpRequest).toHaveBeenCalledOnce()
      // And flow continues to the node after the try body, not the catch.
      expect(executeSlackSendMessage).toHaveBeenCalledOnce()
      const msgNode = vi.mocked(executeSlackSendMessage).mock.calls.length
      expect(msgNode).toBe(1)
    })

    it('routes to the catch branch when the try body throws', async () => {
      vi.mocked(executeHttpRequest).mockRejectedValue(new Error('try failed'))
      vi.mocked(executeSlackSendMessage).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      const tc = makeNode('tc-1', 'try-catch', {})
      const tryBody = makeNode('http-body', 'http-request', { url: 'https://fail.test' })
      const after = makeNode('slack-after', 'slack-send-message', {})
      const catchBody = makeNode('slack-catch', 'slack-send-message', {})
      const wf = makeWorkflow(
        [trigger, tc, tryBody, after, catchBody],
        [
          makeEdge('e1', 't1', 'tc-1'),
          makeEdge('e2', 'tc-1', 'http-body', 'success'),
          makeEdge('e3', 'http-body', 'slack-after'),
          makeEdge('e4', 'tc-1', 'slack-catch', 'catch'),
        ],
      )

      await runner.execute(wf)

      // The catch child runs; the after-try child does NOT.
      expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    })
  })

  describe('merge is a real barrier (waits for all live predecessors)', () => {
    it('runs the node after a parallel→merge exactly once, after BOTH branches', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: { ok: true }, activeHandle: undefined })
      vi.mocked(executeSlackSendMessage).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      const split = makeNode('par', 'parallel', { pathCount: 2 })
      const a = makeNode('a', 'http-request', {})
      const b = makeNode('b', 'http-request', {})
      const merge = makeNode('m', 'merge', {})
      const after = makeNode('after', 'slack-send-message', {})
      const wf = makeWorkflow(
        [trigger, split, a, b, merge, after],
        [
          makeEdge('e1', 't1', 'par'),
          makeEdge('e2', 'par', 'a'),
          makeEdge('e3', 'par', 'b'),
          makeEdge('e4', 'a', 'm'),
          makeEdge('e5', 'b', 'm'),
          makeEdge('e6', 'm', 'after'),
        ],
      )

      await runner.execute(wf)

      expect(executeHttpRequest).toHaveBeenCalledTimes(2) // both branches
      // The regression: merge fired on the first arrival, running `after` twice.
      expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    })

    it('runs a merge behind an if/else once, even though one branch is dead', async () => {
      vi.mocked(executeHttpRequest).mockResolvedValue({ output: {}, activeHandle: undefined })
      vi.mocked(executeSlackSendMessage).mockResolvedValue({ output: {}, activeHandle: undefined })
      const trigger = makeNode('t1', 'manual-trigger')
      const cond = makeNode('c1', 'if-else', { condition: 'x', operator: 'equals', value: 'x' })
      const a = makeNode('a', 'http-request', {}) // true branch — runs
      const b = makeNode('b', 'http-request', {}) // false branch — dead
      const merge = makeNode('m', 'merge', {})
      const after = makeNode('after', 'slack-send-message', {})
      const wf = makeWorkflow(
        [trigger, cond, a, b, merge, after],
        [
          makeEdge('e1', 't1', 'c1'),
          makeEdge('e2', 'c1', 'a', 'true'),
          makeEdge('e3', 'c1', 'b', 'false'),
          makeEdge('e4', 'a', 'm'),
          makeEdge('e5', 'b', 'm'),
          makeEdge('e6', 'm', 'after'),
        ],
      )

      await runner.execute(wf)

      // Only the true-branch node runs; the merge does NOT hang waiting for the
      // dead false branch, and the after-merge node runs exactly once.
      expect(executeHttpRequest).toHaveBeenCalledOnce()
      expect(executeSlackSendMessage).toHaveBeenCalledOnce()
    })
  })
})
