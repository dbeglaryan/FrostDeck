import { mkdtemp, readFile, rm } from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  executeArrayOperations,
  executeCsvWrite,
  executeDataValidator,
  executeDateTime,
  executeJsonMerge,
  executeMathExpression,
  executeObjectOperations,
  executeRegexExtract,
  executeTextCaseConvert,
} from './data-text-executor'

let tempDir: string | undefined

async function makeTempDir(): Promise<string> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'frostdeck-data-text-executor-'))
  return tempDir
}

afterEach(async () => {
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true })
    tempDir = undefined
  }
})

describe('data/text executor', () => {
  it('extracts regex matches and capture groups', async () => {
    const result = await executeRegexExtract({
      input: 'alpha=1 beta=2',
      pattern: '(\\w+)=(\\d+)',
      flags: 'g',
    })

    expect(result.output).toMatchObject({
      matches: ['alpha=1', 'beta=2'],
      groups: [
        { group1: 'alpha', group2: '1' },
        { group1: 'beta', group2: '2' },
      ],
      count: 2,
    })
  })

  it('adds deterministic date/time offsets', async () => {
    const result = await executeDateTime({
      operation: 'add',
      input: '2024-01-01T00:00:00.000Z',
      amount: 2,
      unit: 'days',
    })

    expect(result.output).toMatchObject({
      iso: '2024-01-03T00:00:00.000Z',
      timestamp: 1704240000000,
    })
  })

  it('converts text casing', async () => {
    const result = await executeTextCaseConvert({
      input: 'frost deck workflow',
      operation: 'PascalCase',
    })

    expect(result.output).toEqual({
      result: 'FrostDeckWorkflow',
      operation: 'PascalCase',
    })
  })

  it('filters arrays with safe comparison expressions', async () => {
    const result = await executeArrayOperations({
      input: [
        { name: 'low', score: 1 },
        { name: 'high', score: 3 },
      ],
      operation: 'filter',
      filterExpression: 'item.score >= 2',
    })

    expect(result.output).toEqual({
      result: [{ name: 'high', score: 3 }],
      count: 1,
    })
  })

  it('blocks unsafe math and array filter expressions', async () => {
    await expect(
      executeMathExpression({ expression: 'Math.constructor.constructor("return process")()' }),
    ).rejects.toThrow(/unsupported tokens/)

    await expect(
      executeArrayOperations({
        input: [1],
        operation: 'filter',
        filterExpression: 'item.constructor.constructor("return process")()',
      }),
    ).rejects.toThrow(/unsupported tokens/)
  })

  it('gets nested object paths', async () => {
    const result = await executeObjectOperations({
      input: { workflow: { status: 'ready' } },
      operation: 'get-path',
      path: 'workflow.status',
    })

    expect(result.output).toEqual({ result: 'ready' })
  })

  it('deep merges nested JSON objects', async () => {
    const result = await executeJsonMerge({
      strategy: 'deep',
      sources: [
        { workflow: { retries: 1, flags: { dryRun: false } } },
        { workflow: { timeout: 30, flags: { dryRun: true } } },
      ],
    })

    expect(result.output).toEqual({
      result: {
        workflow: {
          retries: 1,
          timeout: 30,
          flags: { dryRun: true },
        },
      },
      mergedKeys: ['workflow'],
    })
  })

  it('throws validation failures when configured', async () => {
    await expect(
      executeDataValidator({
        input: { email: 'not-an-email' },
        rules: [{ type: 'email', field: 'email' }],
        throwOnFail: true,
      }),
    ).rejects.toThrow(/valid email/)
  })

  it('writes CSV through guarded output paths', async () => {
    const dir = await makeTempDir()
    const outputPath = path.join(dir, 'rows.csv')

    const result = await executeCsvWrite({
      input: [
        { name: 'alpha', value: 1 },
        { name: 'beta, quoted', value: 2 },
      ],
      outputPath,
    })

    expect(result.output).toMatchObject({
      content: 'name,value\nalpha,1\n"beta, quoted",2',
      rowCount: 2,
      path: outputPath,
    })
    await expect(readFile(outputPath, 'utf-8')).resolves.toBe(
      'name,value\nalpha,1\n"beta, quoted",2',
    )
  })
})
