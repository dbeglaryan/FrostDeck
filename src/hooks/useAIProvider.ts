// ---------------------------------------------------------------------------
// FrostDeck  -  useAIProvider
// ---------------------------------------------------------------------------
//
// Shared hook for every AI-powered feature in the app (tile builder, workflow
// builder, future AI helpers). Exposes:
//
//   • availability    — which providers (openai / anthropic / ollama) are
//                       currently usable (API key set / daemon reachable).
//   • provider / setProvider      — currently selected provider, persisted
//                                   per-feature in settingsStore.
//   • model    / setModel         — currently selected model for this
//                                   provider+feature pair.
//   • installedOllamaModels       — list returned by /api/tags on the local
//                                   Ollama daemon (empty if unreachable).
//   • modelOptions                — the list to feed a <Select> dropdown.
//   • baseUrl                     — Ollama-only base URL (default
//                                   http://localhost:11434).
//
// Persistence: selections are written under
//   settings[`ai_${feature}_provider`] / settings[`ai_${feature}_model`]
// This keeps tile-builder and workflow-builder choices independent so a user
// can generate tiles with Ollama while still using GPT-4o for workflows.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSettingsStore } from '@/stores/settingsStore'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type AIProviderId = 'openai' | 'anthropic' | 'ollama'
export type AIFeature = 'tile-builder' | 'workflow-builder'

export interface AIModelOption {
  value: string
  label: string
}

export interface AvailabilityMap {
  openai: boolean
  anthropic: boolean
  ollama: boolean
}

interface UseAIProviderReturn {
  availability: AvailabilityMap | null
  provider: AIProviderId
  model: string
  baseUrl: string
  setProvider: (p: AIProviderId) => void
  setModel: (m: string) => void
  setBaseUrl: (url: string) => void
  installedOllamaModels: string[] | null
  modelOptions: AIModelOption[]
  /** Recommend-for-task default for each provider — good for "fresh" state. */
  defaultModelFor: (p: AIProviderId) => string
  reload: () => void
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const OPENAI_MODELS: AIModelOption[] = [
  { value: 'gpt-4o-mini', label: 'GPT-4o mini (fast & cheap)' },
  { value: 'gpt-4o', label: 'GPT-4o' },
  { value: 'gpt-4-turbo', label: 'GPT-4 Turbo' },
  { value: 'gpt-4', label: 'GPT-4' },
  { value: 'gpt-3.5-turbo', label: 'GPT-3.5 Turbo' },
]

const ANTHROPIC_MODELS: AIModelOption[] = [
  { value: 'claude-opus-5', label: 'Claude Opus 5 (most capable)' },
  { value: 'claude-sonnet-5', label: 'Claude Sonnet 5 (latest)' },
  { value: 'claude-haiku-4-5-20251001', label: 'Claude Haiku 4.5 (fast & cheap)' },
]

const OLLAMA_DEFAULT_MODELS: AIModelOption[] = [
  { value: 'qwen2.5-coder', label: 'qwen2.5-coder (7B, code, best for JSON)' },
  { value: 'llama3.2', label: 'llama3.2 (3B, fast)' },
  { value: 'llama3.1', label: 'llama3.1 (8B)' },
  { value: 'llama3.3', label: 'llama3.3 (70B)' },
  { value: 'mistral', label: 'mistral (7B)' },
  { value: 'phi3', label: 'phi3 (3.8B)' },
  { value: 'qwen2.5', label: 'qwen2.5 (7B)' },
  { value: 'gemma2', label: 'gemma2 (9B)' },
  { value: 'deepseek-r1', label: 'deepseek-r1 (reasoning)' },
  { value: 'codellama', label: 'codellama (7B)' },
]

const RECOMMENDED_DEFAULTS: Record<AIProviderId, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-haiku-4-5-20251001',
  // qwen2.5-coder handles structured output best among small local models
  ollama: 'qwen2.5-coder',
}

const AVAILABILITY_TTL_MS = 30_000

let availabilityCache: { at: number; value: AvailabilityMap; baseUrl: string } | null = null

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useAIProvider(options: { feature: AIFeature }): UseAIProviderReturn {
  const { feature } = options

  // To avoid polluting the AppSettings interface, we
  // store them in dedicated sub-keys on the SettingsStore. Keep this as a
  // small local getter/setter helper.
  const providerKey = `ai_${feature}_provider` as const
  const modelKey = `ai_${feature}_model` as const

  const getSetting = useCallback((key: string): string | null => {
    const raw = (useSettingsStore.getState().settings as unknown as Record<string, unknown>)[key]
    if (typeof raw === 'string' && raw.length) return raw
    return null
  }, [])

  const writeSetting = useCallback((key: string, value: string) => {
    // Persist directly via IPC so we don't need to extend the typed
    // AppSettings interface with dynamic per-feature keys.
    window.api?.settings?.set?.(key, value)?.catch?.(() => {})
    // Also update the in-memory snapshot so subsequent reads see the new
    // value without a round-trip.
    useSettingsStore.setState((s) => {
      ;(s.settings as unknown as Record<string, unknown>)[key] = value
    })
  }, [])

  // Defaults
  const [provider, setProviderState] = useState<AIProviderId>(
    () => (getSetting(providerKey) as AIProviderId) ?? 'openai',
  )
  const [model, setModelState] = useState<string>(
    () => getSetting(modelKey) ?? RECOMMENDED_DEFAULTS[provider],
  )
  const [baseUrl, setBaseUrlState] = useState<string>(
    () => getSetting('ai_ollama_base_url') ?? 'http://localhost:11434',
  )
  const [availability, setAvailability] = useState<AvailabilityMap | null>(null)
  const [installedOllamaModels, setInstalledOllamaModels] = useState<string[] | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const reload = useCallback(() => setReloadToken((t) => t + 1), [])

  // Probe availability (cached per base URL for 30s)
  useEffect(() => {
    let cancelled = false
    const api = (window as unknown as {
      api?: { app?: { llm?: {
        availability?: (baseUrl?: string) => Promise<AvailabilityMap>
        ollamaModels?: (baseUrl?: string) => Promise<string[]>
      } } }
    }).api

    const probe = async () => {
      // Cache check
      if (
        availabilityCache &&
        availabilityCache.baseUrl === baseUrl &&
        Date.now() - availabilityCache.at < AVAILABILITY_TTL_MS
      ) {
        if (!cancelled) setAvailability(availabilityCache.value)
      } else {
        try {
          const res = await api?.app?.llm?.availability?.(baseUrl)
          if (res && !cancelled) {
            availabilityCache = { at: Date.now(), value: res, baseUrl }
            setAvailability(res)
          }
        } catch {
          if (!cancelled) setAvailability({ openai: false, anthropic: false, ollama: false })
        }
      }

      // Ollama models — only fetch when that provider might be selected or
      // listed. Cheap probe anyway.
      try {
        const models = await api?.app?.llm?.ollamaModels?.(baseUrl)
        if (!cancelled) setInstalledOllamaModels(models ?? [])
      } catch {
        if (!cancelled) setInstalledOllamaModels([])
      }
    }

    probe()
    return () => { cancelled = true }
  }, [baseUrl, reloadToken])

  // Auto-select the best available provider on first mount if the stored
  // choice is unavailable. Prefer the user's stored preference; fall back to
  // Ollama (local, no key) → OpenAI → Anthropic.
  useEffect(() => {
    if (!availability) return
    const stored = getSetting(providerKey) as AIProviderId | null
    if (stored && availability[stored]) return  // keep user's pick if valid

    if (availability.ollama) setProviderState('ollama')
    else if (availability.openai) setProviderState('openai')
    else if (availability.anthropic) setProviderState('anthropic')
  }, [availability, providerKey, getSetting])

  // Setters — persist to settings
  const setProvider = useCallback((next: AIProviderId) => {
    setProviderState(next)
    writeSetting(providerKey, next)

    // Only replace the model if the current one obviously belongs to the
    // other provider — preserves the user's intentional choice.
    const belongsToNext =
      (next === 'openai' && model.startsWith('gpt-')) ||
      (next === 'anthropic' && model.startsWith('claude-')) ||
      (next === 'ollama' && !model.startsWith('gpt-') && !model.startsWith('claude-'))
    if (!belongsToNext) {
      const newModel = RECOMMENDED_DEFAULTS[next]
      setModelState(newModel)
      writeSetting(modelKey, newModel)
    }
  }, [model, modelKey, providerKey, writeSetting])

  const setModel = useCallback((next: string) => {
    setModelState(next)
    writeSetting(modelKey, next)
  }, [modelKey, writeSetting])

  const setBaseUrl = useCallback((next: string) => {
    setBaseUrlState(next)
    writeSetting('ai_ollama_base_url', next)
    // Invalidate availability cache for the old URL
    availabilityCache = null
    reload()
  }, [writeSetting, reload])

  // Build model options per provider
  const modelOptions = useMemo<AIModelOption[]>(() => {
    if (provider === 'openai') return OPENAI_MODELS
    if (provider === 'anthropic') return ANTHROPIC_MODELS
    // Ollama: merge installed models with defaults, installed first.
    const installed: AIModelOption[] = (installedOllamaModels ?? []).map((name) => ({
      value: name,
      label: `${name} (installed)`,
    }))
    const installedSet = new Set(installed.map((o) => o.value))
    const defaults = OLLAMA_DEFAULT_MODELS.filter((o) => !installedSet.has(o.value))
    return [...installed, ...defaults]
  }, [provider, installedOllamaModels])

  return {
    availability,
    provider,
    model,
    baseUrl,
    setProvider,
    setModel,
    setBaseUrl,
    installedOllamaModels,
    modelOptions,
    defaultModelFor: (p) => RECOMMENDED_DEFAULTS[p],
    reload,
  }
}

/** Detect when the user has picked a small Ollama model for a task that
 *  benefits from stronger JSON-structured output.  Returns a warning string
 *  or null. */
export function warnIfSmallOllamaForStructuredOutput(
  provider: AIProviderId,
  model: string,
): string | null {
  if (provider !== 'ollama') return null
  const lower = model.toLowerCase()
  if (/[^a-z](?:1|2|3)b\b/.test(lower) || lower.includes(':mini')) {
    return 'Small local models can emit invalid JSON on complex schemas. Consider `llama3.2` or `qwen2.5-coder` for best results.'
  }
  return null
}
