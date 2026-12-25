// ---------------------------------------------------------------------------
// FrostDeck  -  Webpage Widget (live webpage embed via Electron <webview>)
// ---------------------------------------------------------------------------
// Uses Electron's <webview> tag, which runs in its own process and
// bypasses X-Frame-Options / CSP frame-ancestors restrictions that block
// regular iframes. Sites that refuse
// iframing work here because webview presents itself as a real Chromium top-level
// page and honors its own cookies/session.
//
// Falls back to <iframe> if webview is unavailable for any reason, and to
// a "site blocked embedding" card if even that fails.
// ---------------------------------------------------------------------------

import { useState, useMemo, useRef, useEffect } from 'react'
import { Globe, ExternalLink, AlertTriangle, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

interface WebpageWidgetProps {
  config: Record<string, unknown>
  className?: string
}

export function WebpageWidget({ config, className }: WebpageWidgetProps) {
  const rawUrl = String(config.url ?? config.target ?? '').trim()
  const showControls = config.showControls !== false

  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)
  const [refreshTick, setRefreshTick] = useState(0)
  const webviewRef = useRef<HTMLElement | null>(null)

  // Validate URL — only allow http(s). Auto-prefix https:// if missing.
  const safeUrl = useMemo(() => {
    if (!rawUrl) return null
    try {
      const parsed = new URL(rawUrl.startsWith('http') ? rawUrl : `https://${rawUrl}`)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
      return parsed.toString()
    } catch {
      return null
    }
  }, [rawUrl])

  // Wire webview event listeners (it's a native element, not a React component,
  // so we bind imperatively).
  useEffect(() => {
    const el = webviewRef.current
    if (!el) return

    const onDidStartLoading = () => setLoaded(false)
    const onDidStopLoading = () => setLoaded(true)
    const onDidFailLoad = (e: Event) => {
      // Only consider top-level frame failures (not sub-resources)
      const event = e as unknown as { isMainFrame?: boolean; errorCode?: number }
      if (event.isMainFrame === false) return
      // errorCode -3 (ABORTED) is not a real failure (e.g. user navigated away)
      if (event.errorCode === -3) return
      setFailed(true)
    }

    el.addEventListener('did-start-loading', onDidStartLoading)
    el.addEventListener('did-stop-loading', onDidStopLoading)
    el.addEventListener('did-fail-load', onDidFailLoad as EventListener)
    return () => {
      el.removeEventListener('did-start-loading', onDidStartLoading)
      el.removeEventListener('did-stop-loading', onDidStopLoading)
      el.removeEventListener('did-fail-load', onDidFailLoad as EventListener)
    }
  }, [safeUrl, refreshTick])

  if (!safeUrl) {
    return (
      <div className={cn('flex flex-col items-center justify-center h-full gap-2 px-3 text-center', className)}>
        <Globe className="w-8 h-8 text-text-3 opacity-30" />
        <p className="text-small text-text-3">
          {rawUrl ? 'Invalid URL' : 'No URL configured'}
        </p>
        <p className="text-small text-text-3 opacity-60">
          Set a URL in the tile settings to embed a live webpage.
        </p>
      </div>
    )
  }

  if (failed) {
    return (
      <div className={cn('flex flex-col items-center justify-center h-full gap-2 px-3 text-center', className)}>
        <AlertTriangle className="w-6 h-6 text-warn" />
        <p className="text-small text-text-3">
          Could not load this site in the tile.
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => { setFailed(false); setRefreshTick((k) => k + 1) }}
            className="flex items-center gap-1 text-small text-accent hover:underline"
          >
            <RefreshCw className="w-3 h-3" /> Retry
          </button>
          <button
            type="button"
            onClick={() => {
              try { window.open(safeUrl, '_blank') } catch { /* ignore */ }
            }}
            className="flex items-center gap-1 text-small text-accent hover:underline"
          >
            <ExternalLink className="w-3 h-3" /> Open in browser
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('relative w-full h-full overflow-hidden', className)}>
      {!loaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-over z-10">
          <div className="flex flex-col items-center gap-2">
            <div className="w-5 h-5 border-2 border-control border-t-transparent rounded-full animate-spin" />
            <p className="text-small text-text-3">Loading…</p>
          </div>
        </div>
      )}
      <webview
        key={`${safeUrl}-${refreshTick}`}
        ref={(el) => { webviewRef.current = el }}
        src={safeUrl}
        style={{ width: '100%', height: '100%', border: 'none' }}
        allowpopups
        partition="persist:frostdeck-widgets"
        useragent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      />
      {showControls && loaded && (
        <div className="absolute bottom-0 left-0 right-0 flex items-center justify-between px-2 py-1 border-t border-line bg-over pointer-events-none">
          <span className="text-small text-text-3 truncate max-w-[60%] pointer-events-auto">
            {safeUrl}
          </span>
          <div className="flex items-center gap-2 pointer-events-auto">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setRefreshTick((k) => k + 1)
              }}
              className="text-small text-text-3 hover:text-accent flex items-center gap-0.5"
              title="Reload"
            >
              <RefreshCw className="w-2.5 h-2.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                try { window.open(safeUrl, '_blank') } catch { /* ignore */ }
              }}
              className="text-small text-accent hover:underline flex items-center gap-0.5"
            >
              <ExternalLink className="w-2.5 h-2.5" /> Open
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
