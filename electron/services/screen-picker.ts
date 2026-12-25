// ---------------------------------------------------------------------------
// FrostDeck  -  Screen Coordinate Picker
// ---------------------------------------------------------------------------
//
// Opens a fullscreen transparent overlay on every display. The user sees a
// crosshair following the mouse and live X/Y coordinates. Clicking captures
// the coordinate; pressing Escape cancels.
// ---------------------------------------------------------------------------

import { BrowserWindow, screen, ipcMain } from 'electron'
import tokens from '../../src/frost/tokens.json'
import { getCursorPosition } from './input-simulator'

// ---------------------------------------------------------------------------
// Overlay HTML (inlined so no extra files are needed)
// ---------------------------------------------------------------------------

function buildOverlayHTML(): string {
  const c = (name: keyof typeof tokens.color): string => tokens.color[name].dark
  return /* html */ `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 100%; height: 100%;
    overflow: hidden;
    background: rgba(0, 0, 0, 0.2);
    cursor: crosshair;
    user-select: none;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  }

  #crosshair-h, #crosshair-v {
    position: fixed;
    background: ${tokens.apps.deck.dark.accent};
    pointer-events: none;
    z-index: 10;
  }
  #crosshair-h { height: 1px; width: 100%; left: 0; }
  #crosshair-v { width: 1px; height: 100%; top: 0; }

  #label {
    position: fixed;
    background: ${c('over')};
    color: ${c('text')};
    font-size: 13px;
    font-weight: 600;
    padding: 4px 10px;
    border-radius: 6px;
    border: 1px solid ${c('edge')};
    pointer-events: none;
    z-index: 20;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  #instructions {
    position: fixed;
    top: 16px;
    left: 50%;
    transform: translateX(-50%);
    background: ${c('over')};
    color: ${c('text-2')};
    font-size: 13px;
    padding: 8px 20px;
    border-radius: 11px;
    border: 1px solid ${c('edge')};
    z-index: 20;
    pointer-events: none;
  }
  #instructions strong { color: ${c('text')}; }
</style>
</head>
<body>
  <div id="crosshair-h"></div>
  <div id="crosshair-v"></div>
  <div id="label">0, 0</div>
  <div id="instructions"><strong>Click</strong> to pick a point. Press <strong>Escape</strong> to go back.</div>

  <script>
    // Communication via document.title (no nodeIntegration needed)
    const hLine = document.getElementById('crosshair-h');
    const vLine = document.getElementById('crosshair-v');
    const label = document.getElementById('label');

    // Offsets are injected via executeJavaScript after load
    let offX = 0;
    let offY = 0;

    window.__setOffsets = function(ox, oy) {
      offX = ox;
      offY = oy;
    };

    document.addEventListener('mousemove', (e) => {
      hLine.style.top = e.clientY + 'px';
      vLine.style.left = e.clientX + 'px';

      const absX = e.clientX + offX;
      const absY = e.clientY + offY;
      label.textContent = absX + ', ' + absY;

      let lx = e.clientX + 16;
      let ly = e.clientY + 16;
      if (lx + 100 > window.innerWidth) lx = e.clientX - 110;
      if (ly + 30 > window.innerHeight) ly = e.clientY - 30;
      label.style.left = lx + 'px';
      label.style.top = ly + 'px';
    });

    document.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const absX = e.clientX + offX;
      const absY = e.clientY + offY;
      document.title = 'PICK:' + absX + ',' + absY;
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.title = 'PICK_CANCEL';
      }
    });
  </script>
</body>
</html>`
}

// ---------------------------------------------------------------------------
// Picker logic
// ---------------------------------------------------------------------------

let activeOverlays: BrowserWindow[] = []

/**
 * Opens fullscreen transparent overlays on every display and waits for the
 * user to click a coordinate or press Escape.
 *
 * @returns The picked {x, y} or null if cancelled.
 */
export function startCoordinatePicker(): Promise<{ x: number; y: number } | null> {
  return new Promise((resolve) => {
    // Clean up any leftover overlays
    closeOverlays()

    const displays = screen.getAllDisplays()

    for (const display of displays) {
      const { x, y, width, height } = display.bounds

      const overlay = new BrowserWindow({
        x,
        y,
        width,
        height,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        movable: false,
        focusable: true,
        fullscreen: false,
        hasShadow: false,
        webPreferences: {
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true,
        },
      })

      // Remove menu bar
      overlay.setMenu(null)

      // Load inline HTML
      const html = buildOverlayHTML()
      const encoded = Buffer.from(html).toString('base64')
      overlay.loadURL(`data:text/html;base64,${encoded}`)

      // Inject display offsets after load
      overlay.webContents.on('did-finish-load', () => {
        overlay.webContents.executeJavaScript(
          `window.__setOffsets(${x}, ${y})`,
        )
      })

      // Communicate via title changes instead of ipcRenderer
      overlay.on('page-title-updated', (_evt, title) => {
        if (title.startsWith('PICK:')) {
          const [px, py] = title.replace('PICK:', '').split(',').map(Number)
          ipcMain.emit('screen-picker:result', null, { x: px, y: py })
        } else if (title === 'PICK_CANCEL') {
          ipcMain.emit('screen-picker:result', null, null)
        }
      })

      overlay.setFullScreen(true)
      activeOverlays.push(overlay)
    }

    // Listen for the result from any overlay
    const handler = (
      _event: Electron.IpcMainEvent,
      result: { x: number; y: number } | null,
    ): void => {
      ipcMain.removeListener('screen-picker:result', handler)
      closeOverlays()
      resolve(result)
    }

    ipcMain.on('screen-picker:result', handler)
  })
}

function closeOverlays(): void {
  for (const w of activeOverlays) {
    if (!w.isDestroyed()) {
      w.close()
    }
  }
  activeOverlays = []
}

// ---------------------------------------------------------------------------
// IPC Registration
// ---------------------------------------------------------------------------

/**
 * Register screen-related IPC handlers. Call once during app startup.
 */
export function registerScreenIPC(): void {
  ipcMain.handle('screen:pick-coordinate', async () => {
    return startCoordinatePicker()
  })

  ipcMain.handle('screen:get-cursor-position', async () => {
    return getCursorPosition()
  })

  ipcMain.handle('screen:get-displays', async () => {
    const displays = screen.getAllDisplays()
    return displays.map((d) => ({
      id: d.id,
      bounds: d.bounds,
      workArea: d.workArea,
      scaleFactor: d.scaleFactor,
      size: d.size,
      isPrimary: d.id === screen.getPrimaryDisplay().id,
    }))
  })
}
