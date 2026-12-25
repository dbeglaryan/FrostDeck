import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

const electron = vi.hoisted(() => ({ screenshot: Buffer.alloc(0) }))

vi.mock('electron', () => ({
  screen: { getPrimaryDisplay: () => ({ bounds: { width: 160, height: 100 }, workAreaSize: { width: 160, height: 100 } }) },
  desktopCapturer: { getSources: async () => [{ thumbnail: { toPNG: () => electron.screenshot } }] },
}))

import { findImageOnScreen } from './screen-capture'

const picture = (shape: string) =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="#222"/>${shape}</svg>`))
    .png()
    .toBuffer()

describe('findImageOnScreen', () => {
  let folder = ''
  beforeAll(async () => {
    folder = await mkdtemp(join(tmpdir(), 'frostdeck-find-image-'))
    const button = await picture('<circle cx="6" cy="5" r="4" fill="#fff"/>')
    await writeFile(join(folder, 'button.png'), button)
    await writeFile(join(folder, 'other.png'), await picture('<rect x="12" width="3" height="10" fill="#fff"/>'))
    electron.screenshot = await sharp({ create: { width: 160, height: 100, channels: 3, background: '#444' } })
      .composite([{ input: button, left: 60, top: 40 }])
      .png()
      .toBuffer()
  })
  afterAll(() => rm(folder, { recursive: true, force: true }))

  it('gives the middle of the picture it finds', async () => {
    const match = await findImageOnScreen(join(folder, 'button.png'), 0.9)
    expect(match).toMatchObject({ found: true, x: 70, y: 45 })
    expect(match.confidence).toBeGreaterThan(0.99)
  })

  it('says so when the picture is not there', async () => {
    expect(await findImageOnScreen(join(folder, 'other.png'), 0.9)).toMatchObject({ found: false })
  })
})
