// ---------------------------------------------------------------------------
// FrostDeck  -  Run Macro node config form
// ---------------------------------------------------------------------------

import { useState, useEffect } from 'react'
import { MousePointerClick, FileSpreadsheet, Variable } from 'lucide-react'
import {
  Input, Slider, Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
  Switch, Textarea, Badge,
} from '@/components/ui'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

interface MacroOption { id: string; name: string; eventCount: number; duration: number }

type CsvSource = 'none' | 'inline' | 'variable'

export function RunMacroConfig({ config, onChange }: ConfigProps) {
  const macroId = (config.macroId as string) ?? ''
  const speed = (config.speed as number) ?? 1
  const repeatCount = (config.repeatCount as number) ?? 1
  const delayBetweenRepeats = (config.delayBetweenRepeats as number) ?? 0
  const useWindowAnchors = (config.useWindowAnchors as boolean) !== false
  const dryRun = (config.dryRun as boolean) === true
  const errorMode = (config.errorMode as string) ?? 'stop'
  const csvSource = (config.csvSource as CsvSource) ?? 'none'
  const csvContent = (config.csvContent as string) ?? ''
  const csvVariable = (config.csvVariable as string) ?? ''

  const [macros, setMacros] = useState<MacroOption[]>([])

  useEffect(() => {
    window.api?.macros?.getAll?.()
      .then((data: unknown) => {
        if (Array.isArray(data)) {
          setMacros(data.map((m: Record<string, unknown>) => ({
            id: String(m.id ?? ''),
            name: String(m.name ?? 'Untitled'),
            eventCount: Number(m.eventCount ?? m.event_count ?? 0),
            duration: Number(m.duration ?? 0),
          })))
        }
      })
      .catch(() => {})
  }, [])

  const selected = macros.find(m => m.id === macroId)

  // Parse headers from inline CSV for placeholder chips
  const inlineHeaders: string[] = (() => {
    if (csvSource !== 'inline' || !csvContent) return []
    const firstLine = csvContent.split('\n')[0]
    if (!firstLine) return []
    return firstLine.split(',').map(h => h.trim().replace(/^"|"$/g, '')).filter(Boolean)
  })()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 text-text-3 text-small mb-1">
        <MousePointerClick className="w-3.5 h-3.5" />
        <span>Macro playback</span>
      </div>

      {/* Macro selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">Select macro</label>
        {macros.length > 0 ? (
          <Select value={macroId} onValueChange={v => onChange('macroId', v)}>
            <SelectTrigger><SelectValue placeholder="Choose a macro..." /></SelectTrigger>
            <SelectContent>
              {macros.map(m => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name} ({m.eventCount} steps)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="text-small text-text-3 py-2">
            No macros recorded. Go to the Macros page to record one.
          </p>
        )}
      </div>

      {/* Speed */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">Speed</label>
        <div className="flex gap-1.5">
          {[0.5, 1, 2, 5, 10].map(s => (
            <button key={s} type="button" onClick={() => onChange('speed', s)}
              className={`flex-1 px-2 py-1.5 rounded-small text-small font-medium border transition-all cursor-pointer ${
                speed === s ? 'bg-clear text-accent border-control'
                : 'text-text-3 border-edge'
              }`}>{s}x</button>
          ))}
        </div>
      </div>

      {/* CSV Data Binding */}
      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-3.5 h-3.5 text-accent" />
          <span className="text-note font-medium text-text-2">Data binding</span>
        </div>
        <Select value={csvSource} onValueChange={v => onChange('csvSource', v)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">None, simple repeat</SelectItem>
            <SelectItem value="inline">Inline CSV</SelectItem>
            <SelectItem value="variable">From workflow variable</SelectItem>
          </SelectContent>
        </Select>

        {csvSource === 'inline' && (
          <>
            <Textarea
              value={csvContent}
              onChange={e => onChange('csvContent', e.target.value)}
              placeholder={"name,email\nAlice,alice@example.com\nBob,bob@example.com"}
              className="min-h-[80px] font-mono text-small"
            />
            {inlineHeaders.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {inlineHeaders.map(h => (
                  <Badge key={h} variant="info" className="text-small">
                    <Variable className="w-2.5 h-2.5 mr-0.5" />{'{{'}{h}{'}}'}
                  </Badge>
                ))}
              </div>
            )}
          </>
        )}

        {csvSource === 'variable' && (
          <Input
            label="Variable name"
            placeholder="csvRows"
            value={csvVariable}
            onChange={e => onChange('csvVariable', e.target.value)}
          />
        )}

        {csvSource !== 'none' && (
          <div className="flex items-center justify-between pt-1">
            <label className="text-small text-text-3">On error</label>
            <Select value={errorMode} onValueChange={v => onChange('errorMode', v)}>
              <SelectTrigger className="h-7 w-32"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="stop">Stop</SelectItem>
                <SelectItem value="continue">Continue</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      {/* Repeat (only if no CSV) */}
      {csvSource === 'none' && (
        <>
          <Slider label="Repeat count" showValue min={1} max={100} step={1}
            value={[repeatCount]} onValueChange={([v]) => onChange('repeatCount', v)} />
          {repeatCount > 1 && (
            <Input label="Delay between repeats (ms)" type="number" min={0}
              value={String(delayBetweenRepeats)}
              onChange={e => onChange('delayBetweenRepeats', Number(e.target.value) || 0)} />
          )}
        </>
      )}

      {/* Safety toggles */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-3 py-2 rounded-small bg-hover">
          <div className="flex flex-col">
            <span className="text-small font-medium text-text-2">Window-anchored coords</span>
            <span className="text-small text-text-3">Find the captured window and click relative to it</span>
          </div>
          <Switch checked={useWindowAnchors} onCheckedChange={v => onChange('useWindowAnchors', v)} />
        </div>
        <div className="flex items-center justify-between px-3 py-2 rounded-small bg-hover">
          <div className="flex flex-col">
            <span className="text-small font-medium text-text-2">Dry run</span>
            <span className="text-small text-text-3">Simulate timing but skip all input calls</span>
          </div>
          <Switch checked={dryRun} onCheckedChange={v => onChange('dryRun', v)} />
        </div>
      </div>

      {/* Preview */}
      <div className="rounded-small bg-frost border border-edge px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <MousePointerClick className="w-3.5 h-3.5 shrink-0" />
        {selected
          ? `Play "${selected.name}" (${selected.eventCount} steps) ${
              csvSource === 'inline' ? 'per CSV row' :
              csvSource === 'variable' ? 'per variable row' :
              repeatCount > 1 ? `${repeatCount}×` : '1×'
            } at ${speed}x${dryRun ? ' (dry run)' : ''}`
          : 'Select a macro to play'}
      </div>
    </div>
  )
}
