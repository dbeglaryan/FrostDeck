// ---------------------------------------------------------------------------
// FrostDeck  -  System Shortcut Nodes Executor
// ---------------------------------------------------------------------------
// 8 nodes: system-paths, show-desktop, lock-screen, set-wallpaper,
//          open-settings, volume-control, brightness-control,
//          cpu-memory-snapshot
// ---------------------------------------------------------------------------

import { app, shell } from 'electron'
import * as os from 'os'
import { execFile } from 'child_process'
import { promisify } from 'util'
import { assertSafeWorkflowPath, assertSafeWorkflowUrl } from '../workflow-execution-guards'
import { expandPath } from '../path-templates'
import { psQuote } from '../../utils/powershell'
import { powershellHost } from '../powershell-host'

const execFileAsync = promisify(execFile)

export interface WorkflowExecutorResult {
  output: unknown
  activeHandle?: string
}

function createResult(output: unknown, activeHandle?: string): WorkflowExecutorResult {
  return { output, activeHandle }
}

// ---------------------------------------------------------------------------
// system-paths — return all well-known OS paths
// ---------------------------------------------------------------------------

export async function executeSystemPaths(): Promise<WorkflowExecutorResult> {
  function tryGet(name: string): string {
    try { return app.getPath(name as Parameters<typeof app.getPath>[0]) } catch { return '' }
  }
  return createResult({
    home: tryGet('home') || os.homedir(),
    desktop: tryGet('desktop'),
    documents: tryGet('documents'),
    downloads: tryGet('downloads'),
    pictures: tryGet('pictures'),
    music: tryGet('music'),
    videos: tryGet('videos'),
    appData: tryGet('appData'),
    userData: tryGet('userData'),
    temp: tryGet('temp') || os.tmpdir(),
    cache: tryGet('cache'),
    platform: process.platform,
    arch: process.arch,
    release: os.release(),
    hostname: os.hostname(),
    username: os.userInfo().username,
  })
}

// ---------------------------------------------------------------------------
// show-desktop — Win+D (Windows), Cmd+F3 / Mission Control (macOS)
// ---------------------------------------------------------------------------

export async function executeShowDesktop(): Promise<WorkflowExecutorResult> {
  if (process.platform === 'win32') {
    // Use the Shell.Application COM API — zero dependencies, reliable.
    await runPowerShell([
      '$ws = New-Object -ComObject Shell.Application',
      '$ws.ToggleDesktop()',
    ].join('; '))
    return createResult({ platform: 'win32', toggled: true })
  }
  if (process.platform === 'darwin') {
    // Mission Control Show Desktop keybinding
    await execFileAsync('osascript', ['-e', 'tell application "System Events" to key code 103'])
    return createResult({ platform: 'darwin', toggled: true })
  }
  // Linux: wmctrl / xdotool depending on distro — best-effort
  try {
    await execFileAsync('wmctrl', ['-k', 'on'])
    return createResult({ platform: 'linux', toggled: true })
  } catch {
    throw new Error('show-desktop: install wmctrl to use this node on Linux')
  }
}

// ---------------------------------------------------------------------------
// lock-screen — lock the workstation
// ---------------------------------------------------------------------------

export async function executeLockScreen(): Promise<WorkflowExecutorResult> {
  if (process.platform === 'win32') {
    await execFileAsync('rundll32.exe', ['user32.dll,LockWorkStation'])
    return createResult({ platform: 'win32', locked: true })
  }
  if (process.platform === 'darwin') {
    await execFileAsync('pmset', ['displaysleepnow'])
    return createResult({ platform: 'darwin', locked: true })
  }
  // Linux: try common lockers
  for (const cmd of ['loginctl', 'gnome-screensaver-command', 'xdg-screensaver']) {
    try {
      if (cmd === 'loginctl') {
        await execFileAsync(cmd, ['lock-session'])
      } else if (cmd === 'gnome-screensaver-command') {
        await execFileAsync(cmd, ['--lock'])
      } else {
        await execFileAsync(cmd, ['lock'])
      }
      return createResult({ platform: 'linux', locked: true, via: cmd })
    } catch { /* try next */ }
  }
  throw new Error('lock-screen: no supported lock command found on this Linux system')
}

// ---------------------------------------------------------------------------
// set-wallpaper — change desktop wallpaper (Win/macOS)
// ---------------------------------------------------------------------------

export async function executeSetWallpaper(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const raw = String(config.path ?? '').trim()
  if (!raw) throw new Error('set-wallpaper: path is required')
  const imagePath = assertSafeWorkflowPath(expandPath(raw), 'Wallpaper path')
  const style = String(config.style ?? 'fill').toLowerCase()

  if (process.platform === 'win32') {
    // Windows registry values for wallpaper style:
    //   0 = Center, 1 = Tile, 2 = Stretch, 6 = Fit, 10 = Fill, 22 = Span
    const styleMap: Record<string, { wpStyle: string; tileWallpaper: string }> = {
      fill: { wpStyle: '10', tileWallpaper: '0' },
      fit: { wpStyle: '6', tileWallpaper: '0' },
      stretch: { wpStyle: '2', tileWallpaper: '0' },
      tile: { wpStyle: '0', tileWallpaper: '1' },
      center: { wpStyle: '0', tileWallpaper: '0' },
    }
    const s = styleMap[style] ?? styleMap.fill
    const ps = [
      `reg add "HKCU\\Control Panel\\Desktop" /v WallpaperStyle /t REG_SZ /d ${s.wpStyle} /f | Out-Null`,
      `reg add "HKCU\\Control Panel\\Desktop" /v TileWallpaper /t REG_SZ /d ${s.tileWallpaper} /f | Out-Null`,
      `Add-Type -TypeDefinition 'using System; using System.Runtime.InteropServices; public static class Wallpaper { [DllImport("user32.dll", CharSet = CharSet.Auto)] public static extern int SystemParametersInfo(int uAction, int uParam, string lpvParam, int fuWinIni); }'`,
      `[Wallpaper]::SystemParametersInfo(20, 0, ${psQuote(imagePath)}, 3)`,
    ].join('; ')
    await runPowerShell(ps)
    return createResult({ path: imagePath, style, applied: true })
  }

  if (process.platform === 'darwin') {
    const osa = `tell application "System Events" to tell every desktop to set picture to "${imagePath.replace(/"/g, '\\"')}"`
    await execFileAsync('osascript', ['-e', osa])
    return createResult({ path: imagePath, style: 'os-default', applied: true })
  }

  // Linux (GNOME): gsettings. Other DEs vary.
  try {
    await execFileAsync('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri', `file://${imagePath}`])
    await execFileAsync('gsettings', ['set', 'org.gnome.desktop.background', 'picture-uri-dark', `file://${imagePath}`])
    return createResult({ path: imagePath, style: 'gnome', applied: true })
  } catch {
    throw new Error('set-wallpaper: this desktop environment is not yet supported')
  }
}

// ---------------------------------------------------------------------------
// open-settings — open an OS settings panel
// ---------------------------------------------------------------------------

export async function executeOpenSettings(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const panel = String(config.panel ?? 'general').toLowerCase()

  if (process.platform === 'win32') {
    const map: Record<string, string> = {
      general: 'ms-settings:',
      display: 'ms-settings:display',
      sound: 'ms-settings:sound',
      network: 'ms-settings:network',
      storage: 'ms-settings:storagesense',
      update: 'ms-settings:windowsupdate',
      privacy: 'ms-settings:privacy',
      bluetooth: 'ms-settings:bluetooth',
      wifi: 'ms-settings:network-wifi',
      mouse: 'ms-settings:mousetouchpad',
      keyboard: 'ms-settings:keyboard',
      apps: 'ms-settings:appsfeatures',
      accounts: 'ms-settings:yourinfo',
    }
    const uri = assertSafeWorkflowUrl(map[panel] ?? 'ms-settings:', 'open-settings', ['ms-settings:'])
    await shell.openExternal(uri)
    return createResult({ panel, uri, opened: true })
  }

  if (process.platform === 'darwin') {
    const map: Record<string, string> = {
      general: 'x-apple.systempreferences:com.apple.preference',
      display: 'x-apple.systempreferences:com.apple.preference.displays',
      sound: 'x-apple.systempreferences:com.apple.preference.sound',
      network: 'x-apple.systempreferences:com.apple.preference.network',
      privacy: 'x-apple.systempreferences:com.apple.preference.security',
      bluetooth: 'x-apple.systempreferences:com.apple.preferences.Bluetooth',
      wifi: 'x-apple.systempreferences:com.apple.preference.network',
      keyboard: 'x-apple.systempreferences:com.apple.preference.keyboard',
      mouse: 'x-apple.systempreferences:com.apple.preference.mouse',
      update: 'x-apple.systempreferences:com.apple.preferences.softwareupdate',
    }
    const uri = assertSafeWorkflowUrl(map[panel] ?? 'x-apple.systempreferences:', 'open-settings', ['x-apple.systempreferences:'])
    await shell.openExternal(uri)
    return createResult({ panel, uri, opened: true })
  }

  // Linux: best-effort — try gnome-control-center
  try {
    await execFileAsync('gnome-control-center', panel === 'general' ? [] : [panel])
    return createResult({ panel, opened: true })
  } catch {
    throw new Error('open-settings: this desktop environment is not supported')
  }
}

// ---------------------------------------------------------------------------
// volume-control — mute / unmute / up / down / set (0-100)
// ---------------------------------------------------------------------------

export async function executeVolumeControl(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const action = String(config.action ?? 'set').toLowerCase()
  const level = Math.max(0, Math.min(100, Number(config.level ?? 50)))

  if (process.platform === 'win32') {
    // Use the Core Audio API (IAudioEndpointVolume) via PowerShell Add-Type.
    // This gives precise 0-100% control, real mute, and returns the actual
    // resulting level — vastly better than WScript.Shell.SendKeys (which
    // just types Unicode characters and never actually touches the volume).
    const out = await runPowerShell(buildCoreAudioScript(action, level))
    const parsed = parseVolumeScriptOutput(out)
    return createResult({ action, ...parsed })
  }

  if (process.platform === 'darwin') {
    if (action === 'set') {
      await execFileAsync('osascript', ['-e', `set volume output volume ${level}`])
      return createResult({ action, level })
    }
    if (action === 'mute') {
      await execFileAsync('osascript', ['-e', 'set volume output muted true'])
      return createResult({ action, muted: true })
    }
    if (action === 'unmute') {
      await execFileAsync('osascript', ['-e', 'set volume output muted false'])
      return createResult({ action, muted: false })
    }
    const delta = action === 'up' ? 6 : -6
    await execFileAsync('osascript', ['-e', `set volume output volume ((output volume of (get volume settings)) + ${delta})`])
    return createResult({ action })
  }

  // Linux: amixer
  if (action === 'set') {
    await execFileAsync('amixer', ['set', 'Master', `${level}%`])
  } else if (action === 'up') {
    await execFileAsync('amixer', ['set', 'Master', '5%+'])
  } else if (action === 'down') {
    await execFileAsync('amixer', ['set', 'Master', '5%-'])
  } else if (action === 'mute') {
    await execFileAsync('amixer', ['set', 'Master', 'mute'])
  } else if (action === 'unmute') {
    await execFileAsync('amixer', ['set', 'Master', 'unmute'])
  }
  return createResult({ action, level })
}

// ---------------------------------------------------------------------------
// brightness-control — up/down/set (0-100)
// ---------------------------------------------------------------------------

export async function executeBrightnessControl(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const action = String(config.action ?? 'set').toLowerCase()
  const level = Math.max(0, Math.min(100, Number(config.level ?? 70)))

  if (process.platform === 'win32') {
    // WMI lets us set monitor brightness directly.
    if (action === 'set') {
      const ps = `(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${level})`
      await runPowerShell(ps)
      return createResult({ action, level })
    }
    // up/down: read current, adjust, set
    const current = await runPowerShell('(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness).CurrentBrightness').catch(() => '50')
    const curNum = parseInt(String(current).trim(), 10) || 50
    const next = action === 'up' ? Math.min(100, curNum + 10) : Math.max(0, curNum - 10)
    await runPowerShell(`(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods).WmiSetBrightness(1, ${next})`)
    return createResult({ action, previous: curNum, level: next })
  }

  if (process.platform === 'darwin') {
    // macOS: requires `brightness` CLI (brew install brightness)
    try {
      if (action === 'set') {
        await execFileAsync('brightness', [String(level / 100)])
      } else {
        const current = await execFileAsync('brightness', ['-l']).catch(() => ({ stdout: '0.5' }))
        const cur = parseFloat(String(current.stdout).match(/brightness ([\d.]+)/)?.[1] ?? '0.5')
        const next = action === 'up' ? Math.min(1, cur + 0.1) : Math.max(0, cur - 0.1)
        await execFileAsync('brightness', [String(next)])
      }
      return createResult({ action, level })
    } catch {
      throw new Error('brightness-control: install `brightness` via Homebrew for macOS support')
    }
  }

  // Linux: brightnessctl / xbacklight
  try {
    if (action === 'set') {
      await execFileAsync('brightnessctl', ['set', `${level}%`])
    } else if (action === 'up') {
      await execFileAsync('brightnessctl', ['set', '+10%'])
    } else {
      await execFileAsync('brightnessctl', ['set', '10%-'])
    }
    return createResult({ action, level })
  } catch {
    throw new Error('brightness-control: install brightnessctl to use this node on Linux')
  }
}

// ---------------------------------------------------------------------------
// cpu-memory-snapshot — quick system metrics
// ---------------------------------------------------------------------------

function cpuSamplePercent(ms: number): Promise<number> {
  return new Promise((resolve) => {
    const start = os.cpus()
    setTimeout(() => {
      const end = os.cpus()
      let idleDiff = 0
      let totalDiff = 0
      for (let i = 0; i < end.length; i++) {
        const s = start[i].times
        const e = end[i].times
        const sTotal = s.user + s.nice + s.sys + s.idle + s.irq
        const eTotal = e.user + e.nice + e.sys + e.idle + e.irq
        idleDiff += e.idle - s.idle
        totalDiff += eTotal - sTotal
      }
      const pct = totalDiff === 0 ? 0 : Math.max(0, Math.min(100, (1 - idleDiff / totalDiff) * 100))
      resolve(Math.round(pct))
    }, ms)
  })
}

export async function executeCpuMemorySnapshot(): Promise<WorkflowExecutorResult> {
  const cpuPct = await cpuSamplePercent(200)
  const total = os.totalmem()
  const free = os.freemem()
  const used = total - free
  const toGB = (b: number): number => Math.round((b / 1024 / 1024 / 1024) * 10) / 10
  return createResult({
    cpuPct,
    ramUsedGB: toGB(used),
    ramTotalGB: toGB(total),
    ramFreeGB: toGB(free),
    ramPct: Math.round((used / total) * 100),
    platform: process.platform,
    arch: process.arch,
    cores: os.cpus().length,
    uptimeSec: Math.round(os.uptime()),
  })
}

// ---------------------------------------------------------------------------
// Internal: Core Audio PowerShell script builder
// ---------------------------------------------------------------------------
// Wraps the Windows IAudioEndpointVolume COM interface via Add-Type so we
// can precisely set/get volume and toggle mute — the same thing the
// volume slider in the system tray uses. Emits structured output lines
// the caller parses (VOLUME=0.42, MUTED=False).
// ---------------------------------------------------------------------------

// Cached script body — the Add-Type definition is expensive to recompile
// every call, so we share one script body and parameterize the action.
const CORE_AUDIO_TYPES = `
Add-Type -ErrorAction SilentlyContinue -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IAudioEndpointVolume {
  int NotImpl1();
  int NotImpl2();
  int GetChannelCount(out uint pnChannelCount);
  int SetMasterVolumeLevel(float fLevelDB, Guid pguidEventContext);
  int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
  int GetMasterVolumeLevel(out float pfLevelDB);
  int GetMasterVolumeLevelScalar(out float pfLevel);
  int SetChannelVolumeLevel(uint nChannel, float fLevelDB, Guid pguidEventContext);
  int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, Guid pguidEventContext);
  int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
  int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
  int GetMute(out bool pbMute);
  int GetVolumeStepInfo(out uint pnStep, out uint pnStepCount);
  int VolumeStepUp(Guid pguidEventContext);
  int VolumeStepDown(Guid pguidEventContext);
  int QueryHardwareSupport(out uint pdwHardwareSupportMask);
  int GetVolumeRange(out float pflVolumeMindB, out float pflVolumeMaxdB, out float pflVolumeIncrementdB);
}

[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDevice {
  int Activate(ref Guid iid, uint dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
public interface IMMDeviceEnumerator {
  int NotImpl1();
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppDevice);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
public class MMDeviceEnumeratorClass { }

public static class FrostDeckAudio {
  private static IAudioEndpointVolume GetEndpoint() {
    var enumerator = new MMDeviceEnumeratorClass() as IMMDeviceEnumerator;
    IMMDevice device;
    enumerator.GetDefaultAudioEndpoint(0, 1, out device); // eRender, eMultimedia
    var iid = typeof(IAudioEndpointVolume).GUID;
    object iface;
    device.Activate(ref iid, 23, IntPtr.Zero, out iface); // CLSCTX_ALL
    return iface as IAudioEndpointVolume;
  }
  public static float GetVolume() {
    var endpoint = GetEndpoint();
    float level;
    endpoint.GetMasterVolumeLevelScalar(out level);
    return level;
  }
  public static void SetVolume(float scalar) {
    var endpoint = GetEndpoint();
    if (scalar < 0f) scalar = 0f; else if (scalar > 1f) scalar = 1f;
    endpoint.SetMasterVolumeLevelScalar(scalar, Guid.Empty);
  }
  public static void StepUp()   { GetEndpoint().VolumeStepUp(Guid.Empty); }
  public static void StepDown() { GetEndpoint().VolumeStepDown(Guid.Empty); }
  public static bool GetMute()  { var e = GetEndpoint(); bool m; e.GetMute(out m); return m; }
  public static void SetMute(bool mute) { GetEndpoint().SetMute(mute, Guid.Empty); }
}
"@
`

function buildCoreAudioScript(action: string, level: number): string {
  const body = (() => {
    switch (action) {
      case 'up':     return '[FrostDeckAudio]::StepUp()'
      case 'down':   return '[FrostDeckAudio]::StepDown()'
      case 'mute':   return '[FrostDeckAudio]::SetMute($true)'
      case 'unmute': return '[FrostDeckAudio]::SetMute($false)'
      case 'toggle': return '[FrostDeckAudio]::SetMute(-not [FrostDeckAudio]::GetMute())'
      case 'set':    return `[FrostDeckAudio]::SetVolume(${(level / 100).toFixed(4)})`
      default:       return '' // report-only
    }
  })()
  return [
    CORE_AUDIO_TYPES,
    body,
    '$v = [FrostDeckAudio]::GetVolume()',
    '$m = [FrostDeckAudio]::GetMute()',
    'Write-Output ("VOLUME=" + $v)',
    'Write-Output ("MUTED=" + $m)',
  ].join('; ')
}

function parseVolumeScriptOutput(stdout: string): { level: number; muted: boolean } {
  let scalar = 0
  let muted = false
  for (const line of stdout.split(/\r?\n/)) {
    const v = line.match(/^VOLUME=(.+)$/)
    if (v) {
      const n = Number(v[1].trim())
      if (Number.isFinite(n)) scalar = n
    }
    const m = line.match(/^MUTED=(.+)$/)
    if (m) {
      muted = m[1].trim().toLowerCase() === 'true'
    }
  }
  return { level: Math.round(scalar * 100), muted }
}

// ---------------------------------------------------------------------------
// Internal helper: run a one-off PowerShell script on the long-lived host.
// ---------------------------------------------------------------------------

async function runPowerShell(script: string, timeoutMs = 15000): Promise<string> {
  const result = await powershellHost.run(script, timeoutMs)
  if (result.exitCode !== 0 && result.stderr) {
    throw new Error(result.stderr.trim() || `PowerShell exited ${result.exitCode}`)
  }
  return result.stdout
}
