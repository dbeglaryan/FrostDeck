// ---------------------------------------------------------------------------
// FrostDeck  -  Screen & Image node config forms
// (screenshot, find-image, ocr-read, pixel-color)
// ---------------------------------------------------------------------------

import {
  Input,
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Slider,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// ScreenshotConfig
// ---------------------------------------------------------------------------

export function ScreenshotConfig({ config, onChange }: ConfigProps) {
  const region = (config.region as string) ?? 'full'
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const width = (config.width as number) ?? 1920
  const height = (config.height as number) ?? 1080
  const savePath = (config.savePath as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Region
        </label>
        <Select value={region} onValueChange={(v) => onChange('region', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="full">Full screen</SelectItem>
            <SelectItem value="window">Active window</SelectItem>
            <SelectItem value="custom">Custom region</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {region === 'custom' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="X"
              type="number"
              min={0}
              value={String(x)}
              onChange={(e) => onChange('x', Number(e.target.value))}
            />
            <Input
              label="Y"
              type="number"
              min={0}
              value={String(y)}
              onChange={(e) => onChange('y', Number(e.target.value))}
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Width"
              type="number"
              min={1}
              value={String(width)}
              onChange={(e) => onChange('width', Number(e.target.value))}
            />
            <Input
              label="Height"
              type="number"
              min={1}
              value={String(height)}
              onChange={(e) => onChange('height', Number(e.target.value))}
            />
          </div>
          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={async () => {
              const result = await window.api.screen.pickCoordinate()
              if (result) {
                onChange('x', result.x)
                onChange('y', result.y)
              }
            }}
          >
            Pick region start
          </Button>
        </>
      )}

      {/* Save path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Save path (optional)"
          value={savePath}
          onChange={(e) => onChange('savePath', e.target.value)}
          placeholder="Leave empty for temp file or use {{savePath}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.saveFile({
              title: 'Save screenshot as',
              filters: [{ name: 'Images', extensions: ['png'] }],
            })
            if (result) onChange('savePath', result)
          }}
        >
          Browse
        </Button>
      </div>

      <p className="text-small text-text-3 mt-0.5">
        Saved as PNG format. Estimated size: ~0.5 - 5 MB depending on resolution and content.
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Capture {region === 'full' ? 'full screen' : region === 'window' ? 'active window' : `region (${x},${y}) ${width}x${height}`}
          {savePath ? ` \u2192 ${savePath}` : ' \u2192 temp file'}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FindImageConfig
// ---------------------------------------------------------------------------

export function FindImageConfig({ config, onChange }: ConfigProps) {
  const imagePath = (config.imagePath as string) ?? ''
  const confidence = (config.confidence as number) ?? 0.8

  return (
    <div className="flex flex-col gap-4">
      {/* Image path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Reference image"
          value={imagePath}
          onChange={(e) => onChange('imagePath', e.target.value)}
          placeholder="Path to reference image or {{imagePath}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select reference image',
              filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'bmp'] }],
            })
            if (result) onChange('imagePath', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3 mt-0.5">
        Supported formats: PNG, JPG, JPEG, BMP
      </p>

      {/* Confidence slider */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label className="text-note font-medium text-text-2">
            Confidence threshold
          </label>
          <span className="text-small font-mono text-text-3">
            {Math.round(confidence * 100)}%
          </span>
        </div>
        <Slider
          value={[confidence]}
          onValueChange={(v) => onChange('confidence', v[0])}
          min={0.1}
          max={1.0}
          step={0.05}
        />
        <div className="flex items-center justify-between text-small text-text-3">
          <span>Loose (0.1)</span>
          <span>Exact (1.0)</span>
        </div>
      </div>

      <p className="text-small text-text-3 leading-relaxed">
        Looks at the main screen only. The picture must have the same size as on the screen.
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p className="truncate">
          Find {imagePath ? imagePath.split(/[/\\]/).pop() : '...'} ({'\u2265'}{Math.round(confidence * 100)}% match)
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// OCRConfig
// ---------------------------------------------------------------------------

export function OCRConfig({ config, onChange }: ConfigProps) {
  const scope = (config.scope as string) || 'region'
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const width = (config.width as number) ?? 500
  const height = (config.height as number) ?? 100
  const windowMatch = (config.windowMatch as string) ?? ''
  const displayIndex = config.displayIndex === undefined || config.displayIndex === '' ? '' : String(config.displayIndex)

  return (
    <div className="flex flex-col gap-4">
      {/* Scope selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Capture target
        </label>
        <div className="grid grid-cols-3 gap-1.5">
          {[
            { value: 'region', label: 'Region', hint: 'Fixed x/y/w/h' },
            { value: 'window', label: 'Window', hint: 'Match by title or process' },
            { value: 'display', label: 'Display', hint: 'Whole monitor by index' },
          ].map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange('scope', opt.value)}
              className={`rounded-small px-2 py-2 text-small border transition-colors text-left ${
                scope === opt.value
                  ? 'bg-clear border-control text-text'
                  : 'border-edge hover:border-control text-text-3'
              }`}
            >
              <div className="font-medium">{opt.label}</div>
              <div className="text-small opacity-70">{opt.hint}</div>
            </button>
          ))}
        </div>
      </div>

      {/* Region — shown when scope=region */}
      {scope === 'region' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Input label="X" type="number" min={0} value={String(x)} onChange={(e) => onChange('x', Number(e.target.value))} />
            <Input label="Y" type="number" min={0} value={String(y)} onChange={(e) => onChange('y', Number(e.target.value))} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Width" type="number" min={1} value={String(width)} onChange={(e) => onChange('width', Number(e.target.value))} />
            <Input label="Height" type="number" min={1} value={String(height)} onChange={(e) => onChange('height', Number(e.target.value))} />
          </div>

          <Button
            variant="secondary"
            size="sm"
            type="button"
            onClick={async () => {
              const result = await window.api.screen.pickCoordinate()
              if (result) {
                onChange('x', result.x)
                onChange('y', result.y)
              }
            }}
          >
            Pick coordinate
          </Button>
        </>
      )}

      {/* Window — shown when scope=window */}
      {scope === 'window' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-note font-medium text-text-2">
            Window match (title or process, case-insensitive)
          </label>
          <Input
            value={windowMatch}
            onChange={(e) => onChange('windowMatch', e.target.value)}
            placeholder="Chrome · notepad.exe · Visual Studio Code"
          />
          <p className="text-small text-text-3">
            Tip: chain a Find Window node before this and use <code className="font-mono">{'{{findWindow.title}}'}</code> or <code className="font-mono">{'{{findWindow.processName}}'}</code>.
          </p>
        </div>
      )}

      {/* Display — shown when scope=display */}
      {scope === 'display' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-note font-medium text-text-2">
            Display index
          </label>
          <Input
            type="number"
            min={0}
            value={displayIndex}
            onChange={(e) => onChange('displayIndex', e.target.value === '' ? '' : Number(e.target.value))}
            placeholder="0 = primary, 1 = second monitor…"
          />
          <p className="text-small text-text-3">
            Add a List Displays node upstream to discover indexes.
          </p>
        </div>
      )}

      <p className="text-small text-text-3 mt-0.5">
        Language: English. Tesseract worker is reused across runs, first call takes ~2s, subsequent calls much faster.
      </p>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          OCR region ({x},{y}) {width}x{height}
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// PixelColorConfig
// ---------------------------------------------------------------------------

export function PixelColorConfig({ config, onChange }: ConfigProps) {
  const x = (config.x as number) ?? 0
  const y = (config.y as number) ?? 0
  const expectedColor = (config.expectedColor as string) ?? ''
  const usesExpression = expectedColor.includes('{{') && expectedColor.includes('}}')
  const isLiteralHexColor = /^#[0-9A-Fa-f]{6}$/.test(expectedColor)

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2">
        <Input
          label="X"
          type="number"
          min={0}
          value={String(x)}
          onChange={(e) => onChange('x', Number(e.target.value))}
        />
        <Input
          label="Y"
          type="number"
          min={0}
          value={String(y)}
          onChange={(e) => onChange('y', Number(e.target.value))}
        />
      </div>

      <Button
        variant="secondary"
        size="sm"
        type="button"
        onClick={async () => {
          const result = await window.api.screen.pickCoordinate()
          if (result) {
            onChange('x', result.x)
            onChange('y', result.y)
          }
        }}
      >
        Pick coordinate
      </Button>

      <p className="text-small text-text-3 mt-0.5">
        Returns hex color like #FF5500
      </p>

      {/* Compare color */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Compare color (optional)
        </label>
        <div className="flex items-center gap-2">
          <ExpressionInput
            value={expectedColor}
            onChange={(e) => onChange('expectedColor', e.target.value)}
            placeholder="#FF5500 or {{expectedColor}}"
            className="font-mono text-note"
            wrapperClassName="flex-1"
          />
          {expectedColor && isLiteralHexColor && (
            <div
              className="w-9 h-9 rounded-small border border-edge shrink-0"
              style={{ backgroundColor: expectedColor }}
              title={expectedColor}
            />
          )}
        </div>
        <p className="text-small text-text-3 mt-0.5">
          If set, <span className="font-mono">{'{{step.matches}}'}</span> is true or false
        </p>
        {expectedColor && !isLiteralHexColor && !usesExpression && (
          <p className="text-small text-warn mt-1">
            {'\u26A0'} Expected format: #RRGGBB (e.g. #FF5500)
          </p>
        )}
      </div>

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <p>
          Read pixel color at ({x}, {y})
          {expectedColor ? ` \u2192 compare with ${expectedColor}` : ''}
        </p>
      </div>
    </div>
  )
}
