// ---------------------------------------------------------------------------
// FrostDeck  -  PathInput  (text field + Browse button)
// ---------------------------------------------------------------------------
//
// Any config field that takes a file-system path (save destination, cwd,
// file to read, folder to list, …) should use this component so users get
// a native picker instead of typing out full paths by hand.
//
// Modes:
//   • mode="save-file"    → `showSaveDialog` (prompts for a new/overwrite path)
//   • mode="open-file"    → `showOpenDialog` (must exist)
//   • mode="open-directory" → `showOpenDialog` with openDirectory
//
// Also supports template variables like `{{_desktop}}/qr.png` — the text
// input accepts any string; the picker just pre-fills it.
// ---------------------------------------------------------------------------

import { useCallback } from 'react'
import { FolderOpen, File as FileIcon, Save } from 'lucide-react'
import { Input } from '@/components/ui'

export type PathMode = 'save-file' | 'open-file' | 'open-directory'

interface PathInputProps {
  value: string
  onChange: (next: string) => void
  mode?: PathMode
  label?: string
  placeholder?: string
  /**
   * Suggested filters for file dialogs.
   * Example: [{ name: 'Images', extensions: ['png', 'jpg', 'svg'] }]
   */
  filters?: { name: string; extensions: string[] }[]
  /** Title for the dialog window. */
  dialogTitle?: string
  /**
   * When set, used to suggest a default filename for save dialogs. If empty,
   * the current `value` is used. Useful for "derive from URL".
   */
  defaultFilename?: string
  className?: string
}

export function PathInput({
  value,
  onChange,
  mode = 'save-file',
  label,
  placeholder,
  filters,
  dialogTitle,
  defaultFilename,
  className,
}: PathInputProps) {
  const handleBrowse = useCallback(async () => {
    const dialog = (window as { api?: { dialog?: {
      openFile?: (opts?: { filters?: { name: string; extensions: string[] }[]; title?: string }) => Promise<string | null>
      openDirectory?: (opts?: { title?: string; defaultPath?: string }) => Promise<string | null>
      saveFile?: (opts?: { defaultPath?: string; filters?: { name: string; extensions: string[] }[]; title?: string }) => Promise<string | null>
    } } }).api?.dialog
    if (!dialog) return

    try {
      let result: string | null = null
      if (mode === 'save-file') {
        result = await dialog.saveFile?.({
          defaultPath: value || defaultFilename || undefined,
          filters,
          title: dialogTitle ?? 'Save to…',
        }) ?? null
      } else if (mode === 'open-file') {
        result = await dialog.openFile?.({
          filters,
          title: dialogTitle ?? 'Choose a file',
        }) ?? null
      } else {
        result = await dialog.openDirectory?.({
          defaultPath: value || undefined,
          title: dialogTitle ?? 'Choose a folder',
        }) ?? null
      }
      if (result) onChange(result)
    } catch {
      // User cancelled or dialog failed — silently ignore
    }
  }, [mode, value, defaultFilename, filters, dialogTitle, onChange])

  const Icon = mode === 'save-file' ? Save : mode === 'open-directory' ? FolderOpen : FileIcon
  const buttonLabel = mode === 'save-file' ? 'Save As' : mode === 'open-directory' ? 'Browse' : 'Choose'

  return (
    <div className={`flex items-end gap-1.5 ${className ?? ''}`}>
      <div className="flex-1">
        <Input
          label={label}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={
            placeholder ??
            (mode === 'save-file'
              ? '{{_desktop}}/output.png'
              : mode === 'open-directory'
                ? '{{_documents}}'
                : '{{_downloads}}/data.csv')
          }
        />
      </div>
      <button
        type="button"
        onClick={handleBrowse}
        title={buttonLabel}
        className="shrink-0 mb-0 flex items-center gap-1 rounded-small border border-edge bg-frost px-2.5 py-1.5 text-small font-medium text-text-2 hover:bg-hover transition-colors"
      >
        <Icon className="w-3 h-3" />
        {buttonLabel}
      </button>
    </div>
  )
}
