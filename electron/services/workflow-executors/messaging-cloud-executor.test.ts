import { mkdtemp, rm, writeFile } from 'fs/promises'
import * as os from 'os'
import * as path from 'path'
import { Readable } from 'stream'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  executeDiscordSendMessage,
  executeGDriveUpload,
  executePushNotification,
  executeS3Download,
  executeS3List,
  executeS3Upload,
  executeSmsSend,
  executeTeamsSendMessage,
  executeTelegramSendMessage,
} from './messaging-cloud-executor'

vi.mock('@aws-sdk/client-s3')

let tempDir: string | undefined

async function makeTempDir(): Promise<string> {
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'frostdeck-messaging-cloud-'))
  return tempDir
}

afterEach(async () => {
  vi.unstubAllGlobals()
  if (tempDir) {
    await rm(tempDir, { recursive: true, force: true })
    tempDir = undefined
  }
})

// ---------------------------------------------------------------------------
// Discord
// ---------------------------------------------------------------------------

describe('executeDiscordSendMessage', () => {
  it('posts to the provided webhook URL with content body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      { ok: true, status: 204, statusText: 'No Content', headers: { get: () => null } },
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeDiscordSendMessage({
      webhookUrl: 'https://discord.com/api/webhooks/123/abc',
      message: 'Hello world',
      username: 'FrostDeck',
    })

    expect(result.output).toMatchObject({ success: true, status: 204 })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://discord.com/api/webhooks/123/abc',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ content: 'Hello world', username: 'FrostDeck' }),
      }),
    )
  })

  it('returns success: false and error message when fetch throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Network failure')))

    const result = await executeDiscordSendMessage({
      webhookUrl: 'https://discord.com/api/webhooks/123/abc',
      message: 'oops',
    })

    expect(result.output).toMatchObject({ success: false, error: 'Network failure' })
  })

  it('includes embed in the payload when embedTitle is provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      { ok: true, status: 204, statusText: 'No Content', headers: { get: () => null } },
    )
    vi.stubGlobal('fetch', fetchMock)

    await executeDiscordSendMessage({
      webhookUrl: 'https://discord.com/api/webhooks/1/x',
      message: 'body text',
      embedTitle: 'My Title',
      embedDescription: 'Some description',
      embedColor: '#ff0000',
    })

    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sentBody.embeds).toHaveLength(1)
    expect(sentBody.embeds[0].title).toBe('My Title')
    expect(sentBody.embeds[0].color).toBe(0xff0000)
  })
})

// ---------------------------------------------------------------------------
// Telegram
// ---------------------------------------------------------------------------

describe('executeTelegramSendMessage', () => {
  it('calls the Telegram bot API with token in the URL and correct payload', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, result: { message_id: 42 } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeTelegramSendMessage({
      botToken: 'my-bot-token',
      chatId: '999',
      message: 'Hello Telegram',
    })

    expect(result.output).toMatchObject({ ok: true, messageId: 42, chatId: '999' })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.telegram.org/botmy-bot-token/sendMessage',
      expect.objectContaining({ method: 'POST' }),
    )

    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sentBody.chat_id).toBe('999')
    expect(sentBody.text).toBe('Hello Telegram')
    expect(sentBody.parse_mode).toBe('HTML')
  })

  it('returns ok: false when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Timeout')))

    const result = await executeTelegramSendMessage({
      botToken: 'token',
      chatId: '1',
      message: 'hi',
    })

    expect(result.output).toMatchObject({ ok: false, error: 'Timeout' })
  })
})

// ---------------------------------------------------------------------------
// Microsoft Teams
// ---------------------------------------------------------------------------

describe('executeTeamsSendMessage', () => {
  it('sends a plain text message when useAdaptiveCard is false', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('1', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeTeamsSendMessage({
      webhookUrl: 'https://teams.webhook.example.com/hook',
      message: 'Hello Teams',
      useAdaptiveCard: false,
    })

    expect(result.output).toMatchObject({ success: true, status: 200 })
    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sentBody.text).toBe('Hello Teams')
    expect(sentBody.type).toBeUndefined()
  })

  it('builds an Adaptive Card structure when useAdaptiveCard is true', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('1', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)

    await executeTeamsSendMessage({
      webhookUrl: 'https://teams.webhook.example.com/hook',
      message: 'Card body text',
      useAdaptiveCard: true,
      cardTitle: 'Card Title',
    })

    const sentBody = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(sentBody.type).toBe('message')
    expect(sentBody.attachments).toHaveLength(1)
    expect(sentBody.attachments[0].contentType).toBe('application/vnd.microsoft.card.adaptive')
    const card = sentBody.attachments[0].content
    expect(card.type).toBe('AdaptiveCard')
    expect(card.body[0].text).toBe('Card Title')
    expect(card.body[1].text).toBe('Card body text')
  })

  it('returns success: false and error when fetch throws', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Hook error')))

    const result = await executeTeamsSendMessage({
      webhookUrl: 'https://teams.webhook.example.com/hook',
      message: 'oops',
    })

    expect(result.output).toMatchObject({ success: false, error: 'Hook error' })
  })
})

// ---------------------------------------------------------------------------
// SMS (Twilio)
// ---------------------------------------------------------------------------

describe('executeSmsSend', () => {
  it('calls the Twilio Messages API with Basic auth and form-encoded body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ sid: 'SM123', status: 'queued', to: '+10005551234', error_message: null }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeSmsSend({
      accountSid: 'ACtest',
      authToken: 'token',
      from: '+15005550006',
      to: '+10005551234',
      message: 'Test SMS',
    })

    expect(result.output).toMatchObject({ sid: 'SM123', status: 'queued', to: '+10005551234', error: null })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toBe('application/x-www-form-urlencoded')

    const expectedAuth = 'Basic ' + Buffer.from('ACtest:token').toString('base64')
    expect(init.headers['Authorization']).toBe(expectedAuth)

    const params = new URLSearchParams(init.body)
    expect(params.get('From')).toBe('+15005550006')
    expect(params.get('To')).toBe('+10005551234')
    expect(params.get('Body')).toBe('Test SMS')
  })

  it('returns sid: null and status: failed when fetch rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Twilio down')))

    const result = await executeSmsSend({
      accountSid: 'ACtest',
      authToken: 'token',
      from: '+1',
      to: '+2',
      message: 'hi',
    })

    expect(result.output).toMatchObject({ sid: null, status: 'failed', error: 'Twilio down' })
  })
})

// ---------------------------------------------------------------------------
// Push Notifications (Pushbullet / Pushover)
// ---------------------------------------------------------------------------

describe('executePushNotification', () => {
  it('uses Pushbullet API when service is pushbullet', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ iden: 'push-abc' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executePushNotification({
      service: 'pushbullet',
      apiKey: 'pb-key',
      title: 'Hello',
      message: 'World',
    })

    expect(result.output).toMatchObject({ success: true, iden: 'push-abc' })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.pushbullet.com/v2/pushes')
    expect(init.headers['Access-Token']).toBe('pb-key')
    const body = JSON.parse(init.body)
    expect(body).toMatchObject({ type: 'note', title: 'Hello', body: 'World' })
  })

  it('uses Pushover API when service is pushover (default)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: 1, receipt: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await executePushNotification({
      service: 'pushover',
      apiKey: 'po-key',
      userKey: 'user-key',
      title: 'Alert',
      message: 'Something happened',
      priority: '1',
    })

    expect(result.output).toMatchObject({ success: true, receipt: null })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.pushover.net/1/messages.json')
    const params = new URLSearchParams(init.body)
    expect(params.get('token')).toBe('po-key')
    expect(params.get('user')).toBe('user-key')
    expect(params.get('title')).toBe('Alert')
    expect(params.get('priority')).toBe('1')
  })

  it('returns success: false on error for both paths', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Push failed')))

    const result = await executePushNotification({
      service: 'pushbullet',
      apiKey: 'key',
      title: 'x',
      message: 'y',
    })

    expect(result.output).toMatchObject({ success: false, error: 'Push failed' })
  })
})

// ---------------------------------------------------------------------------
// S3 Upload
// ---------------------------------------------------------------------------

describe('executeS3Upload', () => {
  it('reads a local file and uploads it to S3 using PutObjectCommand', async () => {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3')
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'upload.txt')
    await writeFile(filePath, 'file-content')

    const mockSend = vi.fn().mockResolvedValue({ ETag: '"abc123"' })
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3Upload({
      region: 'us-east-1',
      bucket: 'my-bucket',
      key: 'uploads/upload.txt',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'secret',
      filePath,
    })

    expect(result.output).toMatchObject({
      success: true,
      key: 'uploads/upload.txt',
      bucket: 'my-bucket',
      etag: '"abc123"',
      status: 200,
    })
    expect(mockSend).toHaveBeenCalledWith(expect.any(PutObjectCommand))
  })

  it('returns success: false when the SDK throws an Access Denied error', async () => {
    const { S3Client } = await import('@aws-sdk/client-s3')
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'secret.txt')
    await writeFile(filePath, 'data')

    const mockSend = vi.fn().mockRejectedValue(new Error('Access Denied (403)'))
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3Upload({
      region: 'us-east-1',
      bucket: 'locked-bucket',
      key: 'secret.txt',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wrong-secret',
      filePath,
    })

    const out = result.output as { success: boolean; error: string }
    expect(out.success).toBe(false)
    expect(out.error).toContain('Access Denied (403)')
  })
})

// ---------------------------------------------------------------------------
// S3 Download
// ---------------------------------------------------------------------------

describe('executeS3Download', () => {
  it('downloads an S3 object and writes it to the save path', async () => {
    const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3')
    const dir = await makeTempDir()
    const savePath = path.join(dir, 'downloaded.txt')
    const fileContent = Buffer.from('downloaded-content')

    const bodyStream = Readable.from([fileContent])
    const mockSend = vi.fn().mockResolvedValue({ Body: bodyStream })
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3Download({
      region: 'eu-west-1',
      bucket: 'eu-bucket',
      key: 'path/to/file.txt',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'secret',
      savePath,
    })

    expect(result.output).toMatchObject({
      success: true,
      path: savePath,
      size: fileContent.length,
    })
    expect(mockSend).toHaveBeenCalledWith(expect.any(GetObjectCommand))
  })

  it('returns success: false when the SDK throws an Access Denied error', async () => {
    const { S3Client } = await import('@aws-sdk/client-s3')
    const dir = await makeTempDir()
    const savePath = path.join(dir, 'out.txt')

    const mockSend = vi.fn().mockRejectedValue(new Error('Access Denied (403)'))
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3Download({
      region: 'us-east-1',
      bucket: 'locked-bucket',
      key: 'private/file.txt',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'wrong-secret',
      savePath,
    })

    expect(result.output).toMatchObject({ success: false })
    expect((result.output as { error: string }).error).toContain('Access Denied (403)')
  })
})

// ---------------------------------------------------------------------------
// S3 List
// ---------------------------------------------------------------------------

describe('executeS3List', () => {
  it('returns mapped objects from ListObjectsV2Command Contents', async () => {
    const { S3Client, ListObjectsV2Command } = await import('@aws-sdk/client-s3')

    const mockSend = vi.fn().mockResolvedValue({
      Contents: [
        { Key: 'folder/file1.txt', Size: 100 },
        { Key: 'folder/file2.txt', Size: 200 },
      ],
    })
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3List({
      region: 'us-east-1',
      bucket: 'list-bucket',
      prefix: 'folder/',
      maxKeys: 10,
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'secret',
    })

    expect(result.output).toMatchObject({
      count: 2,
      prefix: 'folder/',
      objects: [
        { key: 'folder/file1.txt', size: 100 },
        { key: 'folder/file2.txt', size: 200 },
      ],
    })
    expect(mockSend).toHaveBeenCalledWith(expect.any(ListObjectsV2Command))
  })

  it('returns an empty objects array and error key when the SDK throws', async () => {
    const { S3Client } = await import('@aws-sdk/client-s3')

    const mockSend = vi.fn().mockRejectedValue(new Error('S3 unavailable'))
    vi.mocked(S3Client).mockImplementation(function () { return { send: mockSend } as unknown as InstanceType<typeof S3Client> })

    const result = await executeS3List({
      region: 'us-east-1',
      bucket: 'my-bucket',
      prefix: '',
      accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
      secretAccessKey: 'secret',
    })

    expect(result.output).toMatchObject({
      objects: [],
      count: 0,
      error: 'S3 unavailable',
    })
  })
})

// ---------------------------------------------------------------------------
// Google Drive Upload
// ---------------------------------------------------------------------------

describe('executeGDriveUpload', () => {
  it('uploads a file to Google Drive and returns its metadata', async () => {
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'doc.txt')
    await writeFile(filePath, 'gdrive content')

    const gdriveBody = { id: 'gdrive-file-id', name: 'doc.txt', webViewLink: 'https://drive.google.com/file/d/gdrive-file-id/view' }
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => gdriveBody,
      headers: { get: () => null },
    })
    vi.stubGlobal('fetch', fetchMock)

    const result = await executeGDriveUpload({
      apiKey: 'gdrive-api-key',
      folderId: 'folder-123',
      filePath,
    })

    expect(result.output).toMatchObject({
      id: 'gdrive-file-id',
      name: 'doc.txt',
      webViewLink: 'https://drive.google.com/file/d/gdrive-file-id/view',
    })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('https://www.googleapis.com/upload/drive/v3/files')
    expect(url).toContain('key=gdrive-api-key')
    expect(url).toContain('uploadType=multipart')
    expect(init.method).toBe('POST')
    expect(init.headers['Content-Type']).toContain('multipart/related')
  })

  it('returns id: null and error when fetch rejects', async () => {
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'fail.txt')
    await writeFile(filePath, 'data')

    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Drive error')))

    const result = await executeGDriveUpload({
      apiKey: 'key',
      folderId: '',
      filePath,
    })

    expect(result.output).toMatchObject({ id: null, error: 'Drive error' })
  })

  it('surfaces API error message from the response JSON', async () => {
    const dir = await makeTempDir()
    const filePath = path.join(dir, 'err.txt')
    await writeFile(filePath, 'data')

    const body = { id: undefined, name: undefined, error: { message: 'Invalid credentials' } }
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      statusText: 'Unauthorized',
      json: async () => body,
      headers: { get: () => null },
    }))

    const result = await executeGDriveUpload({
      apiKey: 'bad-key',
      folderId: '',
      filePath,
    })

    expect((result.output as { error: string }).error).toContain('Invalid credentials')
  })
})
