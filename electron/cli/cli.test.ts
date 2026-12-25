// ---------------------------------------------------------------------------
// FrostDeck CLI — pure-module tests (no Electron)
// ---------------------------------------------------------------------------
import { describe, expect, it } from 'vitest'
import { parseCliArgs } from './args'
import { nodeCatalog, nodeCategories, describeNode, workflowJsonSchema } from './catalog'
import { validateWorkflowDocument } from './validate'

describe('parseCliArgs', () => {
  const cli = (line: string) => parseCliArgs(['electron', '.', '--cli', ...line.split(' ').filter(Boolean)])

  it('parses a command with a long flag value and --json', () => {
    const r = cli('nodes --category flow-control --json')
    expect(r.command).toBe('nodes')
    expect(r.flags.category).toBe('flow-control')
    expect(r.flags.json).toBe(true)
  })

  it('supports --key=value and short -j', () => {
    const r = cli('nodes --category=data -j')
    expect(r.flags.category).toBe('data')
    expect(r.flags.j).toBe(true)
  })

  it('treats a bare - as a positional (stdin), not a flag', () => {
    const r = cli('validate - --json')
    expect(r.command).toBe('validate')
    expect(r.positionals).toEqual(['-'])
  })

  it('defaults to help / version via flags', () => {
    expect(cli('--help').command).toBe('help')
    expect(cli('--version').command).toBe('version')
    expect(parseCliArgs(['electron', '.', '--cli']).command).toBe('help')
  })
})

describe('node catalog', () => {
  it('lists every node type with the fields agents need', () => {
    const all = nodeCatalog()
    expect(all.length).toBeGreaterThan(100)
    const httpReq = all.find((n) => n.type === 'http-request')
    expect(httpReq).toMatchObject({ category: expect.any(String), description: expect.any(String) })
    expect(nodeCategories()).toContain('flow-control')
  })

  it('describes a known node and returns null for an unknown one', () => {
    const ifElse = describeNode('if-else')
    expect(ifElse?.outputs).toEqual(['true', 'false'])
    expect(ifElse?.defaultConfig).toBeTypeOf('object')
    expect(describeNode('does-not-exist')).toBeNull()
  })

  it('exposes the Jev decision node with its decision outputs', () => {
    const jev = describeNode('jev-decision')
    expect(jev).not.toBeNull()
    expect(jev?.outputs_schema.map((o) => o.key)).toContain('decisions')
    expect(jev?.defaultConfig.apiKey).toBe('{{secrets.TYPESAFE_API_KEY}}')
  })

  it('enriches the most-used nodes with an example and per-field metadata', () => {
    const http = describeNode('http-request')
    expect(http?.example).toMatchObject({ method: 'GET' })
    const urlField = http?.fields?.find((f) => f.key === 'url')
    expect(urlField).toMatchObject({ required: true, supportsExpression: true })
    // if-else surfaces its operator enum for agents.
    const op = describeNode('if-else')?.fields?.find((f) => f.key === 'operator')
    expect(op?.options?.map((o) => o.value)).toContain('equals')
    // Unenriched nodes still work (no fields), just no example/fields.
    expect(describeNode('manual-trigger')?.example).toEqual({})
  })

  it('emits a workflow JSON schema with the required envelope', () => {
    const schema = workflowJsonSchema()
    expect((schema.required as string[])).toEqual(['name', 'nodes', 'edges'])
    expect(schema.$schema).toContain('json-schema.org')
  })
})

describe('validateWorkflowDocument', () => {
  const good = {
    name: 'Ping then log',
    nodes: [
      { id: 't', type: 'manual-trigger', config: {}, position: { x: 0, y: 0 } },
      { id: 'h', type: 'http-request', config: { url: 'https://example.com', method: 'GET' }, position: { x: 260, y: 0 } },
    ],
    edges: [{ id: 'e1', source: 't', target: 'h' }],
  }

  it('accepts a well-formed workflow', () => {
    const r = validateWorkflowDocument(good)
    expect(r.ok).toBe(true)
    expect(r.errors).toEqual([])
    expect(r.nodeCount).toBe(2)
  })

  it('rejects a missing name and empty nodes', () => {
    const r = validateWorkflowDocument({ nodes: [], edges: [] })
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/name/i)
    expect(r.errors.join(' ')).toMatch(/non-empty array/i)
  })

  it('flags an unknown node type as a warning', () => {
    const r = validateWorkflowDocument({
      name: 'x', nodes: [{ id: 'a', type: 'totally-made-up', config: {}, position: { x: 0, y: 0 } }], edges: [],
    })
    expect(r.warnings.join(' ')).toMatch(/unknown node type/i)
  })

  it('rejects an edge whose endpoints do not exist', () => {
    const r = validateWorkflowDocument({
      name: 'x',
      nodes: [{ id: 'a', type: 'manual-trigger', config: {}, position: { x: 0, y: 0 } }],
      edges: [{ id: 'e', source: 'a', target: 'ghost' }],
    })
    expect(r.ok).toBe(false)
    expect(r.errors.join(' ')).toMatch(/target.*does not match/i)
  })

  it('surfaces a per-node config schema error', () => {
    const r = validateWorkflowDocument({
      name: 'x',
      nodes: [{ id: 'h', type: 'http-request', config: { method: 'GET' }, position: { x: 0, y: 0 } }], // no url
      edges: [],
    })
    expect(r.ok).toBe(false)
  })
})
