// ---------------------------------------------------------------------------
// FrostDeck  -  System Tray Manager
// ---------------------------------------------------------------------------

import { readFileSync } from 'node:fs'
import { Tray, Menu, nativeImage, BrowserWindow, app } from 'electron'
import { resourcePath } from '../utils/resource-path'

let tray: Tray | null = null
let hasShownTrayBalloon = false

/**
 * Build or rebuild the tray context menu.
 * Call this whenever window visibility changes so the label stays in sync.
 */
function buildContextMenu(mainWindow: BrowserWindow): Menu {
  const isVisible = mainWindow.isVisible()

  return Menu.buildFromTemplate([
    {
      label: isVisible ? 'Hide FrostDeck' : 'Show FrostDeck',
      click: () => {
        if (mainWindow.isVisible()) {
          mainWindow.hide()
        } else {
          mainWindow.show()
          mainWindow.focus()
        }
        // Rebuild menu so label flips
        tray?.setContextMenu(buildContextMenu(mainWindow))
      }
    },
    { type: 'separator' },
    {
      label: 'Dashboard',
      click: () => {
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('navigate', '/')
      }
    },
    {
      label: 'Workflows',
      click: () => {
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('navigate', '/workflow')
      }
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: () => {
        mainWindow.show()
        mainWindow.focus()
        mainWindow.webContents.send('navigate', '/settings')
      }
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        // Destroy window first to avoid the close-to-tray interception
        mainWindow.destroy()
        app.quit()
      }
    }
  ])
}

/**
 * Initialise the system tray icon and context menu.
 */
export function createTrayManager(mainWindow: BrowserWindow): Tray | null {
  try {
    // One picture per screen scale, each drawn for its own size.
    const icon = nativeImage.createEmpty()
    for (const [scaleFactor, size] of [[1, 16], [1.5, 24], [2, 32], [3, 48]]) {
      icon.addRepresentation({ scaleFactor, width: size, height: size, buffer: readFileSync(resourcePath(`tray/${size}.png`)) })
    }

    tray = new Tray(icon)
    tray.setToolTip('FrostDeck')
    tray.setContextMenu(buildContextMenu(mainWindow))

    // Single click toggles visibility
    tray.on('click', () => {
      if (mainWindow.isVisible()) {
        mainWindow.hide()
      } else {
        mainWindow.show()
        mainWindow.focus()
      }
      // Rebuild menu so label stays in sync
      tray?.setContextMenu(buildContextMenu(mainWindow))
    })

    // Keep menu label in sync when window is shown/hidden via other means
    mainWindow.on('show', () => {
      tray?.setContextMenu(buildContextMenu(mainWindow))
    })
    mainWindow.on('hide', () => {
      tray?.setContextMenu(buildContextMenu(mainWindow))
    })

    return tray
  } catch (err) {
    console.error('Failed to create tray:', err)
    return null
  }
}

/**
 * Show a one-time balloon notification telling the user the app is still
 * running in the system tray.
 */
export function showMinimizeToTrayBalloon(): void {
  if (hasShownTrayBalloon || !tray) return
  hasShownTrayBalloon = true

  tray.displayBalloon({
    title: 'FrostDeck is still running',
    content: 'Your schedules and shortcuts keep working. Open it again from the tray.',
    icon: nativeImage.createFromPath(resourcePath('icon.png')),
  })
}

/**
 * Clean up the tray icon on app quit.
 */
export function destroyTray(): void {
  if (tray) {
    tray.destroy()
    tray = null
  }
}
