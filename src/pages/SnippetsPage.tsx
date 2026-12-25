// ---------------------------------------------------------------------------
// FrostDeck  -  Snippets Page (Enhanced)
// ---------------------------------------------------------------------------

import { useState, useMemo, useEffect, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus,
  FileCode,
  Pencil,
  Trash2,
  Search,
  Copy,
  Check,
  List,
  LayoutGrid,
  Filter,
  FolderOpen,
  Download,
  Upload,
  FileJson,
  ArrowUpDown,
  ChevronDown,
  Clipboard,
  Hash,
  AlertTriangle,
} from 'lucide-react'
import {
  pageTransition,
  listItemVariants,
} from '@/design-system/animations'
import {
  GlassPanel,
  Button,
  Input,
  Badge,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogClose,
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Textarea,
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  Checkbox,
} from '@/components/ui'
import {
  useSnippetStore,
  type Snippet,
  type SnippetLanguage,
} from '@/stores/snippetStore'
import { CodeEditor } from '@/components/common/CodeEditor'

// ---------------------------------------------------------------------------
// Language helpers
// ---------------------------------------------------------------------------

const LANGUAGE_OPTIONS: { value: SnippetLanguage; label: string; ext: string }[] = [
  { value: 'plaintext', label: 'Plain text', ext: '.txt' },
  { value: 'javascript', label: 'JavaScript', ext: '.js' },
  { value: 'typescript', label: 'TypeScript', ext: '.ts' },
  { value: 'python', label: 'Python', ext: '.py' },
  { value: 'bash', label: 'Bash', ext: '.sh' },
  { value: 'powershell', label: 'PowerShell', ext: '.ps1' },
  { value: 'go', label: 'Go', ext: '.go' },
  { value: 'rust', label: 'Rust', ext: '.rs' },
  { value: 'java', label: 'Java', ext: '.java' },
  { value: 'csharp', label: 'C#', ext: '.cs' },
  { value: 'json', label: 'JSON', ext: '.json' },
  { value: 'yaml', label: 'YAML', ext: '.yml' },
  { value: 'html', label: 'HTML', ext: '.html' },
  { value: 'css', label: 'CSS', ext: '.css' },
  { value: 'sql', label: 'SQL', ext: '.sql' },
  { value: 'markdown', label: 'Markdown', ext: '.md' },
]


const LANGUAGE_COLORS: Record<string, string> = {
  javascript: 'var(--fr-text-2)',
  typescript: 'var(--fr-text-2)',
  python: 'var(--fr-text-2)',
  bash: 'var(--fr-text-2)',
  powershell: 'var(--fr-text-2)',
  go: 'var(--fr-text-2)',
  rust: 'var(--fr-text-2)',
  java: 'var(--fr-text-2)',
  csharp: 'var(--fr-text-2)',
  json: 'var(--fr-text-2)',
  yaml: 'var(--fr-text-2)',
  html: 'var(--fr-text-2)',
  css: 'var(--fr-text-2)',
  sql: 'var(--fr-text-2)',
  markdown: 'var(--fr-text-2)',
  plaintext: 'var(--fr-text-3)',
  text: 'var(--fr-text-3)',
}

const languageVariant: Record<string, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  text: 'default',
  plaintext: 'default',
  javascript: 'default',
  typescript: 'default',
  python: 'default',
  bash: 'default',
  powershell: 'default',
  go: 'default',
  rust: 'default',
  java: 'default',
  csharp: 'default',
  json: 'default',
  yaml: 'default',
  html: 'default',
  css: 'default',
  sql: 'default',
  markdown: 'default',
}

type ViewMode = 'grid' | 'list'
type SortField = 'name' | 'language' | 'updatedAt' | 'createdAt'
type SortDir = 'asc' | 'desc'

// ---------------------------------------------------------------------------
// Copy-to-clipboard hook
// ---------------------------------------------------------------------------

function useCopyFeedback(timeout = 2000) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const copy = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        setCopied(true)
        if (timerRef.current) clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setCopied(false), timeout)
      })
      .catch(() => {})
  }

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    },
    []
  )

  return { copied, copy }
}

// ---------------------------------------------------------------------------
// Snippet Dialog (Add / Edit)
// ---------------------------------------------------------------------------

interface SnippetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  snippet?: Snippet | null
}

function SnippetDialog({ open, onOpenChange, snippet }: SnippetDialogProps) {
  const addSnippet = useSnippetStore((s) => s.addSnippet)
  const updateSnippet = useSnippetStore((s) => s.updateSnippet)

  const [name, setName] = useState(snippet?.name ?? '')
  const [language, setLanguage] = useState<SnippetLanguage>(
    snippet?.language ?? 'plaintext'
  )
  const [category, setCategory] = useState(snippet?.category ?? '')
  const [content, setContent] = useState(snippet?.content ?? '')
  const [tags, setTags] = useState(snippet?.tags.join(', ') ?? '')

  const { copied, copy } = useCopyFeedback()
  const isEdit = !!snippet

  // Snippet stats
  const stats = useMemo(() => {
    const lines = content.split('\n').length
    const chars = content.length
    const words = content.split(/\s+/).filter(Boolean).length
    return { lines, chars, words }
  }, [content])

  const handleSave = () => {
    if (!name.trim() || !content.trim()) return

    const data = {
      name: name.trim(),
      language,
      category: category.trim(),
      content,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    }

    if (isEdit) {
      updateSnippet(snippet.id, data)
    } else {
      addSnippet(data)
    }
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? 'Edit snippet' : 'Add snippet'}
          </DialogTitle>
        </DialogHeader>

        <div className="flex flex-col gap-4 py-4 max-h-[70vh] overflow-y-auto">
          <Input
            label="Name"
            placeholder="My snippet"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-note font-medium text-text-2">
                Language
              </label>
              <Select
                value={language}
                onValueChange={(v) => setLanguage(v as SnippetLanguage)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <Input
              label="Category"
              placeholder="e.g. Utilities"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            />
          </div>

          {/* Monaco editor with copy button */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label className="text-note font-medium text-text-2">
                Content
              </label>
              <div className="flex items-center gap-2">
                <span className="text-small text-text-3">
                  {stats.lines} lines | {stats.words} words | {stats.chars}{' '}
                  chars
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-small gap-1"
                  onClick={() => copy(content)}
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-ok" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" /> Copy
                    </>
                  )}
                </Button>
              </div>
            </div>

              <CodeEditor
                value={content}
                language={language === 'text' ? 'plaintext' : language}
                onChange={(v) => setContent(v ?? '')}
                height="240px"
              />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Input
              label="Tags"
              placeholder="tag1, tag2, ..."
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button
            size="sm"
            onClick={handleSave}
            disabled={!name.trim() || !content.trim()}
          >
            {isEdit ? 'Save changes' : 'Add snippet'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Import/Export Dialog
// ---------------------------------------------------------------------------

function ImportExportDialog({
  open,
  onOpenChange,
  snippets,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  snippets: Snippet[]
}) {
  const addSnippet = useSnippetStore((s) => s.addSnippet)
  const [mode, setMode] = useState<'export' | 'import'>('export')
  const [importText, setImportText] = useState('')
  const [importError, setImportError] = useState('')
  const [importCount, setImportCount] = useState(0)
  const { copied, copy } = useCopyFeedback()

  const exportJson = useMemo(
    () =>
      JSON.stringify(
        snippets.map((s) => ({
          name: s.name,
          language: s.language,
          category: s.category,
          content: s.content,
          tags: s.tags,
        })),
        null,
        2
      ),
    [snippets]
  )

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText)
      if (!Array.isArray(parsed)) {
        setImportError('JSON must be an array of snippets')
        return
      }
      let count = 0
      for (const item of parsed) {
        if (
          typeof item === 'object' &&
          item !== null &&
          typeof item.name === 'string' &&
          typeof item.content === 'string'
        ) {
          addSnippet({
            name: item.name,
            language: item.language ?? 'plaintext',
            category: item.category ?? '',
            content: item.content,
            tags: Array.isArray(item.tags) ? item.tags : [],
          })
          count++
        }
      }
      setImportCount(count)
      setImportError('')
      if (count > 0) setTimeout(() => onOpenChange(false), 1000)
    } catch {
      setImportError('Invalid JSON format')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Import / export snippets</DialogTitle>
        </DialogHeader>
        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as 'export' | 'import')}
        >
          <TabsList className="w-full">
            <TabsTrigger value="export" className="flex-1">
              <Download className="w-3.5 h-3.5 mr-1.5" />
              Export
            </TabsTrigger>
            <TabsTrigger value="import" className="flex-1">
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Import
            </TabsTrigger>
          </TabsList>

          <TabsContent value="export" className="mt-4">
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-note text-text-3">
                  {snippets.length} snippet
                  {snippets.length !== 1 ? 's' : ''}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => copy(exportJson)}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copied!' : 'Copy JSON'}
                </Button>
              </div>
              <pre className="text-small font-mono bg-press border border-edge rounded-small px-3 py-2 max-h-[300px] overflow-auto text-text-2">
                {exportJson}
              </pre>
            </div>
          </TabsContent>

          <TabsContent value="import" className="mt-4">
            <div className="flex flex-col gap-3">
              <p className="text-note text-text-3">
                Paste a JSON array of snippets to import.
              </p>
              <Textarea
                placeholder='[{ "name": "...", "content": "...", "language": "javascript" }]'
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value)
                  setImportError('')
                  setImportCount(0)
                }}
                className="min-h-[150px] font-mono text-small"
              />
              {importError && (
                <p className="text-small text-danger flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  {importError}
                </p>
              )}
              {importCount > 0 && (
                <p className="text-small text-ok flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  Imported {importCount} snippet
                  {importCount !== 1 ? 's' : ''}!
                </p>
              )}
              <Button
                size="sm"
                onClick={handleImport}
                disabled={!importText.trim()}
              >
                <Upload className="w-3.5 h-3.5" />
                Import snippets
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Delete Dialog
// ---------------------------------------------------------------------------

function DeleteDialog({
  open,
  onOpenChange,
  onConfirm,
  name,
  count,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
  name: string
  count?: number
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            Delete snippet{count && count > 1 ? 's' : ''}
          </DialogTitle>
        </DialogHeader>
        <p className="text-note text-text-2 py-2">
          {count && count > 1 ? (
            <>
              Are you sure you want to delete{' '}
              <strong className="text-text">
                {count} snippets
              </strong>
              ?
            </>
          ) : (
            <>
              Are you sure you want to delete{' '}
              <strong className="text-text">
                {name}
              </strong>
              ?
            </>
          )}{' '}
          This action cannot be undone.
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost" size="sm">
              Cancel
            </Button>
          </DialogClose>
          <Button variant="danger-final" size="sm" onClick={onConfirm}>
            Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

// ---------------------------------------------------------------------------
// Stats Bar
// ---------------------------------------------------------------------------

function StatsBar({ snippets }: { snippets: Snippet[] }) {
  const stats = useMemo(() => {
    const langCounts: Record<string, number> = {}
    const catCounts: Record<string, number> = {}
    let totalLines = 0

    snippets.forEach((s) => {
      langCounts[s.language] = (langCounts[s.language] || 0) + 1
      if (s.category)
        catCounts[s.category] = (catCounts[s.category] || 0) + 1
      totalLines += s.content.split('\n').length
    })

    const topLangs = Object.entries(langCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 3)

    return {
      total: snippets.length,
      totalLines,
      categories: Object.keys(catCounts).length,
      topLangs,
    }
  }, [snippets])

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 rounded-small bg-frost border border-edge mb-4">
      <div className="flex items-center gap-1.5">
        <FileCode className="w-3.5 h-3.5 text-text-3" />
        <span className="text-small text-text-2">
          <strong>{stats.total}</strong> snippets
        </span>
      </div>
      <div className="hidden sm:block h-3 w-px bg-line" />
      <div className="flex items-center gap-1.5">
        <Hash className="w-3 h-3 text-text-3" />
        <span className="text-small text-text-3">
          {stats.totalLines.toLocaleString()} lines
        </span>
      </div>
      <div className="hidden sm:block h-3 w-px bg-line" />
      <div className="flex items-center gap-1.5">
        <FolderOpen className="w-3 h-3 text-text-3" />
        <span className="text-small text-text-3">
          {stats.categories} categories
        </span>
      </div>
      {stats.topLangs.length > 0 && (
        <>
          <div className="h-3 w-px bg-line" />
          <div className="flex items-center gap-2">
            {stats.topLangs.map(([lang, count]) => (
              <div key={lang} className="flex items-center gap-1">
                <div
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor:
                      LANGUAGE_COLORS[lang] ?? 'var(--fr-text-3)',
                  }}
                />
                <span className="text-small text-text-3">
                  {lang} ({count})
                </span>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Snippet Card (grid view)
// ---------------------------------------------------------------------------

function SnippetCard({
  snippet,
  selected,
  onEdit,
  onDelete,
  onSelect: _onSelect,
  onDuplicate,
}: {
  snippet: Snippet
  selected: boolean
  onSelect: (id: string) => void
  onEdit: () => void
  onDelete: () => void
  onDuplicate: () => void
}) {
  const preview = snippet.content.split('\n').slice(0, 4).join('\n')
  const { copied, copy } = useCopyFeedback()
  const lineCount = snippet.content.split('\n').length

  return (
    <GlassPanel
      variant="tile"
      className={`rounded-control p-4 flex flex-col gap-3 h-full transition-all ${
        selected
          ? 'ring-1 ring-control bg-clear'
          : 'hover:bg-hover'
      }`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-note font-semibold text-text truncate">
              {snippet.name}
            </span>
            <Badge
              variant={languageVariant[snippet.language] ?? 'default'}
            >
              {snippet.language}
            </Badge>
          </div>
          {snippet.category && (
            <span className="text-small text-text-3 flex items-center gap-1">
              <FolderOpen className="w-3 h-3" />
              {snippet.category}
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5 shrink-0">
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => copy(snippet.content)}
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-ok" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {copied ? 'Copied!' : 'Copy to clipboard'}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm">
                <ChevronDown className="h-3 w-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onEdit}>
                <Pencil className="size-[15px] shrink-0" />
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="size-[15px] shrink-0" />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={onDelete}
                className="text-danger"
              >
                <Trash2 className="size-[15px] shrink-0" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Code preview */}
      <pre className="text-small font-mono text-text-2 bg-clear rounded-small px-3 py-2 overflow-hidden whitespace-pre-wrap line-clamp-4 flex-1">
        {preview}
      </pre>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-line">
        <div className="flex items-center gap-2 min-w-0 overflow-hidden">
          {snippet.tags.slice(0, 2).map((tag) => (
            <Badge key={tag} variant="default" className="text-small">
              {tag}
            </Badge>
          ))}
          {snippet.tags.length > 2 && (
            <span className="text-small text-text-3">
              +{snippet.tags.length - 2}
            </span>
          )}
        </div>
        <span className="text-small text-text-3 shrink-0">
          {lineCount} line{lineCount !== 1 ? 's' : ''}
        </span>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Snippet Row (list view)
// ---------------------------------------------------------------------------

function SnippetRow({
  snippet,
  selected,
  onSelect,
  onEdit,
  onDelete,
  onDuplicate,
}: {
  snippet: Snippet
  selected: boolean
  onSelect: (id: string) => void
  onEdit: () => void
  onDelete: () => void
  onDuplicate: () => void
}) {
  const { copied, copy } = useCopyFeedback()
  const lineCount = snippet.content.split('\n').length
  const langColor = LANGUAGE_COLORS[snippet.language] ?? 'var(--fr-text-3)'

  return (
    <GlassPanel
      variant="tile"
      className={`rounded-control p-3 mb-2 transition-all ${
        selected
          ? 'ring-1 ring-control bg-clear'
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onSelect(snippet.id)}
          />
          <div
            className="w-1 h-8 rounded-full shrink-0"
            style={{ backgroundColor: langColor }}
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-note font-semibold text-text truncate">
                {snippet.name}
              </span>
              <Badge
                variant={languageVariant[snippet.language] ?? 'default'}
                className="text-small"
              >
                {snippet.language}
              </Badge>
              {snippet.category && (
                <span className="text-small text-text-3">
                  {snippet.category}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-small text-text-3">
                {lineCount} line{lineCount !== 1 ? 's' : ''}
              </span>
              {snippet.tags.slice(0, 3).map((tag) => (
                <Badge key={tag} variant="default" className="text-small">
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <TooltipProvider delayDuration={300}>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => copy(snippet.content)}
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-ok" />
                  ) : (
                    <Clipboard className="h-3 w-3" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {copied ? 'Copied!' : 'Copy'}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onEdit}
            aria-label="Edit"
            title="Edit"
          >
            <Pencil className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onDuplicate}
            aria-label="Duplicate"
            title="Duplicate"
          >
            <Copy className="h-3 w-3" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onDelete}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>
    </GlassPanel>
  )
}

// ---------------------------------------------------------------------------
// Category Sidebar
// ---------------------------------------------------------------------------

function CategorySidebar({
  snippets,
  selectedCategory,
  onSelect,
}: {
  snippets: Snippet[]
  selectedCategory: string
  onSelect: (cat: string) => void
}) {
  const categories = useMemo(() => {
    const counts: Record<string, number> = { All: snippets.length }
    snippets.forEach((s) => {
      const cat = s.category || 'Uncategorized'
      counts[cat] = (counts[cat] || 0) + 1
    })
    return Object.entries(counts).sort(([a], [b]) => {
      if (a === 'All') return -1
      if (b === 'All') return 1
      if (a === 'Uncategorized') return 1
      if (b === 'Uncategorized') return -1
      return a.localeCompare(b)
    })
  }, [snippets])

  return (
    <div className="flex w-full shrink-0 flex-col gap-0.5 xl:w-[140px]">
      <span className="text-small font-semibold text-text-3 mb-1.5 px-2">
        Categories
      </span>
      {categories.map(([cat, count]) => {
        const active =
          selectedCategory === cat ||
          (selectedCategory === '' && cat === 'All')
        return (
          <button
            key={cat}
            type="button"
            onClick={() => onSelect(cat === 'All' ? '' : cat)}
            className={`flex items-center justify-between px-2 py-1.5 rounded-small text-small transition-colors cursor-pointer ${
              active
                ? 'bg-clear text-accent'
                : 'text-text-3 hover:text-text-2 hover:bg-hover'
            }`}
          >
            <span className="flex items-center gap-1.5">
              <FolderOpen className="w-3 h-3" />
              {cat}
            </span>
            <span
              className={`text-small ${active ? 'text-accent' : 'text-text-3'}`}
            >
              {count}
            </span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Snippets Page (main)
// ---------------------------------------------------------------------------

export default function SnippetsPage() {
  const snippets = useSnippetStore((s) => s.snippets)
  const deleteSnippet = useSnippetStore((s) => s.deleteSnippet)
  const addSnippet = useSnippetStore((s) => s.addSnippet)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingSnippet, setEditingSnippet] = useState<Snippet | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Snippet | null>(null)
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [languageFilter, setLanguageFilter] = useState<string>('all')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortDir, setSortDir] = useState<SortDir>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [importExportOpen, setImportExportOpen] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  // Available languages for filter
  const availableLanguages = useMemo(() => {
    const langs = new Set(snippets.map((s) => s.language))
    return Array.from(langs).sort()
  }, [snippets])

  // Filter & sort
  const filtered = useMemo(() => {
    let result = [...snippets]

    if (search) {
      const q = search.toLowerCase()
      result = result.filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q) ||
          s.content.toLowerCase().includes(q) ||
          s.tags.some((t) => t.toLowerCase().includes(q))
      )
    }

    if (languageFilter !== 'all') {
      result = result.filter((s) => s.language === languageFilter)
    }

    if (categoryFilter) {
      if (categoryFilter === 'Uncategorized') {
        result = result.filter((s) => !s.category)
      } else {
        result = result.filter((s) => s.category === categoryFilter)
      }
    }

    result.sort((a, b) => {
      let cmp = 0
      if (sortField === 'name') cmp = a.name.localeCompare(b.name)
      else if (sortField === 'language')
        cmp = a.language.localeCompare(b.language)
      else if (sortField === 'updatedAt')
        cmp =
          new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()
      else if (sortField === 'createdAt')
        cmp =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      return sortDir === 'asc' ? cmp : -cmp
    })

    return result
  }, [snippets, search, languageFilter, categoryFilter, sortField, sortDir])

  const handleEdit = (snippet: Snippet) => {
    setEditingSnippet(snippet)
    setDialogOpen(true)
  }

  const handleAdd = () => {
    setEditingSnippet(null)
    setDialogOpen(true)
  }

  const handleDelete = () => {
    if (deleteTarget) {
      deleteSnippet(deleteTarget.id)
      setDeleteTarget(null)
      selectedIds.delete(deleteTarget.id)
      setSelectedIds(new Set(selectedIds))
    }
  }

  const handleDuplicate = (snippet: Snippet) => {
    addSnippet({
      name: `${snippet.name} (copy)`,
      language: snippet.language,
      category: snippet.category,
      content: snippet.content,
      tags: [...snippet.tags],
    })
  }

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  const handleBulkDelete = () => {
    selectedIds.forEach((id) => deleteSnippet(id))
    setSelectedIds(new Set())
    setBulkDeleteOpen(false)
  }

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    else {
      setSortField(field)
      setSortDir('asc')
    }
  }

  return (
    <motion.div
      variants={pageTransition}
      initial="initial"
      animate="animate"
      exit="exit"
      className="flex flex-col h-full"
    >
      {/* Header */}
      <div className="px-7 pb-4 pt-[22px] shrink-0 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-hero">
            Snippets
          </h1>
          <p className="text-note text-text-3 mt-0.5">
            Manage your code and text snippet library
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setImportExportOpen(true)}
          >
            <FileJson className="h-4 w-4" />
            Import/Export
          </Button>
          <Button size="sm" onClick={handleAdd}>
            <Plus className="h-4 w-4" />
            Add snippet
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 pb-6">
        {snippets.length > 0 ? (
          <div className="flex flex-col gap-6 xl:flex-row">
            {/* Category sidebar */}
            <CategorySidebar
              snippets={snippets}
              selectedCategory={categoryFilter}
              onSelect={setCategoryFilter}
            />

            {/* Main content */}
            <div className="flex-1 min-w-0">
              {/* Stats */}
              <StatsBar snippets={snippets} />

              {/* Toolbar */}
              <div className="flex flex-col gap-3 mb-4 md:flex-row md:items-center">
                <div className="w-full md:flex-1 md:max-w-xs">
                  <Input
                    placeholder="Search snippets..."
                    prefix={<Search className="h-4 w-4" />}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                {/* Language filter */}
                <Select
                  value={languageFilter}
                  onValueChange={setLanguageFilter}
                >
                  <SelectTrigger className="w-full md:w-[165px] h-9">
                    <Filter className="w-3.5 h-3.5 mr-1.5 text-text-3" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All languages</SelectItem>
                    {availableLanguages.map((lang) => (
                      <SelectItem key={lang} value={lang}>
                        {lang}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Sort */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="secondary" size="sm">
                      <ArrowUpDown className="w-3.5 h-3.5" />
                      Sort
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => toggleSort('name')}>
                      Name{' '}
                      {sortField === 'name'
                        ? sortDir === 'asc'
                          ? '\u2191'
                          : '\u2193'
                        : ''}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => toggleSort('language')}
                    >
                      Language{' '}
                      {sortField === 'language'
                        ? sortDir === 'asc'
                          ? '\u2191'
                          : '\u2193'
                        : ''}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => toggleSort('updatedAt')}
                    >
                      Updated{' '}
                      {sortField === 'updatedAt'
                        ? sortDir === 'asc'
                          ? '\u2191'
                          : '\u2193'
                        : ''}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => toggleSort('createdAt')}
                    >
                      Created{' '}
                      {sortField === 'createdAt'
                        ? sortDir === 'asc'
                          ? '\u2191'
                          : '\u2193'
                        : ''}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* View mode */}
                <div className="flex items-center border border-edge rounded-small overflow-hidden">
                  {(
                    [
                      { mode: 'grid' as const, icon: LayoutGrid },
                      { mode: 'list' as const, icon: List },
                    ] as const
                  ).map(({ mode, icon: ModeIcon }) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setViewMode(mode)}
                      className={`p-1.5 transition-colors ${
                        viewMode === mode
                          ? 'bg-clear text-accent'
                          : 'text-text-3 hover:text-text-2'
                      }`}
                    >
                      <ModeIcon className="w-4 h-4" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Bulk actions */}
              <AnimatePresence>
                {selectedIds.size > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="mb-3"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center px-4 py-2 rounded-small bg-clear border border-control">
                      <span className="text-small text-accent">
                        {selectedIds.size} selected
                      </span>
                      <div className="flex-1" />
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => setBulkDeleteOpen(true)}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Grid view */}
              {viewMode === 'grid' && filtered.length > 0 && (
                <motion.div
                  initial="initial"
                  animate="animate"
                  className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3"
                >
                  {filtered.map((snippet) => (
                    <motion.div
                      key={snippet.id}
                      variants={listItemVariants}
                    >
                      <SnippetCard
                        snippet={snippet}
                        selected={selectedIds.has(snippet.id)}
                        onSelect={toggleSelect}
                        onEdit={() => handleEdit(snippet)}
                        onDelete={() => setDeleteTarget(snippet)}
                        onDuplicate={() => handleDuplicate(snippet)}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {/* List view */}
              {viewMode === 'list' && filtered.length > 0 && (
                <motion.div
                  initial="initial"
                  animate="animate"
                >
                  {filtered.map((snippet) => (
                    <motion.div
                      key={snippet.id}
                      variants={listItemVariants}
                    >
                      <SnippetRow
                        snippet={snippet}
                        selected={selectedIds.has(snippet.id)}
                        onSelect={toggleSelect}
                        onEdit={() => handleEdit(snippet)}
                        onDelete={() => setDeleteTarget(snippet)}
                        onDuplicate={() => handleDuplicate(snippet)}
                      />
                    </motion.div>
                  ))}
                </motion.div>
              )}

              {/* No results */}
              {filtered.length === 0 && (
                <div className="py-10 text-center">
                  <p className="text-note text-text-3">
                    No snippets match your filters.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Empty state */
          <GlassPanel
            variant="tile"
            className="rounded-panel p-10 flex flex-col items-center justify-center text-center"
          >
            <FileCode className="fr-icon mb-3 text-text-2" />
            <h3 className="text-body font-semibold text-text mb-1">
              No snippets yet
            </h3>
            <p className="text-note text-text-3 mb-4 max-w-sm">
              Keep code and text you use often. Copy a snippet with one click, or
              put it on the dashboard as a tile.
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={handleAdd}>
                <Plus className="h-4 w-4" />
                Add snippet
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setImportExportOpen(true)}
              >
                <Upload className="h-4 w-4" />
                Import
              </Button>
            </div>
          </GlassPanel>
        )}
      </div>

      {/* Dialogs */}
      <SnippetDialog
        // A new form each time, filled with what is being edited
        key={`${dialogOpen}-${editingSnippet?.id ?? 'new'}`}
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) setEditingSnippet(null)
        }}
        snippet={editingSnippet}
      />
      <DeleteDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        onConfirm={handleDelete}
        name={deleteTarget?.name ?? ''}
      />
      <DeleteDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        onConfirm={handleBulkDelete}
        name=""
        count={selectedIds.size}
      />
      <ImportExportDialog
        open={importExportOpen}
        onOpenChange={setImportExportOpen}
        snippets={snippets}
      />
    </motion.div>
  )
}
