import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { dropPowerShell7Modules } from '../../utils/powershell'
import {
  executeDeleteFile,
  executeDownloadFile,
  executeListFiles,
  executeReadFile,
  executeWriteFile,
  executeZipFiles,
} from './file-executor'

let tempDir: string | undefined

async function makeTempDir(): Promise<string> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'frostdeck-file-executor-'))
  return tempDir
}

afterEach(async () => {
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true })
    tempDir = undefined
  }
})

describe('file executor', () => {
  it('writes, reads, lists, and deletes safe files', async () => {
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'sample.txt')

    await executeWriteFile({ path: filePath, content: 'hello' })
    await expect(readFile(filePath, 'utf-8')).resolves.toBe('hello')

    const readResult = await executeReadFile({ path: filePath })
    expect(readResult.output).toMatchObject({ path: filePath, content: 'hello', size: 5 })

    const listResult = await executeListFiles({ directory: dir, pattern: '*.txt' })
    expect(listResult.output).toMatchObject([
      { name: 'sample.txt', path: filePath, isDirectory: false },
    ])

    const deleteResult = await executeDeleteFile({ path: filePath })
    expect(deleteResult.output).toMatchObject({ deleted: filePath, recursive: false })
  })

  it('blocks deletion of the filesystem root', async () => {
    await expect(
      executeDeleteFile({ path: path.parse(process.cwd()).root }),
    ).rejects.toThrow(/filesystem root/)
  })

  it('download-file derives the filename from the URL when autoFilename is on', async () => {
    const dir = await makeTempDir()
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('hello world', {
        status: 200,
        headers: { 'content-type': 'text/plain' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeDownloadFile({
      url: 'https://example.com/files/report.txt?v=1',
      savePath: dir,
      autoFilename: true,
    })

    const out = result.output as { savePath: string; bytesWritten: number; success: boolean }
    expect(out.success).toBe(true)
    expect(out.savePath.endsWith('report.txt')).toBe(true)
    await expect(readFile(out.savePath, 'utf-8')).resolves.toBe('hello world')
    vi.unstubAllGlobals()
  })

  it('download-file prefers Content-Disposition over URL path when both are available', async () => {
    const dir = await makeTempDir()
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('data', {
        status: 200,
        headers: {
          'content-type': 'application/pdf',
          'content-disposition': 'attachment; filename="generated-2026.pdf"',
        },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeDownloadFile({
      url: 'https://example.com/api/reports/download?id=42',
      savePath: dir,
      autoFilename: true,
    })

    const out = result.output as { savePath: string }
    expect(out.savePath.endsWith('generated-2026.pdf')).toBe(true)
    vi.unstubAllGlobals()
  })

  it('download-file appends the derived filename when savePath ends in a separator', async () => {
    const dir = await makeTempDir()
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('x', {
        status: 200,
        headers: { 'content-type': 'image/png' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeDownloadFile({
      url: 'https://example.com/qr/abc.png',
      savePath: dir + path.sep,
    })

    const out = result.output as { savePath: string }
    expect(out.savePath.endsWith('abc.png')).toBe(true)
    vi.unstubAllGlobals()
  })

  it('download-file stays in the chosen folder, whatever name the server sends', async () => {
    const dir = await makeTempDir()
    const target = path.join(dir, 'a', 'b')
    await mkdir(target, { recursive: true })
    for (const [url, header] of [
      ['https://example.com/x', 'attachment; filename="..\\..\\odd.txt"'],
      ['https://example.com/x', "attachment; filename*=UTF-8''..%2F..%2Fodd.txt"],
      ['https://example.com/files/..%5C..%5Codd.txt', ''],
    ]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { headers: header ? { 'content-disposition': header } : {} })))
      const { output } = await executeDownloadFile({ url, savePath: target, autoFilename: true })
      expect((output as { savePath: string }).savePath).toBe(path.join(target, 'odd.txt'))
    }
    vi.unstubAllGlobals()
    expect(await readdir(dir)).toEqual(['a'])
  })

  it.runIf(process.platform === 'win32')('zip-files takes a file name as a name, not as a command', { timeout: 30_000 }, async () => {
    const dir = await makeTempDir()
    const name = "a $(1+1) ’it's’ `n.txt"
    await writeFile(path.join(dir, name), 'hello')
    await executeZipFiles({ files: path.join(dir, name), outputPath: path.join(dir, 'out.zip') })
    await executeZipFiles({ action: 'extract', files: path.join(dir, 'out.zip'), outputPath: path.join(dir, 'back') })
    await expect(readFile(path.join(dir, 'back', name), 'utf-8')).resolves.toBe('hello')
  })

  it.runIf(process.platform === 'win32')('zip-files fails when the archive cannot be read', { timeout: 30_000 }, async () => {
    const dir = await makeTempDir()
    await writeFile(path.join(dir, 'broken.zip'), 'this is not an archive')
    await expect(executeZipFiles({ action: 'extract', files: path.join(dir, 'broken.zip'), outputPath: path.join(dir, 'back') }))
      .rejects.toThrow('Zip files failed')
  })

  it('forgets the modules of PowerShell 7, and leaves any other module path alone', () => {
    const seven = { PSModulePath: 'C:\\Program Files\\PowerShell\\7\\Modules;C:\\Windows\\system32\\WindowsPowerShell\\v1.0\\Modules' }
    dropPowerShell7Modules(seven)
    expect(seven).toEqual({})
    const own = { PSModulePath: 'D:\\Modules;C:\\Windows\\system32\\WindowsPowerShell\\v1.0\\Modules' }
    dropPowerShell7Modules(own)
    expect(Object.keys(own)).toEqual(['PSModulePath'])
  })
})
