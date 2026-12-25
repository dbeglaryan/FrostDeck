// ---------------------------------------------------------------------------
// FrostDeck  -  AI Tile Builder
// ---------------------------------------------------------------------------
// Natural-language → tile config via an LLM. The user types what they want
// ("a tile that opens GitHub", "a webpage widget showing my calendar"),
// we call the LLM with a strict JSON schema, and the model returns a
// validated tile configuration that we preview and save.
//
// Uses the shared LLM client via IPC, so the user's OpenAI or Anthropic
// key from Settings → AI is picked up automatically. Falls back with a
// clear error message when neither provider has a key.
// ---------------------------------------------------------------------------

import { useState, useCallback, useEffect } from 'react'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
  DialogFooter, Button, Input, Textarea,
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui'
import { Sparkles, Loader2, AlertTriangle, ArrowRight, Info } from 'lucide-react'
import { useTileStore } from '@/stores/tileStore'
import { usePageStore } from '@/stores/pageStore'
import { useUIStore } from '@/stores/uiStore'
import { TilePreviewCard } from './TilePreviewCard'
import { TILE_SYSTEM_PROMPT, TILE_SCHEMA } from '@/components/ai/prompts'
import { useAIProvider, warnIfSmallOllamaForStructuredOutput, type AIProviderId } from '@/hooks/useAIProvider'
import type { TileType, TileSize, IconConfig } from '@/types'

interface AITileBuilderProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Shape the LLM is asked to return — matched by the response_format schema. */
interface TileDraft {
  name: string
  description?: string
  type: TileType
  target: string
  iconName: string        // Lucide icon name (e.g. "Github", "Rocket")
  color: string           // Hex like "#7c3aed"
  size: TileSize
  tags?: string[]
  incognito?: boolean
  args?: string
  cwd?: string
}

// Prompt + schema moved to src/components/ai/prompts.ts — shared with
// AIWorkflowBuilder, and kept terse for token efficiency.

export function AITileBuilder({ open, onOpenChange }: AITileBuilderProps) {
  const [prompt, setPrompt] = useState('')
  const [draft, setDraft] = useState<TileDraft | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Provider + model selection — persisted per-feature so users can pick
  // Ollama for tiles but still use GPT-4o for workflows.
  const {
    availability, provider, model, baseUrl,
    setProvider, setModel, setBaseUrl,
    modelOptions,
  } = useAIProvider({ feature: 'tile-builder' })

  const addTile = useTileStore((s) => s.addTile)
  const activePageId = usePageStore((s) => s.activePageId)
  const addToast = useUIStore((s) => s.addToast)

  useEffect(() => {
    if (!open) return
    // Reset transient state per open
    setPrompt('')
    setDraft(null)
    setError(null)
  }, [open])

  const handleGenerate = useCallback(async () => {
    if (!prompt.trim()) return
    setLoading(true)
    setError(null)
    setDraft(null)

    const api = (window as Window & {
      api?: { app?: { llm?: {
        completeStructured?: (req: unknown) => Promise<
          | { ok: true; data: unknown }
          | { ok: false; error: string; code: string }
        >
      } } }
    }).api

    if (!availability || (!availability.openai && !availability.anthropic && !availability.ollama)) {
      setError('No AI provider available. Add an OpenAI/Anthropic API key in Settings → AI, or install Ollama locally and pull a model.')
      setLoading(false)
      return
    }
    if (!availability[provider]) {
      setError(
        provider === 'ollama'
          ? `Ollama not reachable at ${baseUrl}. Start it with "ollama serve".`
          : `${provider} is selected but no API key is configured.`,
      )
      setLoading(false)
      return
    }

    // Build request — Ollama uses baseUrl; cloud providers ignore it.
    const buildRequest = (extraSystemPrompt?: string) => ({
      provider,
      model,
      baseUrl: provider === 'ollama' ? baseUrl : undefined,
      messages: [
        {
          role: 'system' as const,
          content: extraSystemPrompt ? `${TILE_SYSTEM_PROMPT}\n\n${extraSystemPrompt}` : TILE_SYSTEM_PROMPT,
        },
        { role: 'user' as const, content: prompt.trim() },
      ],
      schema: TILE_SCHEMA,
      schemaName: 'tile',
      temperature: 0.3,
    })

    try {
      let res = await api?.app?.llm?.completeStructured?.(buildRequest())

      // Self-healing: one retry with a stricter JSON instruction when the
      // model emits malformed JSON (especially helpful for small Ollama).
      if (res && !res.ok && res.code === 'parse-error') {
        res = await api?.app?.llm?.completeStructured?.(
          buildRequest('Your previous response was not valid JSON. Output ONLY the JSON object, no prose.'),
        )
      }

      if (!res?.ok) {
        setError(res?.error ?? 'AI request failed')
      } else {
        setDraft(res.data as TileDraft)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [prompt, availability, provider, model, baseUrl])

  const handleSave = useCallback(() => {
    if (!draft || !activePageId) return

    const icon: IconConfig = { type: 'lucide', value: draft.iconName || 'Zap' }
    const extraConfig: Record<string, unknown> = { target: draft.target }
    if (draft.type === 'web-link' && draft.incognito) extraConfig.incognito = true
    if (draft.type === 'program' && draft.args) extraConfig.args = draft.args
    if (draft.type === 'program' && draft.cwd) extraConfig.cwd = draft.cwd
    if (draft.type === 'snippet') extraConfig.content = draft.target
    if (draft.type === 'widget-webpage') extraConfig.url = draft.target

    const newTile = {
      type: draft.type,
      name: draft.name,
      description: draft.description ?? '',
      icon,
      size: draft.size,
      color: draft.color || '',
      tags: draft.tags ?? [],
      config: extraConfig,
      confirmBeforeRun: false,
    }
    addTile(activePageId, newTile)
    addToast({ title: 'Tile created', description: draft.name, variant: 'success', duration: 2500 })
    onOpenChange(false)
  }, [draft, activePageId, addTile, addToast, onOpenChange])

  const hasAny = availability && (availability.openai || availability.anthropic || availability.ollama)
  const smallModelWarning = warnIfSmallOllamaForStructuredOutput(provider, model)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!w-[min(640px,calc(100vw-3rem))] !max-w-none max-h-[85vh] flex flex-col overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            Create tile with AI
          </DialogTitle>
          <DialogDescription>
            Describe what you want in plain English and AI will build the tile for you.
          </DialogDescription>
        </DialogHeader>

        {availability && !hasAny && (
          <div className="rounded-small border border-edge p-3 flex gap-2">
            <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
            <div className="text-small">
              <p className="font-medium text-text">No AI provider configured</p>
              <p className="text-text-3 mt-1">
                Add an OpenAI/Anthropic API key in <strong>Settings → AI</strong>, or install <a href="https://ollama.com" target="_blank" rel="noopener" className="underline">Ollama</a> locally and pull a model.
              </p>
            </div>
          </div>
        )}

        {/* Provider + model selector */}
        {hasAny && (
          <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 items-center">
            <label className="text-small text-text-3">Provider</label>
            <div className="flex items-center gap-2">
              {(['openai', 'anthropic', 'ollama'] as const).map((p) => {
                const active = provider === p
                const enabled = !!availability?.[p]
                const label = p === 'openai' ? 'OpenAI' : p === 'anthropic' ? 'Anthropic' : 'Ollama (local)'
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={!enabled}
                    onClick={() => setProvider(p as AIProviderId)}
                    className={`rounded-small border px-2.5 py-1 text-small font-medium transition-colors ${
                      active
                        ? 'border-control bg-clear text-text'
                        : enabled
                          ? 'border-edge bg-frost text-text-2 hover:bg-hover'
                          : 'border-edge bg-frost text-text-3 opacity-50 cursor-not-allowed'
                    }`}
                    title={enabled ? '' : p === 'ollama' ? `Not reachable at ${baseUrl}` : 'No API key configured'}
                  >
                    {label}
                  </button>
                )
              })}
            </div>

            <label className="text-small text-text-3">Model</label>
            <Select value={model} onValueChange={(v) => setModel(v)}>
              <SelectTrigger className="h-7 text-small">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {modelOptions.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {provider === 'ollama' && (
              <>
                <label className="text-small text-text-3">Base URL</label>
                <Input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="h-7 text-small font-mono"
                />
              </>
            )}
          </div>
        )}

        {smallModelWarning && (
          <div className="rounded-small border border-edge p-2 text-small text-text-2 flex gap-2 items-start">
            <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-warn" />
            <span>{smallModelWarning}</span>
          </div>
        )}

        {/* Prompt input */}
        <div className="flex flex-col gap-1.5">
          <label className="text-small text-text-3">
            What kind of tile do you want?
          </label>
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                e.preventDefault()
                void handleGenerate()
              }
            }}
            placeholder={'Examples:\n• A tile that opens my GitHub profile\n• A quick note snippet that copies "Meeting URL: https://meet.example"\n• A widget that embeds linear.app/my-team\n• A shortcut to lock my screen'}
            rows={4}
            className="resize-none"
            disabled={loading || !hasAny}
          />
          <div className="flex items-center justify-between mt-1">
            <span className="text-small text-text-3">
              {hasAny
                ? `${provider === 'openai' ? 'OpenAI' : provider === 'anthropic' ? 'Anthropic' : 'Ollama'} / ${model}. Cmd/Ctrl+Enter to generate.`
                : 'Add an API key or install Ollama to enable'}
            </span>
            <Button
              size="sm"
              disabled={!prompt.trim() || loading || !hasAny}
              onClick={() => void handleGenerate()}
            >
              {loading ? <><Loader2 className="w-3 h-3 animate-spin" /> Generating…</> : <><Sparkles className="w-3 h-3" /> Generate</>}
            </Button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="rounded-small border border-danger p-2.5 text-small text-danger flex gap-2 items-start">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Draft preview */}
        {draft && (
          <div className="flex-1 min-h-0 overflow-y-auto rounded-small border border-edge bg-frost p-3 flex flex-col gap-3">
            <div className="flex items-start gap-4">
              <div className="shrink-0">
                <TilePreviewCard
                  name={draft.name}
                  description={draft.description ?? ''}
                  type={draft.type}
                  target={draft.target}
                  icon={{ type: 'lucide', value: draft.iconName }}
                  size={draft.size}
                  color={draft.color}
                />
              </div>
              <div className="flex-1 min-w-0 grid grid-cols-2 gap-2 text-small">
                <Field label="Name" value={draft.name} onChange={(v) => setDraft({ ...draft, name: v })} />
                <Field label="Size" value={draft.size} onChange={(v) => setDraft({ ...draft, size: v as TileSize })} />
                <Field label="Color" value={draft.color} onChange={(v) => setDraft({ ...draft, color: v })} />
                <Field label="Icon" value={draft.iconName} onChange={(v) => setDraft({ ...draft, iconName: v })} />
                <Field label="Target" value={draft.target} onChange={(v) => setDraft({ ...draft, target: v })} wide />
                <Field label="Description" value={draft.description ?? ''} onChange={(v) => setDraft({ ...draft, description: v })} wide />
              </div>
            </div>
            <div className="text-small text-text-3 flex items-center gap-1.5">
              <ArrowRight className="w-3 h-3" />
              Tweak any field above, then click Save to add this tile to your dashboard.
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={!draft || !activePageId} onClick={handleSave}>
            Save tile
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, value, onChange, wide }: { label: string; value: string; onChange: (v: string) => void; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : ''}>
      <div className="text-small text-text-3 mb-1">{label}</div>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-7 text-small"
      />
    </div>
  )
}
