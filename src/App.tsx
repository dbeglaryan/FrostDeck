import { useEffect, useState, lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Routes, Route, useLocation } from 'react-router-dom'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import MainLayout from './layouts/MainLayout'
// Dashboard is eager-loaded — it's the default route and must paint
// without waiting on a chunk fetch on cold start.
import Dashboard from './pages/Dashboard'

const WorkflowEditorPage = lazy(() => import('./pages/WorkflowEditorPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ImportExportPage = lazy(() => import('./pages/ImportExportPage'))
const VariablesPage = lazy(() => import('./pages/VariablesPage'))
const SnippetsPage = lazy(() => import('./pages/SnippetsPage'))
const WebhooksPage = lazy(() => import('./pages/WebhooksPage'))
const SchedulerPage = lazy(() => import('./pages/SchedulerPage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const SecretsPage = lazy(() => import('./pages/SecretsPage'))
const MacrosPage = lazy(() => import('./pages/MacrosPage'))
const DocsPage = lazy(() => import('./pages/DocsPage'))
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'))
import { ToastProvider } from './components/ui'
import { CommandPalette } from './components/common/CommandPalette'
import { AITileBuilder } from './components/tiles/AITileBuilder'
import { useUIStore } from './stores/uiStore'
import { OnboardingWizard } from './components/common/OnboardingWizard'
import { SplashScreen } from './components/common/SplashScreen'
import { ErrorBoundary } from './components/common/ErrorBoundary'
import { PageErrorBoundary } from './components/common/PageErrorBoundary'
import { RouteFallback } from './components/common/RouteFallback'
import { KeyboardShortcuts } from './components/common/KeyboardShortcuts'
import { usePageStore, defaultHomePage } from './stores/pageStore'
import { useTileStore } from './stores/tileStore'
import { useSettingsStore } from './stores/settingsStore'
import { useSnippetStore } from './stores/snippetStore'
import { useVariableStore } from './stores/variableStore'
import { useWebhookStore } from './stores/webhookStore'
import { useScheduleStore } from './stores/scheduleStore'
import { useAppearance } from './hooks/useAppearance'
import { useReactiveWindowFlags } from './hooks/useReactiveWindowFlags'
import { AlertTriangle } from 'lucide-react'
import type { Page, Tile, Snippet, Variable, Webhook, ScheduledTask } from '@/types'

export default function App(): React.ReactElement {
  const [ready, setReady] = useState(false)
  const [initError, setInitError] = useState<string | null>(null)

  useAppearance()
  // Mirror window-behavior flags (alwaysOnTop) into the real BrowserWindow.
  useReactiveWindowFlags()

  useEffect(() => {
    const bootstrapFromSingleCall = async () => {
      // Try the fast path: single bootstrap IPC call
      try {
        const payload = await (window as Window & {
          api?: { app?: { bootstrap?: () => Promise<unknown> } }
        }).api?.app?.bootstrap?.()

        if (payload && typeof payload === 'object') {
          const p = payload as {
            pages?: Page[]
            tiles?: Record<string, Tile[]>
            settings?: Record<string, unknown>
            snippets?: Snippet[]
            variables?: Variable[]
            webhooks?: Webhook[]
            scheduledTasks?: ScheduledTask[]
          }

          // Hydrate page store
          const pages = (p.pages && p.pages.length > 0) ? p.pages : [defaultHomePage]
          usePageStore.setState({
            pages,
            activePageId: pages[0]?.id ?? null,
            isLoading: false,
            _initialized: true,
          })

          // Hydrate tile store
          if (p.tiles) {
            useTileStore.setState({ tiles: p.tiles, _initialized: true })
          }

          // Hydrate settings store (merge with defaults)
          if (p.settings && typeof p.settings === 'object') {
            const current = useSettingsStore.getState().settings
            const merged = { ...current }
            for (const key of Object.keys(p.settings)) {
              if (key in merged) {
                (merged as Record<string, unknown>)[key] = p.settings[key]
              }
            }
            useSettingsStore.setState({ settings: merged, _initialized: true })
          }

          // Hydrate snippet/variable/webhook/schedule stores
          if (p.snippets) useSnippetStore.setState({ snippets: p.snippets, _initialized: true })
          if (p.variables) useVariableStore.setState({ variables: p.variables, _initialized: true })
          if (p.webhooks) useWebhookStore.setState({ webhooks: p.webhooks, _initialized: true })
          if (p.scheduledTasks) useScheduleStore.setState({ tasks: p.scheduledTasks, _initialized: true })

          setReady(true)
          return
        }
      } catch (err) {
        console.warn('[FrostDeck] Bootstrap fast-path failed, falling back:', err)
      }

      // Fallback: individual store inits (original behavior)
      await Promise.all([
        usePageStore.getState().init(),
        useTileStore.getState().init(),
        useSettingsStore.getState().init(),
        useSnippetStore.getState().init(),
        useVariableStore.getState().init(),
        useWebhookStore.getState().init(),
        useScheduleStore.getState().init(),
      ])
      setReady(true)
    }

    bootstrapFromSingleCall().catch((err) => {
      console.error('[FrostDeck] Store initialization error:', err)
      setInitError(err instanceof Error ? err.message : String(err))
    })
  }, [])

  // Globally honor reduce-motion across every framer-motion component.
  // 'user' = respect OS prefers-reduced-motion; 'always' = user toggled it
  // in Settings. Combining the two means the setting wins when enabled and
  // falls back to the OS preference when off.
  const reduceMotion = useSettingsStore((s) => s.settings.reduceMotion)
  const motionPreference: 'always' | 'user' = reduceMotion ? 'always' : 'user'

  // Show init error screen instead of silently swallowing
  if (initError) {
    return (
      <div className="flex h-screen items-center justify-center bg-clear p-8">
        <div className="flex max-w-md flex-col items-center gap-5 text-center">
          <AlertTriangle className="fr-icon text-danger" />
          <h1 className="text-large">
            FrostDeck could not load your data
          </h1>
          <p className="text-note text-text-3">
            {initError}
          </p>
          <button
            onClick={() => { setInitError(null); setReady(true) }}
            className="fr-button"
          >
            Open it without the data
          </button>
        </div>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion={motionPreference}>
      <AnimatePresence mode="wait">
        {!ready && <SplashScreen key="splash" />}
      </AnimatePresence>

      {ready && (
        <HashRouter>
          <ToastProvider>
            <Suspense fallback={<RouteFallback />}>
              <AnimatePresence mode="wait">
                <Routes>
                  <Route element={<MainLayout />}>
                    <Route path="/" element={<PageBoundary><Dashboard /></PageBoundary>} />
                    <Route path="/workflow/:id?" element={<PageBoundary><WorkflowEditorPage /></PageBoundary>} />
                    <Route path="/settings" element={<PageBoundary><SettingsPage /></PageBoundary>} />
                    <Route path="/import-export" element={<PageBoundary><ImportExportPage /></PageBoundary>} />
                    <Route path="/variables" element={<PageBoundary><VariablesPage /></PageBoundary>} />
                    <Route path="/snippets" element={<PageBoundary><SnippetsPage /></PageBoundary>} />
                    <Route path="/webhooks" element={<PageBoundary><WebhooksPage /></PageBoundary>} />
                    <Route path="/scheduler" element={<PageBoundary><SchedulerPage /></PageBoundary>} />
                    <Route path="/history" element={<PageBoundary><HistoryPage /></PageBoundary>} />
                    <Route path="/analytics" element={<PageBoundary><AnalyticsPage /></PageBoundary>} />
                    <Route path="/secrets" element={<PageBoundary><SecretsPage /></PageBoundary>} />
                    <Route path="/macros" element={<PageBoundary><MacrosPage /></PageBoundary>} />
                    <Route path="/docs" element={<PageBoundary><DocsPage /></PageBoundary>} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>
                </Routes>
              </AnimatePresence>
            </Suspense>
            <CommandPalette />
            <AITileBuilderMount />
            <OnboardingWizard />
            <KeyboardShortcuts />
          </ToastProvider>
        </HashRouter>
      )}
      </MotionConfig>
    </ErrorBoundary>
  )
}

/** One boundary per address, so a page that stopped working does not take the next one with it. */
function PageBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return <PageErrorBoundary key={pathname}>{children}</PageErrorBoundary>
}

/** Lives outside HashRouter — reads the ui store to know when to show the AI tile builder. */
function AITileBuilderMount() {
  const open = useUIStore((s) => s.aiTileBuilderOpen)
  const setOpen = useUIStore((s) => s.setAiTileBuilderOpen)
  return <AITileBuilder open={open} onOpenChange={setOpen} />
}
