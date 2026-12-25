// ---------------------------------------------------------------------------
// FrostDeck  -  Filesystem node config forms
// ---------------------------------------------------------------------------
// Config panels for the 11 filesystem nodes implemented in
// electron/services/workflow-executors/filesystem-nodes-executor.ts
// ---------------------------------------------------------------------------

import {
  Input,
  Button,
  Switch,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Badge,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { AlertTriangle, FolderOpen } from 'lucide-react'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// CreateFolderConfig
// ---------------------------------------------------------------------------

export function CreateFolderConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const recursive = config.recursive !== false

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Folder path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\new-folder"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openDirectory({
              title: 'Select parent folder',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Folder path is required</p>
      )}

      {/* Recursive */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Create parents recursively
        </span>
        <Switch
          checked={recursive}
          onCheckedChange={(v) => onChange('recursive', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {recursive
          ? 'Missing parent directories will be created automatically'
          : 'Fails if the parent directory does not already exist'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FileExistsConfig
// ---------------------------------------------------------------------------

export function FileExistsConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\check"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file or folder to check',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Path is required</p>
      )}

      <div className="rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Two output branches: <strong>exists</strong> (path found) and <strong>missing</strong> (not found).
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FileInfoConfig
// ---------------------------------------------------------------------------

export function FileInfoConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file-or-folder"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file or folder',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Path is required</p>
      )}

      <div className="rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Returns size, mtime/ctime/atime/birthtime, type flags, mode, uid, gid.
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// RenameFileConfig
// ---------------------------------------------------------------------------

export function RenameFileConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const newName = (config.newName as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Current path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file.txt"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to rename',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Current path is required</p>
      )}

      {/* New name */}
      <ExpressionInput
        label="New name"
        value={newName}
        onChange={(e) => onChange('newName', e.target.value)}
        placeholder="renamed-file.txt"
      />
      <p className="text-small text-text-3 -mt-2">
        New name only, must not contain slashes. Use Move File for cross-directory moves.
      </p>

      {!newName && (
        <p className="text-small text-warn mt-1">&#9888; New name is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// RevealInFolderConfig
// ---------------------------------------------------------------------------

export function RevealInFolderConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\item"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file or folder to reveal',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Path is required</p>
      )}

      <div className="rounded-small bg-hover px-3 py-2 text-small text-text-3">
        Opens Explorer/Finder with this item selected.
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// OpenFolderConfig
// ---------------------------------------------------------------------------

export function OpenFolderConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Folder path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\folder"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openDirectory({
              title: 'Select folder to open',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Folder path is required</p>
      )}

      <div className="flex items-start gap-2 rounded-small bg-hover px-3 py-2 text-small text-text-3">
        <FolderOpen className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          Opens Explorer/Finder at the given folder. Tip: use {'{{_downloads}}'}, {'{{_desktop}}'}, {'{{_documents}}'} or other path templates.
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// OpenWithConfig
// ---------------------------------------------------------------------------

export function OpenWithConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const appPath = (config.appPath as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file.ext"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to open',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; File path is required</p>
      )}

      {/* App path (optional) */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Application path (optional)"
          value={appPath}
          onChange={(e) => onChange('appPath', e.target.value)}
          placeholder="Leave empty to use default app"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select application',
            })
            if (result) onChange('appPath', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// TrashFileConfig
// ---------------------------------------------------------------------------

export function TrashFileConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Warning */}
      <div className="flex items-start gap-2 p-2 rounded-check border border-edge">
        <AlertTriangle className="w-4 h-4 text-warn shrink-0 mt-0.5" />
        <p className="text-small text-text-2">
          Moves to OS recycle bin (safer than Delete). Can be restored from the bin.
        </p>
      </div>

      <div>
        <Badge variant="warning">Moves to the OS recycle bin (not permanent delete).</Badge>
      </div>

      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\item"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file or folder to trash',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; Path is required</p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// FindFilesConfig
// ---------------------------------------------------------------------------

export function FindFilesConfig({ config, onChange }: ConfigProps) {
  const directory = (config.directory as string) ?? ''
  const glob = (config.glob as string) ?? '*'
  const recursive = config.recursive !== false
  const maxResults = (config.maxResults as number) ?? 1000
  const followSymlinks = config.followSymlinks === true

  return (
    <div className="flex flex-col gap-4">
      {/* Directory */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Directory"
          value={directory}
          onChange={(e) => onChange('directory', e.target.value)}
          placeholder="C:\\path\\to\\search"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openDirectory({
              title: 'Select directory to search',
            })
            if (result) onChange('directory', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!directory && (
        <p className="text-small text-warn mt-1">&#9888; Directory is required</p>
      )}

      {/* Glob */}
      <ExpressionInput
        label="Glob pattern"
        value={glob}
        onChange={(e) => onChange('glob', e.target.value)}
        placeholder="*"
      />
      <p className="text-small text-text-3 -mt-2">
        Matches against basenames. Examples: <code>*.txt</code>, <code>report*.csv</code>, <code>*.{'{pdf,docx}'}</code> (basic glob only, use find-files output in downstream loops for advanced filtering).
      </p>

      {/* Max results */}
      <Input
        type="number"
        label="Max results"
        value={maxResults}
        onChange={(e) => onChange('maxResults', Number(e.target.value))}
        placeholder="1000"
      />

      {/* Recursive */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Recursive
        </span>
        <Switch
          checked={recursive}
          onCheckedChange={(v) => onChange('recursive', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {recursive
          ? 'Descends into subdirectories'
          : 'Only searches the top-level directory'}
      </p>

      {/* Follow symlinks */}
      <div className="flex items-center justify-between">
        <span className="text-note font-medium text-text-2">
          Follow symlinks
        </span>
        <Switch
          checked={followSymlinks}
          onCheckedChange={(v) => onChange('followSymlinks', v)}
        />
      </div>
      <p className="text-small text-text-3 -mt-2">
        {followSymlinks
          ? 'Resolves symbolic links (beware of loops)'
          : 'Skips symbolic links (safer default)'}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------------------
// FileHashConfig
// ---------------------------------------------------------------------------

export function FileHashConfig({ config, onChange }: ConfigProps) {
  const path = (config.path as string) ?? ''
  const algorithm = (config.algorithm as string) ?? 'sha256'

  return (
    <div className="flex flex-col gap-4">
      {/* Path */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="File path"
          value={path}
          onChange={(e) => onChange('path', e.target.value)}
          placeholder="C:\\path\\to\\file"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select file to hash',
            })
            if (result) onChange('path', result)
          }}
        >
          Browse
        </Button>
      </div>
      <p className="text-small text-text-3">
        Tip: use {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_home}}'} for system paths.
      </p>

      {!path && (
        <p className="text-small text-warn mt-1">&#9888; File path is required</p>
      )}

      {/* Algorithm */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Algorithm
        </label>
        <Select value={algorithm} onValueChange={(v) => onChange('algorithm', v)}>
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="md5">MD5</SelectItem>
            <SelectItem value="sha1">SHA-1</SelectItem>
            <SelectItem value="sha256">SHA-256</SelectItem>
            <SelectItem value="sha512">SHA-512</SelectItem>
          </SelectContent>
        </Select>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// PathExpandConfig
// ---------------------------------------------------------------------------

export function PathExpandConfig({ config, onChange }: ConfigProps) {
  const template = (config.template as string) ?? ''

  return (
    <div className="flex flex-col gap-4">
      {/* Template */}
      <ExpressionInput
        label="Path template"
        value={template}
        onChange={(e) => onChange('template', e.target.value)}
        placeholder="~/Downloads/{{_date}}-backup"
      />
      <p className="text-small text-text-3 -mt-2">
        Expands <code>~</code>, <code>$VAR</code>, <code>%VAR%</code>, and {'{{_desktop}}'} / {'{{_downloads}}'} / {'{{_documents}}'} / {'{{_home}}'} style templates into a concrete absolute path.
      </p>

      {!template && (
        <p className="text-small text-warn mt-1">&#9888; Template is required</p>
      )}
    </div>
  )
}
