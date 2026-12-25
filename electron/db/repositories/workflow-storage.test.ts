import { describe, expect, it } from 'vitest'
import { parseWorkflowRow, type WorkflowRow } from './workflow-storage'

const baseRow: WorkflowRow = {
  id: 'wf-1',
  name: 'Stored Workflow',
  description: '',
  icon: '{}',
  tags: '[]',
  nodes: JSON.stringify([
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
  ]),
  edges: '[]',
  variables: '[]',
  viewport: '{"x":0,"y":0,"zoom":1}',
  default_view: 'canvas',
  error_handling: 'stop',
  max_retries: 0,
  timeout_ms: null,
  created_at: '2026-04-10T00:00:00.000Z',
  updated_at: '2026-04-10T00:00:00.000Z',
  last_run_at: null,
  last_run_status: null,
  run_count: 0,
}

describe('parseWorkflowRow', () => {
  it('parses workflow rows and normalizes legacy empty icons', () => {
    const workflow = parseWorkflowRow(baseRow)

    expect(workflow.id).toBe('wf-1')
    expect(workflow.icon).toEqual({ type: 'lucide', value: 'Workflow' })
    expect(workflow.nodes).toHaveLength(1)
  })

  it('rejects malformed JSON fields', () => {
    expect(() =>
      parseWorkflowRow({
        ...baseRow,
        nodes: '{bad json',
      }),
    ).toThrow(/nodes must be valid JSON/)
  })

  it('rejects rows that do not match the workflow schema', () => {
    expect(() =>
      parseWorkflowRow({
        ...baseRow,
        nodes: JSON.stringify([{ id: 'node-1' }]),
      }),
    ).toThrow(/Invalid workflow payload/)
  })
})
