// ---------------------------------------------------------------------------
// FrostDeck  -  The small window that stays on top while you record
// ---------------------------------------------------------------------------
//
// It is a page of its own, without the style sheet of the program, so the
// colours come straight from the tokens. The buttons use overlayAPI from
// electron/overlay-preload.ts.
// ---------------------------------------------------------------------------

import tokens from '@/frost/tokens.json'

export function buildRecorderOverlay(): string {
  const c = (name: keyof typeof tokens.color): string => tokens.color[name].dark
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Recording</title><style>
    * { margin: 0; box-sizing: border-box; }
    body { display: flex; align-items: center; gap: 12px; height: 100vh; padding: 0 12px 0 16px; border: 1px solid ${c('edge')}; border-radius: 18px; background: ${c('over')}; color: ${c('text')}; font: 14px/20px "Segoe UI", system-ui, sans-serif; -webkit-app-region: drag; user-select: none; }
    #state { flex: 1; }
    #time { font-variant-numeric: tabular-nums; color: ${c('text-2')}; margin-left: 6px; }
    button { -webkit-app-region: no-drag; min-height: 30px; padding: 0 11px; border: 1px solid ${c('edge')}; border-radius: 8px; background: transparent; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
    button:hover { border-color: ${c('control')}; }
    button:focus-visible { outline: 2px solid ${c('focus')}; outline-offset: 2px; }
  </style></head><body>
    <span id="state"><span id="word" role="status">Recording</span><span id="time">0:00</span></span>
    <button id="pause">Pause</button>
    <button id="stop">Stop</button>
    <script>
      const word = document.getElementById('word'), time = document.getElementById('time'), pause = document.getElementById('pause')
      let before = 0, since = Date.now(), paused = false
      setInterval(() => {
        const s = Math.floor((before + (paused ? 0 : Date.now() - since)) / 1000)
        time.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
      }, 250)
      pause.onclick = () => {
        paused = !paused
        if (paused) { before += Date.now() - since; window.overlayAPI.pause() }
        else { since = Date.now(); window.overlayAPI.resume() }
        word.textContent = paused ? 'Paused' : 'Recording'
        pause.textContent = paused ? 'Resume' : 'Pause'
      }
      document.getElementById('stop').onclick = () => window.overlayAPI.stop()
    <\/script>
  </body></html>`
}
