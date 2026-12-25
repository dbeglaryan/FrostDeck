// ---------------------------------------------------------------------------
// FrostDeck  -  File operations node config forms
// (delete-file, move-file, list-files, zip-files, upload-file, download-file)
// ---------------------------------------------------------------------------

import {
  Input,
  Button,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { PathInput } from '@/components/workflow/PathInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// DeleteFileConfig
// ---------------------------------------------------------------------------

export function DeleteFileConfig({ config, onChange }: ConfigProps) {
  const filePath = (config.path as string) ?? ''
  const recursive = (config.recursive as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File / directory path"
          value={filePath}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file-or-dir"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to delete',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Recursive (for directories)
        </span>
        <Switch
          checked={recursive}
          onCheckedChange={(v) => onChange('recursive', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {recursive
          ? 'Will delete the directory and all its contents'
          : 'Only deletes individual files or empty directories'}
      </p>

      {/* Validation */}
      {!filePath && (
        <p className="text-small text-warn mt-1">&#9888; Path is required</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Delete{recursive ? ' (recursive)' : ''}: {filePath ? (filePath.length > 40 ? '...' + filePath.slice(-37) : filePath) : '(no path selected)'}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// MoveFileConfig
// ---------------------------------------------------------------------------

export function MoveFileConfig({ config, onChange }: ConfigProps) {
  const source = (config.source as string) ?? ''
  const destination = (config.destination as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Source */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Source"
          value={source}
          onChange={(e) => onChange('source', e.target.value)}
          placeholder="C:\\path\\to\\source"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select source file',
            })
            if (result) onChange('source', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* Destination */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Destination"
          value={destination}
          onChange={(e) => onChange('destination', e.target.value)}
          placeholder="C:\\path\\to\\destination"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.saveFile({
              title: 'Select destination',
            })
            if (result) onChange('destination', result)
          }}
        >
          Save as
        </Button>
      </div>

      {/* Validation */}
      {!source && (
        <p className="text-small text-warn mt-1">&#9888; Source path is required</p>
      )}
      {!destination && (
        <p className="text-small text-warn mt-1">&#9888; Destination path is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ListFilesConfig
// ---------------------------------------------------------------------------

export function ListFilesConfig({ config, onChange }: ConfigProps) {
  const directory = (config.directory as string) ?? ''
  const pattern = (config.pattern as string) ?? '*'
  const recursive = (config.recursive as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      {/* Directory */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Directory"
          value={directory}
          onChange={(e) => onChange('directory', e.target.value)}
          placeholder="C:\\path\\to\\directory"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (window.api.dialog.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select directory',
              })
              if (result) onChange('directory', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Pattern */}
      <Input
        label="Pattern"
        value={pattern}
        onChange={(e) => onChange('pattern', e.target.value)}
        placeholder="*.txt, *.*, report*"
      />
      <p className="text-small text-text-3 -mt-2">
        Use * as wildcard, ? for single character
      </p>

      {/* Recursive */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Recursive
        </span>
        <Switch
          checked={recursive}
          onCheckedChange={(v) => onChange('recursive', v)}
        />
      </div>

      {/* Validation */}
      {!directory && (
        <p className="text-small text-warn mt-1">&#9888; Directory path is required</p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        List {pattern} in {directory || '(no dir)'}{recursive ? ' (recursive)' : ''}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ZipFilesConfig
// ---------------------------------------------------------------------------

export function ZipFilesConfig({ config, onChange }: ConfigProps) {
  const files = (config.files as string) ?? ''
  const outputPath = (config.outputPath as string) ?? ''
  const action = (config.action as string) ?? 'compress'

  return (
    <div className="flex flex-col gap-4">
      {/* Action */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="compress">Compress</SelectItem>
            <SelectItem value="extract">Extract</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Files / Archive path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label={action === 'extract' ? 'Archive path' : 'Files / folder to compress'}
          value={files}
          onChange={(e) => onChange('files', e.target.value)}
          placeholder={action === 'extract' ? 'C:\\path\\to\\archive.zip' : 'C:\\path\\to\\files'}
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: action === 'extract' ? 'Select archive' : 'Select files',
            })
            if (result) onChange('files', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* Output */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label={action === 'extract' ? 'Extract to' : 'Output archive path'}
          value={outputPath}
          onChange={(e) => onChange('outputPath', e.target.value)}
          placeholder={action === 'extract' ? 'C:\\path\\to\\output' : 'C:\\path\\to\\output.zip'}
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            if (action === 'extract' && window.api.dialog.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select extraction destination',
              })
              if (result) onChange('outputPath', result)
            } else {
              const result = await window.api.dialog.saveFile({
                title: 'Save archive as',
              })
              if (result) onChange('outputPath', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Validation */}
      {!files && (
        <p className="text-small text-warn mt-1">
          &#9888; {action === 'extract' ? 'Archive path' : 'Files path'} is required
        </p>
      )}
      {!outputPath && (
        <p className="text-small text-warn mt-1">
          &#9888; {action === 'extract' ? 'Extract destination' : 'Output path'} is required
        </p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        {action === 'extract' ? 'Extract' : 'Compress'}{' '}
        {files ? (files.length > 30 ? '...' + files.slice(-27) : files) : '(not set)'}{' '}
        &rarr; {outputPath ? (outputPath.length > 30 ? '...' + outputPath.slice(-27) : outputPath) : '(not set)'}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// UploadFileConfig
// ---------------------------------------------------------------------------

export function UploadFileConfig({ config, onChange }: ConfigProps) {
  // This node performs an HTTP multipart/form-data upload (POST/PUT a local
  // file to a URL). For SFTP/FTP transfers use the dedicated "FTP Transfer"
  // node instead. Fields mirror exactly what the runner reads.
  const url = (config.url as string) ?? ''
  const filePath = (config.filePath as string) ?? (config.path as string) ?? ''
  const fieldName = (config.fieldName as string) ?? 'file'
  const method = (config.method as string) ?? 'POST'
  const headers = (config.headers as Record<string, string>) ?? {}

  return (
    <div className="flex flex-col gap-4">
      {/* Upload URL — supports {{expressions}} */}
      <ExpressionInput
        label="Upload URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://api.example.com/upload, or  {{secrets.UPLOAD_URL}}"
      />

      {/* Local file to upload */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File to upload"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\file, or  {{nodeOutputs.prev.savePath}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to upload',
            })
            if (result) onChange('filePath', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* Method + form field name */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col gap-1.5">
          <label className="text-note font-medium text-text-2">
            Method
          </label>
          <Select value={method} onValueChange={(v) => onChange('method', v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="POST">POST</SelectItem>
              <SelectItem value="PUT">PUT</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <Input
          label="Form field name"
          value={fieldName}
          onChange={(e) => onChange('fieldName', e.target.value)}
          placeholder="file"
        />
      </div>

      {/* Optional custom headers (Bearer tokens, etc.) */}
      <details className="group">
        <summary className="cursor-pointer text-small text-text-3 select-none">
          Custom headers (optional)
        </summary>
        <div className="mt-2 flex flex-col gap-1.5">
          {Object.entries(headers).map(([k, v], idx) => (
            <div key={idx} className="grid grid-cols-[1fr_2fr_auto] gap-1">
              <Input
                value={k}
                placeholder="Header name"
                onChange={(e) => {
                  const next = { ...headers }
                  delete next[k]
                  next[e.target.value] = v
                  onChange('headers', next)
                }}
              />
              <Input
                value={v}
                placeholder="Value (supports {{secrets.FOO}})"
                onChange={(e) => onChange('headers', { ...headers, [k]: e.target.value })}
              />
              <button
                type="button"
                onClick={() => { const next = { ...headers }; delete next[k]; onChange('headers', next) }}
                className="text-small text-text-3 hover:text-danger px-1"
              >
                ×
              </button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={() => onChange('headers', { ...headers, '': '' })}
          >
            + Add header
          </Button>
        </div>
      </details>

      {/* Validation */}
      {(!url || !filePath) && (
        <p className="text-small text-warn mt-1">
          &#9888; {!url ? 'Upload URL is required' : 'A file to upload is required'}
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// DownloadFileConfig
// ---------------------------------------------------------------------------

export function DownloadFileConfig({ config, onChange }: ConfigProps) {
  const url = (config.url as string) ?? ''
  const savePath = (config.savePath as string) ?? ''
  const autoFilename = (config.autoFilename as boolean) ?? false
  const headers = (config.headers as Record<string, string>) ?? {}

  // Pipe shortcut: show a hint when the URL references an upstream node
  // known to produce an imageUrl (e.g. qr-code-generate).
  const isPiped = /\{\{[^}]+\.(imageUrl|url|fileUrl)\b/.test(url)

  return (
    <div className="flex flex-col gap-4">
      {/* URL — supports {{expressions}} like {{nodeOutputs.qrNodeId.imageUrl}} */}
      <ExpressionInput
        label="URL to download"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://example.com/file.pdf, or  {{nodeOutputs.qr.imageUrl}}"
      />
      {isPiped && (
        <p className="-mt-2 text-small text-text-3">
          ✓ Wired to an upstream URL. The file will be fetched at runtime.
        </p>
      )}

      {/* Save path — native Save-As dialog */}
      <PathInput
        label="Save to"
        mode={autoFilename ? 'open-directory' : 'save-file'}
        value={savePath}
        onChange={(v) => onChange('savePath', v)}
        dialogTitle={autoFilename ? 'Choose destination folder' : 'Save downloaded file as'}
        placeholder={autoFilename ? '{{_downloads}}' : '{{_downloads}}/file.pdf'}
      />

      {/* Derive filename from URL */}
      <div className="flex items-center justify-between">
        <div>
          <p className="text-note font-medium text-text">
            Auto-name the file
          </p>
          <p className="text-small text-text-3">
            Use the URL's filename (e.g. <code className="font-mono">report.pdf</code>) or the server's
            Content-Disposition header. Leave off to use the exact Save path.
          </p>
        </div>
        <Switch
          checked={autoFilename}
          onCheckedChange={(v) => onChange('autoFilename', !!v)}
        />
      </div>

      {/* Optional custom headers (Bearer tokens, User-Agent, etc.) */}
      <details className="group">
        <summary className="cursor-pointer text-small text-text-3 select-none">
          Custom headers (optional)
        </summary>
        <div className="mt-2 flex flex-col gap-1.5">
          {Object.entries(headers).map(([k, v], idx) => (
            <div key={idx} className="grid grid-cols-[1fr_2fr_auto] gap-1">
              <Input
                value={k}
                placeholder="Header name"
                onChange={(e) => {
                  const next = { ...headers }
                  delete next[k]
                  next[e.target.value] = v
                  onChange('headers', next)
                }}
              />
              <Input
                value={v}
                placeholder="Value (supports {{secrets.FOO}})"
                onChange={(e) => onChange('headers', { ...headers, [k]: e.target.value })}
              />
              <button
                type="button"
                onClick={() => { const next = { ...headers }; delete next[k]; onChange('headers', next) }}
                className="text-small text-text-3 hover:text-danger px-1"
              >
                ×
              </button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={() => onChange('headers', { ...headers, '': '' })}
          >
            + Add header
          </Button>
        </div>
      </details>

      <p className="text-small text-text-3">
        Need SFTP / FTP instead? Use the <strong>FTP transfer</strong> node.
      </p>
    </div>
  )
}
