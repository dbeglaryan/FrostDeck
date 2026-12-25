// ---------------------------------------------------------------------------
// FrostDeck  -  File node config forms (read-file, write-file, copy-file)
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
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// ReadFileConfig
// ---------------------------------------------------------------------------

export function ReadFileConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const encoding = (config.encoding as string) ?? 'utf-8'
  const outputVariable = (config.outputVariable as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file.txt"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to read',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* Encoding */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Encoding
        </label>
        <Select value={encoding} onValueChange={(v) => onChange('encoding', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="utf-8">UTF-8</SelectItem>
            <SelectItem value="ascii">ASCII</SelectItem>
            <SelectItem value="base64">Base64</SelectItem>
            <SelectItem value="binary">Binary</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Validation */}
      {!path && (
        <p className="text-small text-warn mt-1">&#9888; File path is required</p>
      )}

      {/* Output variable */}
      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="fileContent"
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Read {encoding} from: {path ? (path.length > 40 ? '...' + path.slice(-37) : path) : '(no file selected)'}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// WriteFileConfig
// ---------------------------------------------------------------------------

export function WriteFileConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const content = (config.content as string) ?? ''
  const append = (config.append as boolean) ?? false

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\output.txt"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.saveFile({
              title: 'Save file as',
            })
            if (result) onChange('path', result)
          }}
        >
          Save as
        </Button>
      </div>

      {/* Content */}
      <ExpressionTextarea
        label="Content"
        value={content}
        onChange={(e) => onChange('content', e.target.value)}
        placeholder="Content to write... Use {{variable}} for dynamic values"
        className="min-h-[80px]"
        autoResize
      />

      {/* Mode */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          {append ? 'Append' : 'Overwrite'}
        </span>
        <Switch
          checked={append}
          onCheckedChange={(v) => onChange('append', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {append
          ? 'New content will be added to the end of the file'
          : 'File will be replaced with new content'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// CopyFileConfig
// ---------------------------------------------------------------------------

export function CopyFileConfig({ config, onChange }: ConfigProps) {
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
            if (window.api.dialog.openDirectory) {
              const result = await window.api.dialog.openDirectory({
                title: 'Select destination folder',
              })
              if (result) onChange('destination', result)
            }
          }}
        >
          Browse
        </Button>
      </div>
    </div>
  )
}
