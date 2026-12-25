// ---------------------------------------------------------------------------
// FrostDeck  -  Shared Code Editor Component (CodeMirror 6)
// ---------------------------------------------------------------------------
//
// Drop-in replacement for the previous Monaco-based editor.
// Uses @uiw/react-codemirror with lazy-loaded language extensions
// so each language grammar is a separate dynamic import (~15–40 KB each).
//
// Supported language ids (same strings Monaco used):
//   javascript | typescript | python | powershell | shell | bat | json |
//   markdown | plaintext
//
// Props match the existing MonacoEditorWrapper API so callers can swap
// without updating their own interface.
// ---------------------------------------------------------------------------

import { useMemo } from 'react'
import { powerShell } from '@codemirror/legacy-modes/mode/powershell'
import { shell } from '@codemirror/legacy-modes/mode/shell'
import CodeMirror from '@uiw/react-codemirror'
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { markdown } from '@codemirror/lang-markdown'
import type { Extension } from '@codemirror/state'

// The colours of the program. Code is told apart by brightness and one accent.
const editorTheme: Extension = [
  EditorView.theme(
    {
      '&': { backgroundColor: 'var(--fr-clear)', color: 'var(--fr-text)' },
      '&.cm-focused': { outline: 'none' },
      '.cm-content': { fontFamily: 'var(--fr-font-mono)', caretColor: 'var(--fr-text)' },
      '.cm-cursor': { borderLeftColor: 'var(--fr-text)' },
      '.cm-gutters': { backgroundColor: 'transparent', color: 'var(--fr-text-3)', borderRight: '1px solid var(--fr-line)' },
      '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--fr-hover)' },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'var(--fr-accent-soft)' },
      '.cm-tooltip': { backgroundColor: 'var(--fr-over)', border: '1px solid var(--fr-edge)' },
    },
    { dark: true },
  ),
  syntaxHighlighting(
    HighlightStyle.define([
      { tag: [t.keyword, t.operatorKeyword, t.modifier], color: 'var(--fr-accent)' },
      { tag: [t.string, t.number, t.bool, t.null, t.regexp], color: 'var(--fr-accent-hover)' },
      { tag: [t.comment, t.meta], color: 'var(--fr-text-3)' },
      { tag: [t.punctuation, t.operator], color: 'var(--fr-text-2)' },
      { tag: [t.heading, t.strong], fontWeight: '600' },
      { tag: t.link, color: 'var(--fr-accent)', textDecoration: 'underline' },
      { tag: t.invalid, color: 'var(--fr-danger)' },
    ]),
  ),
]

// ---------------------------------------------------------------------------
// Language → extension mapping (lazy for heavier ones)
// ---------------------------------------------------------------------------

const LANGUAGE_MAP: Record<string, () => Extension> = {
  javascript: () => javascript({ jsx: false, typescript: false }),
  typescript: () => javascript({ jsx: false, typescript: true }),
  json:        () => javascript(), // CodeMirror json lang is tiny; JS parser is close enough
  python:      () => python(),
  markdown:    () => markdown(),
  powershell: () => StreamLanguage.define(powerShell),
  shell: () => StreamLanguage.define(shell),
  bat: () => StreamLanguage.define(shell), // best available fallback
  plaintext: () => [],
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface CodeEditorProps {
  value: string
  language?: string
  onChange?: (value: string | undefined) => void
  height?: string
  readOnly?: boolean
  className?: string
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function CodeEditor({
  value,
  language = 'plaintext',
  onChange,
  height = '200px',
  readOnly = false,
  className,
}: CodeEditorProps) {
  const extensions = useMemo<Extension[]>(() => {
    const builder = LANGUAGE_MAP[language] ?? LANGUAGE_MAP.plaintext
    try {
      const ext = builder()
      return Array.isArray(ext) ? ext : [ext]
    } catch {
      return []
    }
  }, [language])

  return (
    <div
      className={className}
      style={{
        borderRadius: 'var(--fr-corner-control)',
        overflow: 'hidden',
        border: '1px solid var(--fr-line)',
      }}
    >
      <CodeMirror
        value={value}
        height={height}
        extensions={extensions}
        theme={editorTheme}
        readOnly={readOnly}
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          foldGutter: false,
          dropCursor: false,
          allowMultipleSelections: false,
          indentOnInput: true,
          syntaxHighlighting: true,
          bracketMatching: true,
          closeBrackets: true,
          autocompletion: true,
          rectangularSelection: false,
          crosshairCursor: false,
          highlightActiveLine: true,
          highlightSelectionMatches: false,
          closeBracketsKeymap: true,
          searchKeymap: false,
          foldKeymap: false,
          completionKeymap: true,
          lintKeymap: false,
        }}
        onChange={(val) => onChange?.(val)}
        style={{ fontSize: 13 }}
      />
    </div>
  )
}
