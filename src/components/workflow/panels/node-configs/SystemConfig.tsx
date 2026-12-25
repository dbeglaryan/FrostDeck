// ---------------------------------------------------------------------------
// FrostDeck  -  System node config forms
// (open-program, open-url, run-script, clipboard-copy, clipboard-paste)
// ---------------------------------------------------------------------------

import {
  Input,
  Button,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui'
import { ClipboardPaste } from 'lucide-react'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// OpenProgramConfig
// ---------------------------------------------------------------------------

export function OpenProgramConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const args = (config.args as string) ?? ''
  const workingDir = (config.workingDir as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Program path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\Program Files\\..."
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select program',
              filters: [{ name: 'Executables', extensions: ['exe', 'bat', 'cmd', 'lnk'] }],
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>

      <ExpressionInput
        label="Arguments"
        value={args}
        onChange={(e) => onChange('args', e.target.value)}
        placeholder="--flag value"
      />

      {/* Working directory */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Working directory"
          value={workingDir}
          onChange={(e) => onChange('workingDir', e.target.value)}
          placeholder="Optional"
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
                title: 'Select working directory',
              })
              if (result) onChange('workingDir', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Focus-handoff controls — critical when the next node types keys */}
      <div className="rounded-small border border-edge bg-frost p-3 flex flex-col gap-3">
        <p className="text-small text-text-3">
          Focus & timing
        </p>
        <p className="text-small text-text-2 leading-relaxed">
          Windows blocks the new program from stealing focus from FrostDeck.
          If a downstream Type&nbsp;Text / Send&nbsp;Keys node needs to send
          keystrokes into the launched app, set these.
        </p>
        <div className="flex items-end gap-2">
          <ExpressionInput
            type="number"
            label="Wait after launch (ms)"
            value={String(config.waitAfterLaunch ?? '')}
            onChange={(e) => onChange('waitAfterLaunch', Number(e.target.value) || 0)}
            placeholder="0 = no wait · 1500 = typical browser"
            wrapperClassName="flex-1"
          />
        </div>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-note font-medium text-text">
              Cede focus to launched app
            </p>
            <p className="text-small text-text-3">
              Minimizes FrostDeck so the new program gets the foreground.
              Auto-on when Wait is non-zero.
            </p>
          </div>
          <Switch
            checked={config.cedeFocus === undefined ? Number(config.waitAfterLaunch ?? 0) > 0 : !!config.cedeFocus}
            onCheckedChange={(v) => onChange('cedeFocus', v)}
          />
        </div>
      </div>

      {/* Validation */}
      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Program path is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// OpenUrlConfig
// ---------------------------------------------------------------------------

export function OpenUrlConfig({ config, onChange }: ConfigProps) {
  const url = (config.url as string) ?? 'https://'
  const browser = (config.browser as string) ?? 'default'

  return (
    <div className="flex flex-col gap-4">
      <ExpressionInput
        label="URL"
        value={url}
        onChange={(e) => onChange('url', e.target.value)}
        placeholder="https://example.com"
        prefix={
          <span className="text-small text-text-3">https://</span>
        }
      />

      {/* Preview */}
      <div className="rounded-control bg-frost border border-edge px-3 py-2">
        <p className="text-small text-text-3 break-all">
          Open {url || '...'}{' '}
          {browser !== 'default' ? `in ${browser}` : ''}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// RunScriptConfig
// ---------------------------------------------------------------------------

const SHELL_OPTIONS = [
  { value: 'powershell', label: 'PowerShell' },
  { value: 'cmd', label: 'CMD' },
  { value: 'bash', label: 'Bash' },
  { value: 'python', label: 'Python' },
  { value: 'node', label: 'Node.js' },
]

export function RunScriptConfig({ config, onChange }: ConfigProps) {
  const script = (config.script as string) ?? ''
  const shell = (config.shell as string) ?? 'powershell'
  const timeout = (config.timeout as number) ?? 30000
  const workingDir = (config.workingDir as string) ?? ''

  const firstLine = script.split('\n')[0]?.trim() || '(empty)'
  const shellLabel = SHELL_OPTIONS.find((s) => s.value === shell)?.label ?? shell

  return (
    <div className="flex flex-col gap-4">
      {/* Shell tabs */}
      <Tabs value={shell} onValueChange={(v) => onChange('shell', v)}>
        <TabsList className="w-full">
          {SHELL_OPTIONS.map((s) => (
            <TabsTrigger key={s.value} value={s.value} className="flex-1 text-small">
              {s.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {/* Script textarea */}
      <ExpressionTextarea
        label="Script"
        value={script}
        onChange={(e) => onChange('script', e.target.value)}
        placeholder={
          shell === 'powershell'
            ? 'Write-Host "Hello"'
            : shell === 'python'
              ? 'print("Hello")'
              : shell === 'node'
                ? 'console.log("Hello")'
                : 'echo Hello'
        }
        className="min-h-[120px] font-mono text-note"
        autoResize
      />

      {/* Working directory */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Working directory"
          value={workingDir}
          onChange={(e) => onChange('workingDir', e.target.value)}
          placeholder="Optional"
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
                title: 'Select working directory',
              })
              if (result) onChange('workingDir', result)
            }
          }}
        >
          Browse
        </Button>
      </div>

      {/* Timeout */}
      <Input
        label="Timeout (ms)"
        type="number"
        min={0}
        value={String(timeout)}
        onChange={(e) =>
          onChange('timeout', e.target.value === '' ? 30000 : Number(e.target.value))
        }
      />

      {/* Help text */}
      <p className="text-small text-text-3 mt-0.5">Tip: Use the Play button to test this step</p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        [{shellLabel}] {firstLine}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ClipboardCopyConfig
// ---------------------------------------------------------------------------

export function ClipboardCopyConfig({ config, onChange }: ConfigProps) {
  const text = (config.text as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <ExpressionTextarea
        label="Text to copy"
        value={text}
        onChange={(e) => onChange('text', e.target.value)}
        placeholder="Text to copy to clipboard... Use {{variable}} for dynamic values"
        className="min-h-[80px]"
        autoResize
      />

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Copy: {text ? (text.length > 50 ? text.slice(0, 50) + '...' : text) : '(empty)'}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ClipboardPasteConfig
// ---------------------------------------------------------------------------

export function ClipboardPasteConfig({ config, onChange }: ConfigProps) {
  const outputVar = (config.outputVariable as string) ?? 'clipboardContent'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2.5 rounded-control bg-frost border border-edge px-3 py-3">
        <ClipboardPaste className="w-4 h-4 text-text-3 shrink-0" />
        <p className="text-small text-text-2">
          Reads the current clipboard contents and stores them in a variable.
        </p>
      </div>

      <Input
        label="Output variable"
        value={outputVar}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="clipboardContent"
      />
      <p className="text-small text-text-3 -mt-2">
        Access the clipboard text via <code className="font-mono text-accent">{`{{${outputVar || 'clipboardContent'}}}`}</code>
      </p>
    </div>
  )
}
