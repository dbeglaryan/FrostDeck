import { basename } from 'path'
import { readFile, writeFile } from 'fs/promises'
import { Readable } from 'stream'
import { S3Client, PutObjectCommand, GetObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import {
  assertSafeWorkflowPath,
  assertSafeWorkflowUrl,
} from '../workflow-execution-guards'
import type { WorkflowExecutorResult } from './types'

export async function executeDiscordSendMessage(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const webhookUrl = assertSafeWorkflowUrl(String(config.webhookUrl ?? ''), 'Discord webhook URL')
  const message = String(config.message ?? '')
  const username = config.username ? String(config.username) : undefined
  const body: Record<string, unknown> = { content: message }
  if (username) body.username = username
  if (config.avatarUrl) body.avatar_url = String(config.avatarUrl)
  if (config.embedTitle && config.useEmbed !== false) {
    body.embeds = [{ title: String(config.embedTitle), description: String(config.embedDescription ?? ''), color: parseInt(String(config.embedColor ?? '0').replace('#', ''), 16) }]
  }
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { output: { success: res.ok, status: res.status }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { success: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeTelegramSendMessage(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const token = String(config.botToken ?? '')
  const chatId = String(config.chatId ?? '')
  const text = String(config.message ?? '')
  const parseMode = String(config.parseMode ?? 'HTML')
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: parseMode, disable_notification: config.disableNotification === true }),
    })
    const data = await res.json()
    return { output: { ok: data.ok, messageId: data.result?.message_id, chatId }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { ok: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeTeamsSendMessage(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const webhookUrl = assertSafeWorkflowUrl(String(config.webhookUrl ?? ''), 'Teams webhook URL')
  const message = String(config.message ?? '')
  const body: Record<string, unknown> = config.useAdaptiveCard
    ? { type: 'message', attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', content: { type: 'AdaptiveCard', body: [{ type: 'TextBlock', text: String(config.cardTitle ?? ''), weight: 'bolder', size: 'medium' }, ...(config.cardSubtitle ? [{ type: 'TextBlock', text: String(config.cardSubtitle), isSubtle: true, wrap: true }] : []), { type: 'TextBlock', text: message, wrap: true }], '$schema': 'http://adaptivecards.io/schemas/adaptive-card.json', version: '1.4' } }] }
    : { text: message }
  try {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    return { output: { success: res.ok, status: res.status }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { success: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeSmsSend(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const accountSid = String(config.accountSid ?? '')
  const authToken = String(config.authToken ?? '')
  const from = String(config.from ?? '')
  const to = String(config.to ?? '')
  const body = String(config.message ?? '')
  try {
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`, {
      method: 'POST',
      headers: { 'Authorization': 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ From: from, To: to, Body: body }).toString(),
    })
    const data = await res.json()
    return { output: { sid: data.sid, status: data.status, to: data.to, error: data.error_message || null }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { sid: null, status: 'failed', error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executePushNotification(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const service = String(config.service ?? 'pushover')
  const apiKey = String(config.apiKey ?? '')
  const title = String(config.title ?? '')
  const message = String(config.message ?? '')
  try {
    if (service === 'pushbullet') {
      const res = await fetch('https://api.pushbullet.com/v2/pushes', {
        method: 'POST', headers: { 'Access-Token': apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify(config.url
          ? { type: 'link', title, body: message, url: String(config.url) }
          : { type: 'note', title, body: message }),
      })
      const data = await res.json()
      return { output: { success: res.ok, iden: data.iden }, activeHandle: undefined }
    }

    const userKey = String(config.userKey ?? '')
    const res = await fetch('https://api.pushover.net/1/messages.json', {
      method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: apiKey, user: userKey, title, message, priority: String(config.priority ?? '0'), ...(config.url ? { url: String(config.url) } : {}) }).toString(),
    })
    const data = await res.json()
    return { output: { success: data.status === 1, receipt: data.receipt || null }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { success: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeS3Upload(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const region = String(config.region ?? 'us-east-1')
  const bucket = String(config.bucket ?? '')
  const key = String(config.key ?? '')
  const filePath = String(config.filePath ?? '')
  try {
    const safeFilePath = assertSafeWorkflowPath(filePath, 'S3 upload file path')
    const fileData = await readFile(safeFilePath)
    const client = new S3Client({
      region,
      credentials: {
        accessKeyId: String(config.accessKeyId ?? ''),
        secretAccessKey: String(config.secretAccessKey ?? ''),
      },
    })
    const result = await client.send(new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fileData,
      ContentType: String(config.contentType ?? 'application/octet-stream'),
    }))
    return { output: { success: true, key, bucket, etag: result.ETag ?? '', status: 200 }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { success: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeS3Download(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const region = String(config.region ?? 'us-east-1')
  const bucket = String(config.bucket ?? '')
  const key = String(config.key ?? '')
  const savePath = String(config.savePath ?? '')
  try {
    const safeSavePath = assertSafeWorkflowPath(savePath, 'S3 download save path')
    const client = new S3Client({
      region,
      credentials: {
        accessKeyId: String(config.accessKeyId ?? ''),
        secretAccessKey: String(config.secretAccessKey ?? ''),
      },
    })
    const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }))
    const stream = result.Body as Readable
    const chunks: Buffer[] = []
    for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
    const buffer = Buffer.concat(chunks)
    await writeFile(safeSavePath, buffer)
    return { output: { success: true, path: safeSavePath, size: buffer.length }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { success: false, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeS3List(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const region = String(config.region ?? 'us-east-1')
  const bucket = String(config.bucket ?? '')
  const prefix = String(config.prefix ?? '')
  const maxKeys = Number(config.maxKeys ?? 1000)
  try {
    const client = new S3Client({
      region,
      credentials: {
        accessKeyId: String(config.accessKeyId ?? ''),
        secretAccessKey: String(config.secretAccessKey ?? ''),
      },
    })
    const result = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, MaxKeys: maxKeys }))
    const objects = (result.Contents ?? []).map(item => ({ key: item.Key ?? '', size: item.Size ?? 0 }))
    return { output: { objects, count: objects.length, prefix }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { objects: [], count: 0, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

export async function executeGDriveUpload(config: Record<string, unknown>): Promise<WorkflowExecutorResult> {
  const accessToken = String(config.accessToken ?? config.secretKey ?? '')
  const apiKey = String(config.apiKey ?? '')
  const folderId = String(config.folderId ?? '')
  const filePath = String(config.filePath ?? '')
  const safeFilePath = assertSafeWorkflowPath(filePath, 'Google Drive upload file path')
  const fileName = String(config.fileName || basename(safeFilePath))
  try {
    const fileData = await readFile(safeFilePath)
    const metadata = JSON.stringify({ name: fileName, parents: folderId ? [folderId] : [] })
    const boundary = '---frostdeck' + Date.now()
    const bodyPrefix = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${String(config.mimeType ?? 'application/octet-stream')}\r\n\r\n`
    const parts = [Buffer.from(bodyPrefix), fileData, Buffer.from(`\r\n--${boundary}--`)]

    // Use OAuth token if available, otherwise fall back to API key
    let res: Response
    if (accessToken) {
      const uploadUrl = `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`
      res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
          'Authorization': `Bearer ${accessToken}`,
        },
        body: Buffer.concat(parts),
      })
    } else {
      res = await fetch(`https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: Buffer.concat(parts),
      })
    }

    const data = await res.json()
    if (!res.ok || data.error) {
      const apiMsg = data.error?.message ? `: ${data.error.message}` : ''
      return { output: { id: null, error: `Google Drive upload failed${apiMsg}.` }, activeHandle: undefined }
    }
    return { output: { id: data.id, name: data.name, webViewLink: data.webViewLink ?? '', error: data.error?.message }, activeHandle: undefined }
  } catch (err: unknown) {
    return { output: { id: null, error: err instanceof Error ? err.message : String(err) }, activeHandle: undefined }
  }
}

