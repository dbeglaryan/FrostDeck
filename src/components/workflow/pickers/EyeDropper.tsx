// ---------------------------------------------------------------------------
// FrostDeck — EyeDropper
// ---------------------------------------------------------------------------
// Button that activates the system pixel sampler. Prefers the native
// `window.EyeDropper` (Chromium 95+, which Electron 22+ bundles); falls back
// to a one-shot click handler that asks the main process to sample the pixel
// under the cursor via `window.api.system.samplePixel(x,y)`.
//
// The fallback is best-effort: when the main-process handler isn't available
// we surface an error state on the button so the user sees why nothing
// happened instead of silent failure.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useRef, useState, type JSX } from 'react'
import { Pipette } from 'lucide-react'
import { Button } from '@/components/ui/Button'

interface EyeDropperResult {
  hex: string
  x?: number
  y?: number
}

interface NativeEyeDropperLike {
  open: (options?: { signal?: AbortSignal }) => Promise<{ sRGBHex: string }>
}

declare global {
  interface Window {
    EyeDropper?: new () => NativeEyeDropperLike
  }
}

interface Props {
  onPick: (result: EyeDropperResult) => void
}

export function EyeDropper(props: Props): JSX.Element {
  const { onPick } = props
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [waitingForClick, setWaitingForClick] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const runNative = useCallback(async () => {
    const Ctor = window.EyeDropper
    if (!Ctor) return false
    const dropper = new Ctor()
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const res = await dropper.open({ signal: controller.signal })
      onPick({ hex: res.sRGBHex })
      return true
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        setError((err as Error).message ?? 'Native eyedropper failed')
      }
      return true
    }
  }, [onPick])

  // Fallback click capture — records the next click's screen coordinates
  // and hands them to the main-process pixel sampler.
  useEffect(() => {
    if (!waitingForClick) return
    const handleClick = async (evt: MouseEvent): Promise<void> => {
      evt.preventDefault()
      evt.stopPropagation()
      setWaitingForClick(false)
      const api = typeof window !== 'undefined' ? window.api : undefined
      if (!api?.system?.samplePixel) {
        setError('Pixel sampler unavailable')
        return
      }
      try {
        const x = evt.screenX
        const y = evt.screenY
        const res = await api.system.samplePixel(x, y)
        onPick({ hex: res.hex, x, y })
      } catch (err) {
        setError((err as Error).message ?? 'Sampler failed')
      }
    }
    window.addEventListener('click', handleClick, { capture: true, once: true })
    return () => window.removeEventListener('click', handleClick, { capture: true })
  }, [waitingForClick, onPick])

  const start = async (): Promise<void> => {
    setError(null)
    setBusy(true)
    try {
      const nativeHandled = await runNative()
      if (!nativeHandled) setWaitingForClick(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => void start()}
        disabled={busy || waitingForClick}
        aria-label="Pick a color from the screen"
      >
        <Pipette className="h-4 w-4" aria-hidden="true" />
        {waitingForClick ? 'Click anywhere…' : 'Pick from screen'}
      </Button>
      {error && (
        <span role="alert" className="text-small text-danger">
          {error}
        </span>
      )}
    </div>
  )
}
