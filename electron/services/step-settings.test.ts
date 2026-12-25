import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Workflow, WorkflowEdge, WorkflowNode } from '@shared/workflow.types'

vi.mock('electron', () => ({ app: { getPath: () => tmpdir() }, Notification: vi.fn(), shell: {}, BrowserWindow: vi.fn() }))
vi.mock('./input-simulator', () => ({}))
vi.mock('./secrets-vault', () => ({ getSecret: () => null }))

const saved = vi.hoisted(() => ({ workflows: {} as Record<string, unknown>, reads: 0 }))
vi.mock('../db/repositories/workflows.repo', () => ({
  // The limit keeps a workflow that runs itself from running forever in a broken build.
  getWorkflowById: (id: string) => (saved.reads++ < 200 ? saved.workflows[id] ?? null : null),
}))
vi.mock('../db/repositories/macros.repo', () => ({ getMacroById: () => null }))
vi.mock('../db/repositories/workflow-executions.repo', () => ({ addExecution: vi.fn() }))

import { WorkflowRunner } from './workflow-runner'

type Step = [id: string, type: string, config: Record<string, unknown>]

function workflow(steps: Step[], links?: Array<[string, string, string?]>): Workflow {
  const nodes = [['start', 'manual-trigger', {}] as Step, ...steps].map(([id, type, config]) => ({
    id, type, config, category: 'data', label: id, description: '', position: { x: 0, y: 0 }, collapsed: false, disabled: false, breakpoint: false,
  })) as WorkflowNode[]
  const pairs = links ?? nodes.slice(1).map((node, i): [string, string] => [nodes[i].id, node.id])
  const edges = pairs.map(([source, target, sourceHandle = 'out'], i): WorkflowEdge => ({ id: `e${i}`, source, target, sourceHandle, targetHandle: 'in' }))
  return {
    id: 'w', name: 'Test', description: '', icon: { type: 'lucide', value: 'Workflow' }, tags: [], nodes, edges, variables: [],
    viewport: { x: 0, y: 0, zoom: 1 }, defaultView: 'canvas', errorHandling: 'stop', maxRetries: 0, createdAt: '', updatedAt: '', runCount: 0,
  }
}

const run = (...args: Parameters<typeof workflow>) =>
  new WorkflowRunner({ isDestroyed: () => false, webContents: { send: vi.fn() } } as never).execute(workflow(...args))

/** Runs one step with the settings as the editor saves them. */
const step = async (type: string, config: Record<string, unknown>) => {
  const result = await run([['it', type, config]])
  if (result.status !== 'success') throw new Error(result.error)
  return result.outputs.it as never
}

describe('settings as the editor saves them', () => {
  let folder = ''
  beforeAll(async () => { folder = await mkdtemp(join(tmpdir(), 'frostdeck-steps-')) })
  afterAll(() => rm(folder, { recursive: true, force: true }))

  it.each([
    [{ operation: 'uppercase', expression: 'abc' }, 'ABC'],
    [{ operation: 'split', expression: 'a;b', separator: ';' }, ['a', 'b']],
    [{ operation: 'join', expression: '["a","b"]', separator: '-' }, 'a-b'],
    [{ operation: 'keys', expression: '{"a":1}' }, ['a']],
    [{ operation: 'replace', expression: 'a.b.c', pattern: '.', replacement: '/' }, 'a/b/c'],
    [{ operation: 'regex-replace', expression: 'a1b2', pattern: '\\d', replacement: '#' }, 'a#b#'],
  ])('transform-data %j', async (config, expected) => {
    expect(await step('transform-data', config)).toEqual(expected)
  })

  it.each([
    ['$.users[1].name', 'Bo'],
    ['$.users[*].name', ['Al', 'Bo']],
    ['', { users: [{ name: 'Al' }, { name: 'Bo' }] }],
  ])('parse-json reads the path %s', async (path, expected) => {
    expect(await step('parse-json', { input: '{"users":[{"name":"Al"},{"name":"Bo"}]}', path })).toEqual(expected)
  })

  it('text-replace puts the new text in, also when it contains the old text', async () => {
    expect(await step('text-replace', { input: 'a b a', find: 'a', replaceWith: 'aa' })).toMatchObject({ result: 'aa b aa', replacements: 2 })
    expect(await step('text-replace', { input: 'a b a', find: 'a', replaceWith: 'x', globalReplace: false })).toMatchObject({ result: 'x b a' })
  })

  it('write-file adds to the end of a file, or replaces it', async () => {
    const path = join(folder, 'log.txt')
    await step('write-file', { path, content: 'one' })
    await step('write-file', { path, content: ' two', append: true })
    expect(await readFile(path, 'utf8')).toBe('one two')
    await step('write-file', { path, content: 'new', append: false })
    expect(await readFile(path, 'utf8')).toBe('new')
  })

  it('csv-read stops after the chosen number of rows', async () => {
    const filePath = join(folder, 'people.csv')
    await writeFile(filePath, 'name\nAl\nBo\nCy\n')
    expect(await step('csv-read', { filePath, maxRows: 2 })).toMatchObject({ rowCount: 2 })
  })

  it('array-operations sorts downwards and takes a part up to the end', async () => {
    expect(await step('array-operations', { operation: 'sort', input: '[1,3,2]', sortDirection: 'desc' })).toMatchObject({ result: [3, 2, 1] })
    expect(await step('array-operations', { operation: 'slice', input: '[1,2,3]', sliceStart: 1, sliceEnd: 0 })).toMatchObject({ result: [2, 3] })
  })

  it('type-converter knows every conversion the editor offers', async () => {
    expect(await step('type-converter', { conversion: 'string-to-json', input: '{"a":1}' })).toMatchObject({ result: { a: 1 } })
    expect(await step('type-converter', { conversion: 'string-to-array', input: 'a, b' })).toMatchObject({ result: ['a', 'b'] })
    expect(await step('type-converter', { conversion: 'number-to-boolean', input: '0' })).toMatchObject({ result: false })
  })

  it('keeps the result under the name in "Output variable"', async () => {
    const result = await run([
      ['a', 'transform-data', { operation: 'uppercase', expression: 'hi', outputVariable: 'loud' }],
      ['b', 'set-variable', { name: 'x', value: '{{loud}}!' }],
    ])
    expect(result.outputs.b).toMatchObject({ value: 'HI!' })
  })

  it('gives the whole result as {{step.result}}, and the files of a list as {{step.files}}', async () => {
    await writeFile(join(folder, 'a.pdf'), 'x')
    const result = await run([
      ['loud', 'transform-data', { operation: 'uppercase', expression: 'hi' }],
      ['data', 'parse-json', { input: '{"a":{"b":1}}' }],
      ['list', 'list-files', { directory: folder, pattern: '*.pdf' }],
      ['parts', 'regex-extract', { input: 'report.pdf', pattern: '(.+)\\.(.+)$' }],
      ['all', 'set-variable', { name: 'x', value: '{{loud.result}} {{data.result.a.b}} {{list.count}} {{list.files.0.name}} {{list.files.0.age}} {{parts.group2}}' }],
    ])
    expect(result.outputs.all).toMatchObject({ value: 'HI 1 1 a.pdf 0 pdf' })
  })

  it('if-else compares with "greater or equal"', async () => {
    expect(await step('if-else', { condition: '10', operator: 'greater-or-equal', value: '9' })).toMatchObject({ result: true })
  })

  it('switch-case ignores capitals when asked to', async () => {
    expect(await step('switch-case', { expression: 'YES', caseSensitive: false, cases: [{ value: 'yes' }] })).toMatchObject({ matchedCase: 0 })
  })

  const loop = (config: Record<string, unknown>) =>
    run(
      [
        ['loop', 'loop', config],
        ['add', 'set-variable', { name: 'all', value: '{{all}}{{_loopItem}}{{_loopIteration}} ' }],
        ['back', 'loop-end', {}],
        ['after', 'set-variable', { name: 'end', value: '{{all}}' }],
      ],
      [['start', 'loop'], ['loop', 'add', 'body'], ['add', 'back'], ['back', 'loop'], ['loop', 'after', 'done']],
    )

  it('loops over items', async () => {
    expect((await loop({ mode: 'items', items: '["a","b"]' })).outputs.after).toMatchObject({ value: 'a1 b2 ' })
  })

  it('loops while the condition holds', async () => {
    const result = await loop({ mode: 'condition', condition: '{{_loopIteration}}', operator: 'not-equals', value: '3' })
    expect(result.outputs.after).toMatchObject({ value: '1 2 3 ' })
  })

  it('run-workflow gives values to the other workflow and reports its failure', async () => {
    saved.workflows.good = workflow([['x', 'transform-data', { operation: 'uppercase', expression: '{{who}}' }]])
    saved.workflows.bad = workflow([['x', 'parse-json', { input: 'not json' }]])
    expect(await step('run-workflow', { workflowId: 'good', inputVariables: { who: 'al' } })).toMatchObject({ completed: true })
    await expect(step('run-workflow', { workflowId: 'bad' })).rejects.toThrow(/ended with error/)
  })

  it('run-script uses the shell picked in the editor', async () => {
    expect(await step('run-script', { shell: 'node', script: 'console.log(`a "b" ${1 + 1}`)' })).toMatchObject({ stdout: 'a "b" 2' })
  })

  it.runIf(process.platform === 'win32')('run-script runs every line of a CMD script, quotes and accents too', async () => {
    const result = (await step('run-script', { shell: 'cmd', script: 'echo one\necho "two & three"\necho café' })) as { stdout: string }
    expect(result.stdout.split(/\r?\n/)).toEqual(['one', '"two & three"', 'café'])
  })

  it.runIf(process.platform === 'win32')('run-script gives the exit code of a CMD script', async () => {
    await expect(step('run-script', { shell: 'cmd', script: 'echo one\nexit /b 3' })).rejects.toThrow(/exit code 3/)
  })

  it.runIf(process.platform === 'win32')('run-script reads accents from PowerShell', { timeout: 20_000 }, async () => {
    expect(await step('run-script', { shell: 'powershell', script: 'Write-Output "café"' })).toMatchObject({ stdout: 'café' })
  })

  it('open-program says so when the program is not there', async () => {
    await expect(step('open-program', { path: join(folder, 'missing.exe'), args: '--x' })).rejects.toThrow(/missing\.exe/)
  })

  it('string-builder fills in its own variables', async () => {
    expect(await step('string-builder', { template: 'Hi {{name}}, {{name}}', variables: '{"name":"Al"}' })).toMatchObject({ result: 'Hi Al, Al' })
  })

  it('string-builder does not read {{...}} inside a value from outside', async () => {
    vi.stubEnv('FROSTDECK_TEST', 'hidden')
    const result = await new WorkflowRunner(null).execute(
      workflow([['it', 'string-builder', { template: '{{trigger.body}}' }]]),
      { body: 'x {{env.FROSTDECK_TEST}}' },
    )
    expect(result.outputs.it).toMatchObject({ result: 'x {{env.FROSTDECK_TEST}}' })
    vi.unstubAllEnvs()
  })

  it('text-split and array-operations read the pattern from the editor', async () => {
    expect(await step('text-split', { input: 'a1b22c', mode: 'regex', delimiter: ',', regex: '\\d+' })).toMatchObject({ parts: ['a', 'b', 'c'] })
    expect(await step('array-operations', { operation: 'filter', input: '[{"n":1},{"n":9}]', expression: 'item.n > 5' })).toMatchObject({ result: [{ n: 9 }] })
  })

  it('run-workflow ends when a workflow runs itself', async () => {
    saved.reads = 0
    saved.workflows.again = workflow([['x', 'run-workflow', { workflowId: 'again' }]])
    await expect(step('run-workflow', { workflowId: 'again' })).rejects.toThrow(/too deep/)
  })

  it('stop also stops the workflow that this one runs', { timeout: 3000 }, async () => {
    saved.reads = 0
    saved.workflows.long = workflow([['x', 'wait', { duration: 6000 }]])
    const runner = new WorkflowRunner({ isDestroyed: () => false, webContents: { send: vi.fn() } } as never)
    const done = runner.execute(workflow([['it', 'run-workflow', { workflowId: 'long' }]]))
    await new Promise((r) => setTimeout(r, 200))
    runner.stop()
    expect((await done).status).toBe('cancelled')
  })

  it('tells the window once that it is done, and which workflow', async () => {
    saved.workflows.good = workflow([['x', 'set-variable', { name: 'a', value: '1' }]])
    const send = vi.fn()
    const outer = { ...workflow([['it', 'run-workflow', { workflowId: 'good' }]]), id: 'outer' }
    await new WorkflowRunner({ isDestroyed: () => false, webContents: { send } } as never).execute(outer)
    const done = send.mock.calls.filter(([channel]) => channel === 'workflow:execution-complete')
    expect(done.map(([, event]) => event)).toMatchObject([{ workflowId: 'outer', status: 'success' }])
  })

  it('keeps a list of the steps for the history, with their names', async () => {
    const result = await run([['a', 'set-variable', { name: 'x', value: '1' }], ['b', 'parse-json', { input: 'no' }]])
    expect(result.steps).toMatchObject([
      { nodeId: 'start', label: 'start', status: 'success' },
      { nodeId: 'a', label: 'a', status: 'success' },
      { nodeId: 'b', label: 'b', status: 'error' },
    ])
  })

  it('does not call a failed run a success when the workflow says "ask"', async () => {
    const result = await new WorkflowRunner(null).execute({ ...workflow([['b', 'parse-json', { input: 'no' }]]), errorHandling: 'ask' })
    expect(result.status).toBe('error')
  })

  it('does not run a step that is not connected to anything', async () => {
    const result = await run([['a', 'set-variable', { name: 'x', value: '1' }], ['loose', 'set-variable', { name: 'y', value: '2' }]], [['start', 'a']])
    expect(Object.keys(result.outputs)).toEqual(['start', 'a'])
  })
})
