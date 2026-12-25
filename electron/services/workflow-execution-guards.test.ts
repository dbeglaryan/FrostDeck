import { describe, expect, it } from 'vitest'
import * as os from 'os'
import * as path from 'path'
import {
  assertSafeWorkflowDeletionPath,
  assertSafeWorkflowPath,
  assertSafeWorkflowUrl,
} from './workflow-execution-guards'

describe('assertSafeWorkflowUrl', () => {
  it('accepts standard HTTP URLs', () => {
    expect(assertSafeWorkflowUrl('https://example.com/path', 'URL')).toBe('https://example.com/path')
  })

  it('blocks non-network protocols by default', () => {
    expect(() => assertSafeWorkflowUrl('file:///etc/passwd', 'URL')).toThrow(/blocked protocol/)
  })

  it('blocks cloud metadata endpoints', () => {
    expect(() => assertSafeWorkflowUrl('http://169.254.169.254/latest/meta-data', 'URL')).toThrow(/metadata host/)
  })
})

describe('workflow path guards', () => {
  it('resolves safe paths to absolute paths', () => {
    const safePath = path.join(os.tmpdir(), 'frostdeck-safe-path.txt')
    expect(assertSafeWorkflowPath(safePath, 'Path')).toBe(path.resolve(safePath))
  })

  it('blocks sensitive system paths', () => {
    const sensitivePath = process.platform === 'win32'
      ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'config', 'SAM')
      : '/etc/shadow'

    expect(() => assertSafeWorkflowPath(sensitivePath, 'Path')).toThrow(/blocked system path/)
  })

  it('blocks destructive operations against filesystem roots and home', () => {
    expect(() => assertSafeWorkflowDeletionPath(path.parse(process.cwd()).root, 'Delete path')).toThrow(/filesystem root/)
    expect(() => assertSafeWorkflowDeletionPath(os.homedir(), 'Delete path')).toThrow(/home directory/)
    // Only the check: nothing here deletes.
    expect(() => assertSafeWorkflowDeletionPath(path.dirname(os.homedir()), 'Delete path')).toThrow(/home directory/)
    expect(assertSafeWorkflowDeletionPath(path.join(os.homedir(), 'old.txt'), 'Delete path')).toBe(path.join(os.homedir(), 'old.txt'))
  })
})
