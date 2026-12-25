import { describe, expect, it } from 'vitest'
import type { Workflow } from './workflow.types'
import {
  validateWorkflowExecuteRequest,
  validateWorkflowForExecution,
  validateWorkflowNodeConfigForExecution,
  validateWorkflowTestNodeRequest,
} from './workflow-runtime-schemas'

const workflowFixture: Workflow = {
  id: 'wf-1',
  name: 'Validation Test',
  description: '',
  icon: { type: 'lucide', value: 'Workflow' },
  tags: [],
  nodes: [
    {
      id: 'node-1',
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
  edges: [],
  variables: [],
  viewport: { x: 0, y: 0, zoom: 1 },
  defaultView: 'canvas',
  errorHandling: 'stop',
  maxRetries: 0,
  createdAt: '2026-04-06T00:00:00.000Z',
  updatedAt: '2026-04-06T00:00:00.000Z',
  runCount: 0,
}

describe('validateWorkflowForExecution', () => {
  it('accepts a valid workflow payload', () => {
    expect(validateWorkflowForExecution(workflowFixture)).toEqual(workflowFixture)
  })

  it('rejects malformed workflow payloads', () => {
    expect(() =>
      validateWorkflowForExecution({
        ...workflowFixture,
        nodes: 'not-an-array',
      }),
    ).toThrow(/Invalid workflow payload/)
  })
})

describe('validateWorkflowNodeConfigForExecution', () => {
  it('normalizes supported string-like CLI values', () => {
    const config = validateWorkflowNodeConfigForExecution('run-cli', {
      command: 'echo',
      args: ['--port', 3000],
      env: {
        PORT: 3000,
        DEBUG: true,
      },
    })

    expect(config).toMatchObject({
      command: 'echo',
      args: ['--port', '3000'],
      env: {
        PORT: '3000',
        DEBUG: 'true',
      },
    })
  })

  it('rejects invalid HTTP auth combinations', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('http-request', {
        url: 'https://example.com',
        authType: 'bearer',
      }),
    ).toThrow(/bearer auth requires a token/)
  })

  it('rejects malformed URLs for URL-opening nodes', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('open-url', {
        url: 'not-a-url',
      }),
    ).toThrow(/URL must be valid/)
  })

  it('rejects invalid Sheets append payload JSON', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('sheets-append-row', {
        apiKey: 'key',
        spreadsheetId: 'sheet-1',
        rowData: '{bad json',
      }),
    ).toThrow(/rowData must be valid JSON/)
  })

  it('rejects pushover notifications without a user key', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('push-notification', {
        service: 'pushover',
        apiKey: 'key',
        message: 'hello',
      }),
    ).toThrow(/userKey is required for pushover notifications/)
  })

  it('accepts valid AI completion config', () => {
    const config = validateWorkflowNodeConfigForExecution('ai-chat-completion', {
      apiKey: 'key',
      userMessage: 'hello',
      temperature: '0.5',
      maxTokens: '128',
    })

    expect(config).toMatchObject({
      apiKey: 'key',
      userMessage: 'hello',
      temperature: 0.5,
      maxTokens: 128,
    })
  })

  // --- Regression: config the Run CLI panel actually writes must validate ---
  // The panel writes `shell` as a boolean toggle and `env` as a record. If it
  // ever reverts to a shell-name string / JSON-string env, this fails.
  it('accepts the exact run-cli config the UI panel writes', () => {
    const config = validateWorkflowNodeConfigForExecution('run-cli', {
      command: 'npm',
      args: 'install',
      cwd: '',
      env: { NODE_ENV: 'production' },
      timeout: 30000,
      shell: true,
    })

    expect(config).toMatchObject({
      command: 'npm',
      shell: true,
      env: { NODE_ENV: 'production' },
    })
  })

  it('rejects a run-cli shell passed as a shell-name string', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('run-cli', {
        command: 'npm',
        shell: 'powershell',
      }),
    ).toThrow()
  })

  // --- Regression: Upload File is an HTTP multipart upload, not SFTP ---
  it('accepts the exact upload-file config the UI panel writes', () => {
    const config = validateWorkflowNodeConfigForExecution('upload-file', {
      url: 'https://api.example.com/upload',
      filePath: 'C:/tmp/report.pdf',
      fieldName: 'file',
      method: 'POST',
      headers: { Authorization: 'Bearer x' },
    })

    expect(config).toMatchObject({
      url: 'https://api.example.com/upload',
      filePath: 'C:/tmp/report.pdf',
      fieldName: 'file',
    })
  })

  it('rejects the legacy SFTP-only upload-file config (no url)', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('upload-file', {
        protocol: 'sftp',
        host: 'ftp.example.com',
        user: 'me',
        localPath: 'C:/tmp/report.pdf',
        remotePath: '/remote/report.pdf',
      }),
    ).toThrow()
  })

  it('accepts a well-formed jev-decision config', () => {
    const config = validateWorkflowNodeConfigForExecution('jev-decision', {
      apiKey: '{{secrets.TYPESAFE_API_KEY}}',
      state: '{{trigger.body.message}}',
      questions: [
        { key: 'dept', type: 'choice', instructions: 'route', options: [{ value: 'a' }, { value: 'b' }] },
        { key: 'urgent', type: 'noul', instructions: 'urgent?' },
        { key: 'anger', type: 'score', instructions: 'anger', levels: ['calm', 'mad'] },
      ],
    }) as { questions: unknown[]; apiKey: string }
    expect(config.questions).toHaveLength(3)
    expect(config.apiKey).toContain('secrets.TYPESAFE_API_KEY')
  })

  it('rejects a jev-decision choice question with fewer than two options', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('jev-decision', {
        apiKey: 'k',
        state: 's',
        questions: [{ key: 'dept', type: 'choice', instructions: 'route', options: [{ value: 'only' }] }],
      }),
    ).toThrow(/at least 2 options/i)
  })

  it('rejects a jev-decision with no state', () => {
    expect(() =>
      validateWorkflowNodeConfigForExecution('jev-decision', {
        apiKey: 'k',
        questions: [{ key: 'q', type: 'noul', instructions: 'i' }],
      }),
    ).toThrow()
  })
})

describe('workflow execution request validators', () => {
  it('trims workflow execute input IDs', () => {
    expect(validateWorkflowExecuteRequest('  wf-1  ')).toBe('wf-1')
  })

  it('validates workflow test-node requests', () => {
    expect(
      validateWorkflowTestNodeRequest({
        workflowId: 'wf-1',
        nodeId: 'node-2',
        pinnedData: { upstream: 1 },
      }),
    ).toEqual({
      workflowId: 'wf-1',
      nodeId: 'node-2',
      pinnedData: { upstream: 1 },
    })
  })
})
