// ---------------------------------------------------------------------------
// FrostDeck  -  System Shortcut node config forms
// (system-paths, show-desktop, lock-screen, set-wallpaper, open-settings,
//  volume-control, brightness-control, cpu-memory-snapshot)
// ---------------------------------------------------------------------------

import {
  Button,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Slider,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// Shared: muted info block — matches ClipboardPasteConfig styling
// ---------------------------------------------------------------------------

function InfoBlock({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-control bg-frost border border-edge px-3 py-3">
      <p className="text-small text-text-2 leading-relaxed">
        {children}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SystemPathsConfig — no config
// ---------------------------------------------------------------------------

export function SystemPathsConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col gap-4">
      <InfoBlock>
        Returns <code className="font-mono text-accent">{`{ home, desktop, documents, downloads, pictures, music, videos, appData, userData, temp, cache, platform, arch, release, hostname, username }`}</code>. Use downstream as <code className="font-mono text-accent">{`{{nodeId.home}}`}</code> etc.
      </InfoBlock>
    </div>
  )
}

// ---------------------------------------------------------------------------
// ShowDesktopConfig — no config
// ---------------------------------------------------------------------------

export function ShowDesktopConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col gap-4">
      <InfoBlock>
        Minimizes/toggles all windows (Win+D on Windows, Mission Control on macOS).
      </InfoBlock>
    </div>
  )
}

// ---------------------------------------------------------------------------
// LockScreenConfig — no config
// ---------------------------------------------------------------------------

export function LockScreenConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col gap-4">
      <InfoBlock>
        Locks the workstation. Does not log you out.
      </InfoBlock>
    </div>
  )
}

// ---------------------------------------------------------------------------
// SetWallpaperConfig
// ---------------------------------------------------------------------------

const WALLPAPER_STYLES = [
  { value: 'fill', label: 'Fill' },
  { value: 'fit', label: 'Fit' },
  { value: 'stretch', label: 'Stretch' },
  { value: 'tile', label: 'Tile' },
  { value: 'center', label: 'Center' },
]

export function SetWallpaperConfig({ config, onChange }: ConfigProps) {
  const imgPath = (config.path as string) ?? ''
  const style = (config.style as string) ?? 'fill'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Image path"
          value={imgPath}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\Users\\...\\wallpaper.jpg"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select wallpaper image',
              filters: [{ name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'bmp'] }],
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Style
        </label>
        <Select value={style} onValueChange={(v) => onChange('style', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {WALLPAPER_STYLES.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {!imgPath && (
        <p className="text-small text-warn mt-1">&#9888; Image path is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// OpenSettingsConfig
// ---------------------------------------------------------------------------

const SETTINGS_PANELS = [
  { value: 'general', label: 'General' },
  { value: 'display', label: 'Display' },
  { value: 'sound', label: 'Sound' },
  { value: 'network', label: 'Network' },
  { value: 'storage', label: 'Storage' },
  { value: 'update', label: 'Update' },
  { value: 'privacy', label: 'Privacy' },
  { value: 'bluetooth', label: 'Bluetooth' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'mouse', label: 'Mouse' },
  { value: 'keyboard', label: 'Keyboard' },
  { value: 'apps', label: 'Apps' },
  { value: 'accounts', label: 'Accounts' },
]

export function OpenSettingsConfig({ config, onChange }: ConfigProps) {
  const panel = (config.panel as string) ?? 'general'

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Panel
        </label>
        <Select value={panel} onValueChange={(v) => onChange('panel', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SETTINGS_PANELS.map((p) => (
              <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// VolumeControlConfig
// ---------------------------------------------------------------------------

const VOLUME_ACTIONS = [
  { value: 'mute', label: 'Mute' },
  { value: 'unmute', label: 'Unmute' },
  { value: 'up', label: 'Volume up' },
  { value: 'down', label: 'Volume down' },
  { value: 'set', label: 'Set level' },
]

export function VolumeControlConfig({ config, onChange }: ConfigProps) {
  const action = (config.action as string) ?? 'set'
  const level = (config.level as number) ?? 50

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {VOLUME_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {action === 'set' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-note font-medium text-text-2">
            Level: {level}%
          </label>
          <Slider
            min={0}
            max={100}
            step={1}
            value={[level]}
            onValueChange={(v) => onChange('level', v[0])}
          />
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// BrightnessControlConfig
// ---------------------------------------------------------------------------

const BRIGHTNESS_ACTIONS = [
  { value: 'up', label: 'Brightness up' },
  { value: 'down', label: 'Brightness down' },
  { value: 'set', label: 'Set level' },
]

export function BrightnessControlConfig({ config, onChange }: ConfigProps) {
  const action = (config.action as string) ?? 'set'
  const level = (config.level as number) ?? 70

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Action
        </label>
        <Select value={action} onValueChange={(v) => onChange('action', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {BRIGHTNESS_ACTIONS.map((a) => (
              <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {action === 'set' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-note font-medium text-text-2">
            Level: {level}%
          </label>
          <Slider
            min={0}
            max={100}
            step={1}
            value={[level]}
            onValueChange={(v) => onChange('level', v[0])}
          />
        </div>
      )}

      <InfoBlock>
        Windows/Linux: native support. macOS: requires <code className="font-mono text-accent">brew install brightness</code>.
      </InfoBlock>
    </div>
  )
}

// ---------------------------------------------------------------------------
// CpuMemorySnapshotConfig — no config
// ---------------------------------------------------------------------------

export function CpuMemorySnapshotConfig(_props: ConfigProps) {
  return (
    <div className="flex flex-col gap-4">
      <InfoBlock>
        Returns <code className="font-mono text-accent">{`{ cpuPct, ramUsedGB, ramTotalGB, ramPct, platform, arch, cores, uptimeSec }`}</code>.
      </InfoBlock>
    </div>
  )
}
