// ---------------------------------------------------------------------------
// FrostDeck  -  Cloud Storage node config forms (placeholders)
// (s3-upload, s3-download, s3-list, gdrive-upload)
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { CredentialSelector } from '@/components/workflow/shared/CredentialSelector'
import { ResolutionPreview } from '@/components/workflow/ResolutionPreview'
import { useLivePreview } from '@/hooks/useLivePreview'
import { parseS3Url, parseGDriveUrl } from '@/lib/url-parsers'
import {
  CloudUpload,
  CloudDownload,
  FolderSearch,
  HardDrive,
} from 'lucide-react'
import { ServiceBanner } from '@/components/workflow/shared/ServiceBanner'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Reusable: API key field with secrets hint
// ---------------------------------------------------------------------------

function ApiKeyField({
  label,
  value,
  onChange,
  placeholder,
  helpText,
  oauthProvider,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder: string
  helpText: string
  oauthProvider?: 'slack' | 'github' | 'google' | 'notion'
}) {
  const suggestedKey = placeholder
    .replace(/.*\{\{secrets\./, '')
    .replace(/\}\}.*/, '')
    .replace(/[^A-Z0-9_]/gi, '')
    .toUpperCase()
  return (
    <CredentialSelector
      label={label}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      serviceHint={helpText}
      suggestedKeyName={suggestedKey || undefined}
      oauthProvider={oauthProvider}
    />
  )
}

// ---------------------------------------------------------------------------
// Reusable: Test connection button (placeholder)
// ---------------------------------------------------------------------------

// TestConnectionButton removed — non-functional placeholder

// ---------------------------------------------------------------------------
// Reusable: Preview box
// ---------------------------------------------------------------------------

function PreviewBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-2">
      <div className="text-small text-text-3 font-mono break-all">
        {children}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reusable: S3 URL paste field (auto-fills bucket/key/region)
// ---------------------------------------------------------------------------

function S3UrlPasteField({
  onResolved,
}: {
  onResolved: (parts: { bucket: string; key: string; region?: string }) => void
}) {
  const [urlPaste, setUrlPaste] = useState('')
  const { status, result } = useLivePreview(
    urlPaste,
    (raw) => parseS3Url(raw),
    { debounceMs: 250 },
  )

  useEffect(() => {
    if (result?.bucket && result?.key) {
      onResolved({ bucket: result.bucket, key: result.key, region: result.region })
    }

  }, [result])

  return (
    <div className="flex flex-col gap-1">
      <ExpressionInput
        label="Paste S3 URL or bucket/key"
        value={urlPaste}
        onChange={(e) => setUrlPaste(e.target.value)}
        placeholder="s3://bucket/key or https://bucket.s3.amazonaws.com/key"
        className="font-mono text-note"
      />
      <ResolutionPreview
        status={status}
        result={result}
        formatResult={(r) => `s3://${r.bucket}/${r.key}${r.region ? ` (${r.region})` : ''}`}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Reusable: Google Drive URL paste field (auto-fills fileId or folderId)
// ---------------------------------------------------------------------------

function GDriveUrlPasteField({
  onResolved,
}: {
  onResolved: (parts: { fileId?: string; folderId?: string }) => void
}) {
  const [urlPaste, setUrlPaste] = useState('')
  const { status, result } = useLivePreview(
    urlPaste,
    (raw) => parseGDriveUrl(raw),
    { debounceMs: 250 },
  )

  useEffect(() => {
    if (result?.fileId || result?.folderId) {
      onResolved({ fileId: result.fileId, folderId: result.folderId })
    }

  }, [result])

  return (
    <div className="flex flex-col gap-1">
      <ExpressionInput
        label="Paste Google Drive URL or ID"
        value={urlPaste}
        onChange={(e) => setUrlPaste(e.target.value)}
        placeholder="https://drive.google.com/drive/folders/... or file/d/<id>/view"
        className="font-mono text-note"
      />
      <ResolutionPreview
        status={status}
        result={result}
        formatResult={(r) => {
          if (r.folderId) return `folder: ${r.folderId.slice(0, 14)}...`
          if (r.fileId) return `file: ${r.fileId.slice(0, 14)}...`
          return ''
        }}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Service colors
// ---------------------------------------------------------------------------

const SERVICE_COLORS = {
  s3: 'var(--fr-text-2)',
  gdrive: 'var(--fr-text-2)',
}

// ---------------------------------------------------------------------------
// AWS region list (common)
// ---------------------------------------------------------------------------

const AWS_REGIONS = [
  { value: 'us-east-1', label: 'US East (N. Virginia)' },
  { value: 'us-east-2', label: 'US East (Ohio)' },
  { value: 'us-west-1', label: 'US West (N. California)' },
  { value: 'us-west-2', label: 'US West (Oregon)' },
  { value: 'eu-west-1', label: 'EU (Ireland)' },
  { value: 'eu-west-2', label: 'EU (London)' },
  { value: 'eu-central-1', label: 'EU (Frankfurt)' },
  { value: 'ap-southeast-1', label: 'Asia Pacific (Singapore)' },
  { value: 'ap-southeast-2', label: 'Asia Pacific (Sydney)' },
  { value: 'ap-northeast-1', label: 'Asia Pacific (Tokyo)' },
]

// ---------------------------------------------------------------------------
// Reusable: S3 credentials fields
// ---------------------------------------------------------------------------

function S3CredentialFields({
  config,
  onChange,
}: ConfigProps) {
  const accessKeyId = (config.accessKeyId as string) ?? ''
  const secretAccessKey = (config.secretAccessKey as string) ?? ''
  const region = (config.region as string) ?? 'us-east-1'

  return (
    <>
      <ApiKeyField
        label="Access key ID"
        value={accessKeyId}
        onChange={(v) => onChange('accessKeyId', v)}
        placeholder="Use {{secrets.AWS_ACCESS_KEY_ID}}"
        helpText="Create IAM credentials at console.aws.amazon.com/iam"
      />

      <ApiKeyField
        label="Secret access key"
        value={secretAccessKey}
        onChange={(v) => onChange('secretAccessKey', v)}
        placeholder="Use {{secrets.AWS_SECRET_ACCESS_KEY}}"
        helpText="Keep this key secret and never commit to source control"
      />

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Region
        </label>
        <Select value={region} onValueChange={(v) => onChange('region', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AWS_REGIONS.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.value} ({r.label})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </>
  )
}

// ---------------------------------------------------------------------------
// 1. S3UploadConfig
// ---------------------------------------------------------------------------

export function S3UploadConfig({ config, onChange }: ConfigProps) {
  const bucket = (config.bucket as string) ?? ''
  const key = (config.key as string) ?? ''
  const filePath = (config.filePath as string) ?? ''
  const contentType = (config.contentType as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={CloudUpload}
        service="Amazon S3 - Upload"
        description="Upload a file to an S3 bucket"
      />

      <S3CredentialFields config={config} onChange={onChange} />

      <S3UrlPasteField
        onResolved={(parts) => {
          onChange('bucket', parts.bucket)
          onChange('key', parts.key)
          if (parts.region) onChange('region', parts.region)
        }}
      />

      <ExpressionInput
        label="Bucket"
        value={bucket}
        onChange={(e) => onChange('bucket', e.target.value)}
        placeholder="my-bucket-name or {{bucket}}"
        className="font-mono text-note"
      />

      <ExpressionInput
        label="Key (path)"
        value={key}
        onChange={(e) => onChange('key', e.target.value)}
        placeholder="uploads/{{filename}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        The object key (file path) within the bucket
      </p>

      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Local file path"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\file.pdf or {{variable}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.openFile) {
              const result = await window.api.dialog.openFile({
                title: 'Select file to upload',
              })
              if (result) onChange('filePath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      <ExpressionInput
        label="Content type (optional)"
        value={contentType}
        onChange={(e) => onChange('contentType', e.target.value)}
        placeholder="auto-detect, application/pdf, or {{mimeType}}"
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="uploadResult"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.s3, fontWeight: 600 }}>S3</span>{' '}
        Upload {filePath ? (filePath.length > 20 ? '...' + filePath.slice(-17) : filePath) : '(no file)'} -&gt; s3://{bucket || '...'}/{key || '...'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 2. S3DownloadConfig
// ---------------------------------------------------------------------------

export function S3DownloadConfig({ config, onChange }: ConfigProps) {
  const bucket = (config.bucket as string) ?? ''
  const key = (config.key as string) ?? ''
  const savePath = (config.savePath as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={CloudDownload}
        service="Amazon S3 - Download"
        description="Download a file from an S3 bucket"
      />

      <S3CredentialFields config={config} onChange={onChange} />

      <S3UrlPasteField
        onResolved={(parts) => {
          onChange('bucket', parts.bucket)
          onChange('key', parts.key)
          if (parts.region) onChange('region', parts.region)
        }}
      />

      <ExpressionInput
        label="Bucket"
        value={bucket}
        onChange={(e) => onChange('bucket', e.target.value)}
        placeholder="my-bucket-name or {{bucket}}"
        className="font-mono text-note"
      />

      <ExpressionInput
        label="Key (path)"
        value={key}
        onChange={(e) => onChange('key', e.target.value)}
        placeholder="uploads/report.pdf"
        className="font-mono text-note"
      />

      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Save to"
          value={savePath}
          onChange={(e) => onChange('savePath', e.target.value)}
          placeholder="C:\\downloads\\report.pdf or {{variable}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.saveFile) {
              const result = await window.api.dialog.saveFile({
                title: 'Save downloaded file',
              })
              if (result) onChange('savePath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="downloadResult"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.s3, fontWeight: 600 }}>S3</span>{' '}
        Download s3://{bucket || '...'}/{key || '...'} -&gt; {savePath ? (savePath.length > 20 ? '...' + savePath.slice(-17) : savePath) : '(no path)'}
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 3. S3ListConfig
// ---------------------------------------------------------------------------

export function S3ListConfig({ config, onChange }: ConfigProps) {
  const bucket = (config.bucket as string) ?? ''
  const prefix = (config.prefix as string) ?? ''
  const maxKeys = (config.maxKeys as number) ?? 1000
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={FolderSearch}
        service="Amazon S3 - List Objects"
        description="List objects in an S3 bucket"
      />

      <S3CredentialFields config={config} onChange={onChange} />

      <S3UrlPasteField
        onResolved={(parts) => {
          onChange('bucket', parts.bucket)
          // For list, the "key" becomes a natural prefix
          onChange('prefix', parts.key)
          if (parts.region) onChange('region', parts.region)
        }}
      />

      <ExpressionInput
        label="Bucket"
        value={bucket}
        onChange={(e) => onChange('bucket', e.target.value)}
        placeholder="my-bucket-name or {{bucket}}"
        className="font-mono text-note"
      />

      <ExpressionInput
        label="Prefix filter"
        value={prefix}
        onChange={(e) => onChange('prefix', e.target.value)}
        placeholder="uploads/, reports/{{year}}/, or {{prefix}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Only list objects whose key starts with this prefix
      </p>

      <Input
        label="Max keys"
        type="number"
        min={1}
        max={10000}
        value={String(maxKeys)}
        onChange={(e) => onChange('maxKeys', e.target.value === '' ? 1000 : Number(e.target.value))}
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="s3Objects"
      />
      {outputVariable && (
        <p className="text-small text-text-3 -mt-2 font-mono">
          Access as: {'{{'}
          {outputVariable}
          {'}}'}
          .objects, .count, .truncated
        </p>
      )}


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.s3, fontWeight: 600 }}>S3</span>{' '}
        List s3://{bucket || '...'}/{prefix || '*'} (max {maxKeys})
      </PreviewBox>
    </div>
  )
}

// ---------------------------------------------------------------------------
// 4. GDriveUploadConfig
// ---------------------------------------------------------------------------

export function GDriveUploadConfig({ config, onChange }: ConfigProps) {
  const apiKey = (config.apiKey as string) ?? ''
  const folderId = (config.folderId as string) ?? ''
  const filePath = (config.filePath as string) ?? ''
  const fileName = (config.fileName as string) ?? ''
  const mimeType = (config.mimeType as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ServiceBanner
        icon={HardDrive}
        service="Google Drive - Upload"
        description="Upload a file to Google Drive"
      />

      <ApiKeyField
        label="API key / service account"
        value={apiKey}
        onChange={(v) => onChange('apiKey', v)}
        placeholder="Use {{secrets.GOOGLE_API_KEY}}"
        helpText="Create credentials at console.cloud.google.com with Drive API enabled"
        oauthProvider="google"
      />

      <GDriveUrlPasteField
        onResolved={(parts) => {
          if (parts.folderId) onChange('folderId', parts.folderId)
          if (parts.fileId) onChange('fileId', parts.fileId)
        }}
      />

      <ExpressionInput
        label="Folder ID"
        value={folderId}
        onChange={(e) => onChange('folderId', e.target.value)}
        placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs or {{folderId}}"
        className="font-mono text-note"
      />
      <p className="text-small text-text-3 -mt-2">
        Found in the folder URL after /folders/. Leave empty for root.
      </p>

      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Local file path"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\file.pdf or {{variable}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api?.dialog?.openFile) {
              const result = await window.api.dialog.openFile({
                title: 'Select file to upload',
              })
              if (result) onChange('filePath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      <ExpressionInput
        label="File name override (optional)"
        value={fileName}
        onChange={(e) => onChange('fileName', e.target.value)}
        placeholder="report-{{date}}.pdf"
      />
      <p className="text-small text-text-3 -mt-2">
        Leave empty to use the original file name
      </p>

      <ExpressionInput
        label="MIME type (optional)"
        value={mimeType}
        onChange={(e) => onChange('mimeType', e.target.value)}
        placeholder="auto-detect, application/pdf, or {{mimeType}}"
      />

      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="driveResult"
      />


      <PreviewBox>
        <span style={{ color: SERVICE_COLORS.gdrive, fontWeight: 600 }}>Drive</span>{' '}
        Upload {filePath ? (filePath.length > 20 ? '...' + filePath.slice(-17) : filePath) : '(no file)'}
        {fileName ? ` as "${fileName}"` : ''}
        {folderId ? ` to folder ${folderId.slice(0, 8)}...` : ' to root'}
      </PreviewBox>
    </div>
  )
}
