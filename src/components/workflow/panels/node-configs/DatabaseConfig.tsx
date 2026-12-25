// ---------------------------------------------------------------------------
// FrostDeck  -  Database / data-source node config forms (Enhanced)
// (sql-query, csv-read)
// ---------------------------------------------------------------------------

import { useState, useMemo } from 'react'
import {
  Database,
  FileSpreadsheet,
  AlertTriangle,
} from 'lucide-react'
import {
  Input,
  Button,
  Switch,
  Badge,
} from '@/components/ui'
import { ExpressionInput } from '@/components/workflow/ExpressionInput'
import { ExpressionTextarea } from '@/components/workflow/ExpressionTextarea'

interface ConfigProps {
  config: Record<string, unknown>
  onChange: (key: string, value: unknown) => void
}

// ---------------------------------------------------------------------------
// SQL Query Templates
// ---------------------------------------------------------------------------

const SQL_TEMPLATES = [
  { label: 'SELECT all', sql: 'SELECT * FROM table_name' },
  { label: 'SELECT with WHERE', sql: "SELECT * FROM table_name\nWHERE column = 'value'" },
  { label: 'INSERT', sql: "INSERT INTO table_name (col1, col2)\nVALUES ('val1', 'val2')" },
  { label: 'UPDATE', sql: "UPDATE table_name\nSET column = 'value'\nWHERE id = 1" },
  { label: 'DELETE', sql: 'DELETE FROM table_name\nWHERE id = 1' },
  { label: 'COUNT', sql: 'SELECT COUNT(*) as total FROM table_name' },
  { label: 'JOIN', sql: 'SELECT a.*, b.name\nFROM table_a a\nJOIN table_b b ON a.id = b.a_id' },
  { label: 'GROUP BY', sql: 'SELECT category, COUNT(*) as count\nFROM table_name\nGROUP BY category\nORDER BY count DESC' },
]

// ---------------------------------------------------------------------------
// SQL syntax highlighting (simplified)
// ---------------------------------------------------------------------------

function detectSqlType(query: string): { type: string; color: string } {
  const q = query.trim().toUpperCase()
  if (q.startsWith('SELECT')) return { type: 'SELECT', color: 'var(--fr-text-2)' }
  if (q.startsWith('INSERT')) return { type: 'INSERT', color: 'var(--fr-text-2)' }
  if (q.startsWith('UPDATE')) return { type: 'UPDATE', color: 'var(--fr-text-2)' }
  if (q.startsWith('DELETE')) return { type: 'DELETE', color: 'var(--fr-danger)' }
  if (q.startsWith('CREATE')) return { type: 'CREATE', color: 'var(--fr-text-2)' }
  if (q.startsWith('DROP')) return { type: 'DROP', color: 'var(--fr-danger)' }
  if (q.startsWith('ALTER')) return { type: 'ALTER', color: 'var(--fr-text-2)' }
  return { type: 'QUERY', color: 'var(--fr-text-2)' }
}

// ---------------------------------------------------------------------------
// SQLQueryConfig — Enhanced
// ---------------------------------------------------------------------------

export function SQLQueryConfig({ config, onChange }: ConfigProps) {
  const filePath = (config.filePath as string) ?? ''
  const query = (config.query as string) ?? ''
  const outputVariable = (config.outputVariable as string) ?? ''
  const readOnly = (config.readOnly as boolean) ?? false
  const [showTemplates, setShowTemplates] = useState(false)

  const sqlInfo = useMemo(() => detectSqlType(query), [query])
  const lineCount = query.split('\n').length

  // Detect potential issues
  const warnings = useMemo(() => {
    const warns: string[] = []
    const q = query.trim().toUpperCase()
    if (q.includes('DROP TABLE') || q.includes('DROP DATABASE'))
      warns.push('Destructive DROP statement detected')
    if (q.includes('DELETE') && !q.includes('WHERE'))
      warns.push('DELETE without WHERE clause - will delete all rows')
    if (q.includes('UPDATE') && !q.includes('WHERE'))
      warns.push('UPDATE without WHERE clause - will update all rows')
    if (q.includes('SELECT *') && !q.includes('LIMIT'))
      warns.push('SELECT * without LIMIT may return many rows')
    return warns
  }, [query])

  return (
    <div className="flex flex-col gap-4">
      {/* Database file */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="Database file"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\database.sqlite"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select SQLite database',
              filters: [
                { name: 'SQLite Databases', extensions: ['sqlite', 'db', 'sqlite3'] },
                { name: 'All Files', extensions: ['*'] },
              ],
            })
            if (result) onChange('filePath', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* SQL Query with header */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between">
          <label className="text-note font-medium text-text-2">
            SQL query
          </label>
          <div className="flex items-center gap-2">
            <Badge
              className="text-small"
              style={{
                color: sqlInfo.color,
                borderColor: 'var(--fr-edge)',
              }}
            >
              {sqlInfo.type}
            </Badge>
            <span className="text-small text-text-3">
              {lineCount} line{lineCount !== 1 ? 's' : ''}
            </span>
            <button
              type="button"
              onClick={() => setShowTemplates(!showTemplates)}
              className="text-small text-text-2 hover:text-text-2 transition-colors cursor-pointer"
            >
              {showTemplates ? 'Hide' : 'Templates'}
            </button>
          </div>
        </div>

        {/* Query templates */}
        {showTemplates && (
          <div className="flex flex-wrap gap-1.5 py-1.5">
            {SQL_TEMPLATES.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => {
                  onChange('query', t.sql)
                  setShowTemplates(false)
                }}
                className="px-2 py-1 rounded-check text-small font-medium border border-edge text-text-3 hover:text-text-2 hover:border-control transition-colors cursor-pointer bg-frost"
              >
                {t.label}
              </button>
            ))}
          </div>
        )}

        <ExpressionTextarea
          value={query}
          onChange={(e) => onChange('query', e.target.value)}
          placeholder={'SELECT * FROM users\nWHERE active = 1\nLIMIT 100'}
          className="min-h-[120px] font-mono text-note"
          autoResize
        />
      </div>

      {/* Warnings */}
      {warnings.map((w, i) => (
        <div
          key={i}
          className="flex items-center gap-2 px-3 py-1.5 rounded-small border border-edge"
        >
          <AlertTriangle className="w-3 h-3 text-warn shrink-0" />
          <span className="text-small text-warn">{w}</span>
        </div>
      ))}

      {/* Read-only mode */}
      <div className="flex items-center justify-between px-3 py-2 rounded-small bg-frost border border-edge">
        <div className="flex flex-col">
          <span className="text-note text-text-2">
            Read-only mode
          </span>
          <span className="text-small text-text-3">
            Block INSERT, UPDATE, DELETE queries
          </span>
        </div>
        <Switch
          checked={readOnly}
          onCheckedChange={(v) => onChange('readOnly', v)}
        />
      </div>

      {/* Output variable */}
      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="queryResult"
      />
      {outputVariable && (
        <p className="text-small text-text-3 -mt-2 font-mono">
          Access as: {'{{'}
          {outputVariable}
          {'}}'}
          .rows, .rowCount, .columns
        </p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <Database className="w-3.5 h-3.5 shrink-0" style={{ color: sqlInfo.color }} />
        <span>
          {sqlInfo.type}: {query.trim() ? (query.trim().length > 40 ? query.trim().slice(0, 40) + '...' : query.trim()) : '(no query configured)'}
          {readOnly ? ' [read-only]' : ''}
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// CSVReadConfig — Enhanced
// ---------------------------------------------------------------------------

const DELIMITER_PRESETS = [
  { label: 'Comma (,)', value: ',' },
  { label: 'Tab', value: '\t' },
  { label: 'Semicolon (;)', value: ';' },
  { label: 'Pipe (|)', value: '|' },
  { label: 'Space', value: ' ' },
]

// Inspect a CSV snippet and guess the delimiter by counting occurrences of
// the four common candidates across lines. Returns the single char with the
// highest total count; ties fall back to comma.
export function detectCsvDelimiter(sample: string): string {
  const candidates = [',', ';', '\t', '|']
  const lines = sample.split(/\r?\n/).slice(0, 20).filter(Boolean)
  if (lines.length === 0) return ','
  const counts = candidates.map((c) => ({
    char: c,
    count: lines.reduce((acc, line) => acc + (line.split(c).length - 1), 0),
  }))
  const best = counts.reduce((a, b) => (b.count > a.count ? b : a), counts[0])
  return best.count > 0 ? best.char : ','
}

export function CSVReadConfig({ config, onChange }: ConfigProps) {
  const filePath = (config.filePath as string) ?? ''
  const delimiter = (config.delimiter as string) ?? ','
  const hasHeaders = (config.hasHeaders as boolean) ?? true
  const outputVariable = (config.outputVariable as string) ?? ''
  const skipEmptyRows = (config.skipEmptyRows as boolean) ?? true
  const maxRows = (config.maxRows as number) ?? 0
  const trimValues = (config.trimValues as boolean) ?? true
  const sampleText = (config.sampleText as string) ?? ''

  const delimiterLabel = DELIMITER_PRESETS.find((d) => d.value === delimiter)?.label ?? `"${delimiter}"`

  // Parse up to 5 sample rows so the panel can render a mini-table preview
  // + "N rows x M columns" chip without an IPC round-trip.
  const sampleRows = useMemo(() => {
    if (!sampleText) return null
    const effectiveDelim = delimiter
    const lines = sampleText.split(/\r?\n/).filter((l) => !skipEmptyRows || l.trim().length > 0)
    if (lines.length === 0) return null
    const rows = lines.slice(0, 5).map((line) => {
      const cells = line.split(effectiveDelim)
      return trimValues ? cells.map((c) => c.trim()) : cells
    })
    const columnCount = rows.reduce((max, r) => Math.max(max, r.length), 0)
    return { rows, rowCount: lines.length, columnCount }
  }, [sampleText, delimiter, skipEmptyRows, trimValues])

  return (
    <div className="flex flex-col gap-4">
      {/* CSV file */}
      <div className="flex items-end gap-2">
        <ExpressionInput
          label="CSV file"
          value={filePath}
          onChange={(e) => onChange('filePath', e.target.value)}
          placeholder="C:\\path\\to\\data.csv or {{variable}}"
          wrapperClassName="flex-1"
        />
        <Button
          variant="secondary"
          size="sm"
          type="button"
          className="shrink-0 h-9"
          onClick={async () => {
            const result = await window.api.dialog.openFile({
              title: 'Select CSV file',
              filters: [
                { name: 'CSV Files', extensions: ['csv', 'tsv', 'txt'] },
                { name: 'All Files', extensions: ['*'] },
              ],
            })
            if (result) onChange('filePath', result)
          }}
        >
          Browse
        </Button>
      </div>

      {/* Delimiter preset buttons */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Delimiter
        </label>
        <div className="flex flex-wrap gap-1.5">
          {DELIMITER_PRESETS.map((d) => {
            const active = delimiter === d.value
            return (
              <button
                key={d.value}
                type="button"
                onClick={() => onChange('delimiter', d.value)}
                className={`
                  px-2.5 py-1 rounded-check text-small font-medium border transition-all cursor-pointer
 ${
                    active
                      ? 'text-text-2 border-edge'
                      : 'bg-transparent text-text-3 border-edge hover:border-control'
                  }
                `}
              >
                {d.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={async () => {
              // Try reading the head of the file via the preload bridge; fall
              // back to the inline `sampleText` field when no file is
              // selected or the IPC isn't available.
              let snippet = sampleText
              try {
                const api = window.api as unknown as {
                  dialog?: { readFile?: (p: string) => Promise<string> }
                }
                if (filePath && api?.dialog?.readFile) {
                  const contents = await api.dialog.readFile(filePath)
                  snippet = contents.slice(0, 2048)
                }
              } catch {
                /* swallow — preview-only best-effort */
              }
              if (snippet) {
                const detected = detectCsvDelimiter(snippet)
                onChange('delimiter', detected)
              }
            }}
            className="px-2.5 py-1 rounded-check text-small font-medium border transition-all cursor-pointer text-ok border-edge hover:bg-hover"
            title="Auto-detect from sample (2 KB head) or pasted snippet below"
          >
            Auto-detect
          </button>
        </div>
      </div>

      {/* Sample for delimiter auto-detect + preview table */}
      <div className="flex flex-col gap-1.5">
        <label className="text-note font-medium text-text-2">
          Sample (optional)
        </label>
        <ExpressionTextarea
          value={sampleText}
          onChange={(e) => onChange('sampleText', e.target.value)}
          placeholder={'id,name,email\n1,Alice,alice@example.com\n2,Bob,bob@example.com'}
          className="min-h-[80px] font-mono text-small"
          autoResize
        />
        <p className="text-small text-text-3">
          Paste the first few CSV lines to preview parsing + auto-detect the delimiter.
        </p>
      </div>

      {sampleRows && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Badge className="text-small text-ok border border-edge">
              {sampleRows.rowCount} row{sampleRows.rowCount === 1 ? '' : 's'} &times; {sampleRows.columnCount} column{sampleRows.columnCount === 1 ? '' : 's'}
            </Badge>
          </div>
          <div className="rounded-control bg-frost border border-edge overflow-auto" style={{ maxHeight: 200 }}>
            <table className="w-full text-small font-mono">
              <tbody>
                {sampleRows.rows.map((row, i) => (
                  <tr
                    key={i}
                    className={
                      i === 0 && hasHeaders
                        ? 'bg-hover font-semibold'
                        : ''
                    }
                  >
                    {row.map((cell, j) => (
                      <td key={j} className="px-2 py-1 border-b border-line">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Max rows */}
      <Input
        label="Max rows (0 = unlimited)"
        type="number"
        min={0}
        value={String(maxRows)}
        onChange={(e) => onChange('maxRows', e.target.value === '' ? 0 : Number(e.target.value))}
      />

      {/* Options */}
      <div className="flex flex-col gap-2 rounded-small bg-frost border border-edge p-3">
        <div className="flex items-center justify-between">
          <span className="text-note text-text-2">
            First row as headers
          </span>
          <Switch
            checked={hasHeaders}
            onCheckedChange={(v) => onChange('hasHeaders', v)}
          />
        </div>
      </div>

      <p className="text-small text-text-3">
        {hasHeaders
          ? 'Rows returned as objects with header-derived keys'
          : 'Rows returned as arrays of values'}
      </p>

      {/* Output variable */}
      <Input
        label="Output variable"
        value={outputVariable}
        onChange={(e) => onChange('outputVariable', e.target.value)}
        placeholder="csvData"
      />
      {outputVariable && (
        <p className="text-small text-text-3 -mt-2 font-mono">
          Access as: {'{{'}
          {outputVariable}
          {'}}'}
          .rows, .rowCount{hasHeaders ? ', .headers' : ''}
        </p>
      )}

      {/* Preview */}
      <div className="mt-3 rounded-small bg-hover px-3 py-2 text-small text-text-3 flex items-center gap-2">
        <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-ok" />
        <span>
          Read CSV: {filePath ? (filePath.length > 30 ? '...' + filePath.slice(-27) : filePath) : '(no file)'} ({delimiterLabel})
          {maxRows > 0 ? ` | max ${maxRows} rows` : ''}
        </span>
      </div>
    </div>
  )
}
