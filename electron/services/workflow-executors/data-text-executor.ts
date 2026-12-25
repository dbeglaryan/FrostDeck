import { createHash } from 'crypto'
import { writeFile } from 'fs/promises'
import { assertSafeWorkflowPath } from '../workflow-execution-guards'
import type { WorkflowExecutorResult } from './types'

const UNSAFE_EXPRESSION_PATTERN =
  /(?:__proto__|prototype|constructor|globalThis|process|require|module|exports|Function|eval|import|new|class|while|for|return|this|=>|;|`)/i

type DataValidationRule = {
  type: string
  field: string
  value?: unknown
}

type ComparisonOperator = '===' | '!==' | '==' | '!=' | '>=' | '<=' | '>' | '<'

function createResult(output: unknown): WorkflowExecutorResult {
  return { output, activeHandle: undefined }
}

function splitWords(value: string): string[] {
  return value
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s\-_]+/)
    .filter(Boolean)
}

function getUnitMs(unit: string): number {
  switch (unit) {
    case 'milliseconds':
      return 1
    case 'seconds':
      return 1000
    case 'minutes':
      return 60 * 1000
    case 'hours':
      return 60 * 60 * 1000
    case 'days':
      return 24 * 60 * 60 * 1000
    case 'weeks':
      return 7 * 24 * 60 * 60 * 1000
    default:
      return 60 * 60 * 1000
  }
}

function formatDate(date: Date, format: string): string {
  const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

  return format
    .replace('YYYY', String(date.getFullYear()))
    .replace('MM', pad(date.getMonth() + 1))
    .replace('DD', pad(date.getDate()))
    .replace('HH', pad(date.getHours()))
    .replace('hh', pad(date.getHours() % 12 || 12))
    .replace('mm', pad(date.getMinutes()))
    .replace('ss', pad(date.getSeconds()))
    .replace('SSS', pad(date.getMilliseconds(), 3))
}

function assertSafeExpression(expression: string, label: string): void {
  if (UNSAFE_EXPRESSION_PATTERN.test(expression)) {
    throw new Error(`${label} failed: expression contains unsupported tokens`)
  }
}

function parseJsonArray(value: unknown, label: string): unknown[] {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (!Array.isArray(parsed)) throw new Error('Input is not an array')
      return parsed
    } catch (err) {
      throw new Error(
        `${label} failed: could not parse input as array: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  if (Array.isArray(value)) return value

  throw new Error(`${label} failed: input must be an array or JSON array string`)
}

function parseJsonObject(value: unknown, label: string): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('Input is not an object')
      }
      return parsed as Record<string, unknown>
    } catch (err) {
      throw new Error(
        `${label} failed: could not parse input as object: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>
  }

  throw new Error(`${label} failed: input must be an object or JSON object string`)
}

function getPathValue(value: unknown, path: string): unknown {
  if (!path) return value

  let current = value
  for (const segment of path.split('.')) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined
    }
    current = (current as Record<string, unknown>)[segment]
  }
  return current
}

function parseFilterLiteral(raw: string): unknown {
  const value = raw.trim()

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1)
  }

  if (value === 'true') return true
  if (value === 'false') return false
  if (value === 'null') return null
  if (value === 'undefined') return undefined

  const number = Number(value)
  if (!Number.isNaN(number)) return number

  throw new Error(`unsupported literal "${raw}"`)
}

function compareValues(left: unknown, operator: ComparisonOperator, right: unknown): boolean {
  switch (operator) {
    case '===':
      return Object.is(left, right)
    case '!==':
      return !Object.is(left, right)
    case '==':
      return String(left) === String(right)
    case '!=':
      return String(left) !== String(right)
    case '>':
      return Number(left) > Number(right)
    case '>=':
      return Number(left) >= Number(right)
    case '<':
      return Number(left) < Number(right)
    case '<=':
      return Number(left) <= Number(right)
  }
}

function createArrayFilter(expression: string): (item: unknown) => boolean {
  assertSafeExpression(expression, 'Array Operations')

  const match = expression.match(
    /^item(?:\.([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*))?\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+)$/,
  )

  if (!match) {
    throw new Error(
      'Array Operations failed: filter expression must look like item.field === "value" or item > 5',
    )
  }

  const [, propertyPath = '', operator, rawRight] = match
  const right = parseFilterLiteral(rawRight)

  return (item: unknown) => {
    const left = getPathValue(item, propertyPath)
    return compareValues(left, operator as ComparisonOperator, right)
  }
}

function parseRows(value: unknown): Record<string, unknown>[] {
  const parsed = parseJsonArray(value, 'CSV Write')

  if (
    !parsed.every((row) => typeof row === 'object' && row !== null && !Array.isArray(row))
  ) {
    throw new Error('CSV Write failed: input must be a JSON array of objects')
  }

  return parsed as Record<string, unknown>[]
}

export async function executeRegexExtract(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const pattern = String(config.pattern ?? '')
  const flags = String(config.flags ?? 'g')

  if (!pattern) throw new Error('Regex Extract failed: no pattern configured')

  try {
    const regex = new RegExp(pattern, flags)
    const matches: string[] = []
    const groups: Record<string, string>[] = []

    let match: RegExpExecArray | null
    if (flags.includes('g')) {
      while ((match = regex.exec(input)) !== null) {
        matches.push(match[0])
        if (match.groups) {
          groups.push({ ...match.groups })
        } else if (match.length > 1) {
          const groupObj: Record<string, string> = {}
          for (let i = 1; i < match.length; i++) {
            groupObj[`group${i}`] = match[i] ?? ''
          }
          groups.push(groupObj)
        }
      }
    } else {
      match = regex.exec(input)
      if (match) {
        matches.push(match[0])
        if (match.groups) {
          groups.push({ ...match.groups })
        } else if (match.length > 1) {
          const groupObj: Record<string, string> = {}
          for (let i = 1; i < match.length; i++) {
            groupObj[`group${i}`] = match[i] ?? ''
          }
          groups.push(groupObj)
        }
      }
    }

    const result = config.mode === 'replace' ? input.replace(regex, String(config.replacement ?? '')) : undefined
    const first = { match: matches[0] ?? '', ...groups[0] }
    return createResult({ ...first, matches, groups, count: matches.length, ...(result === undefined ? {} : { result }) })
  } catch (err) {
    throw new Error(
      `Regex Extract failed: ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

export async function executeDateTime(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const operation = String(config.operation ?? 'now')
  const format = String(config.format ?? 'YYYY-MM-DD HH:mm:ss')
  const input = config.input ? String(config.input) : ''
  const amount = Number(config.amount ?? 0)
  const unit = String(config.unit ?? 'hours')

  let result: unknown

  switch (operation) {
    case 'now': {
      const now = new Date()
      result = { formatted: formatDate(now, format), iso: now.toISOString(), timestamp: now.getTime() }
      break
    }
    case 'format': {
      const date = new Date(input)
      if (Number.isNaN(date.getTime())) throw new Error(`Date/Time format failed: invalid date "${input}"`)
      result = { formatted: formatDate(date, format), iso: date.toISOString(), timestamp: date.getTime() }
      break
    }
    case 'parse': {
      const date = new Date(input)
      if (Number.isNaN(date.getTime())) throw new Error(`Date/Time parse failed: invalid date "${input}"`)
      result = {
        iso: date.toISOString(),
        timestamp: date.getTime(),
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        day: date.getDate(),
        hours: date.getHours(),
        minutes: date.getMinutes(),
        seconds: date.getSeconds(),
      }
      break
    }
    case 'add':
    case 'subtract': {
      const baseDate = input ? new Date(input) : new Date()
      if (Number.isNaN(baseDate.getTime())) throw new Error(`Date/Time ${operation} failed: invalid date "${input}"`)
      const multiplier = operation === 'subtract' ? -1 : 1
      const ms = multiplier * amount * getUnitMs(unit)
      const newDate = new Date(baseDate.getTime() + ms)
      result = { formatted: formatDate(newDate, format), iso: newDate.toISOString(), timestamp: newDate.getTime() }
      break
    }
    default:
      throw new Error(`Date/Time failed: unknown operation "${operation}"`)
  }

  return createResult(result)
}

export async function executeMathExpression(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const expression = String(config.expression ?? '')

  if (!expression) throw new Error('Math Expression failed: no expression configured')
  assertSafeExpression(expression, 'Math Expression')

  try {
    const mathGlobals = {
      Math,
      abs: Math.abs,
      ceil: Math.ceil,
      floor: Math.floor,
      round: Math.round,
      max: Math.max,
      min: Math.min,
      pow: Math.pow,
      sqrt: Math.sqrt,
      log: Math.log,
      log2: Math.log2,
      log10: Math.log10,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      PI: Math.PI,
      E: Math.E,
      random: Math.random,
      parseInt,
      parseFloat,
      Number,
      Infinity,
      NaN,
    }

    const keys = Object.keys(mathGlobals)
    const values = Object.values(mathGlobals)
    const fn = new Function(...keys, `"use strict"; return (${expression})`)
    const result = fn(...values)

    if (typeof result !== 'number' && typeof result !== 'boolean') {
      throw new Error(`Expression did not return a number: got ${typeof result}`)
    }

    return createResult({ result, expression })
  } catch (err) {
    throw new Error(
      `Math Expression failed for "${expression}": ${err instanceof Error ? err.message : String(err)}`,
    )
  }
}

export async function executeTextCaseConvert(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const operation = String(config.operation ?? 'uppercase')

  let result: string

  switch (operation) {
    case 'uppercase':
      result = input.toUpperCase()
      break
    case 'lowercase':
      result = input.toLowerCase()
      break
    case 'camelCase': {
      const words = splitWords(input)
      result = words
        .map((word, index) =>
          index === 0
            ? word.toLowerCase()
            : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
        )
        .join('')
      break
    }
    case 'snake_case':
      result = splitWords(input).map((word) => word.toLowerCase()).join('_')
      break
    case 'kebab-case':
      result = splitWords(input).map((word) => word.toLowerCase()).join('-')
      break
    case 'PascalCase':
      result = splitWords(input)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join('')
      break
    case 'title':
    case 'title-case':
      result = splitWords(input)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ')
      break
    default:
      result = input
  }

  return createResult({ result, operation })
}

export async function executeTextSplit(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const mode = String(config.mode ?? 'delimiter')
  const limit = config.limit ? Number(config.limit) : undefined

  let parts: string[]

  switch (mode) {
    case 'delimiter': {
      const delimiter = String(config.delimiter ?? ',')
      parts = input.split(delimiter)
      break
    }
    case 'regex': {
      const regex = new RegExp(String(config.regex || (config.delimiter ?? ',')))
      parts = input.split(regex)
      break
    }
    case 'newline':
      parts = input.split(/\r?\n/)
      break
    case 'chars':
      parts = input.split('')
      break
    default:
      parts = [input]
  }

  if (limit !== undefined && limit > 0) {
    parts = parts.slice(0, limit)
  }

  return createResult({ parts, count: parts.length })
}

export async function executeTextReplace(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const find = String(config.find ?? '')
  const replaceWith = String(config.replace ?? '')
  const useRegex = Boolean(config.useRegex)
  const global = config.global !== false

  if (!find) throw new Error('Text Replace failed: no find pattern configured')

  let result: string
  let replacements = 0

  if (useRegex) {
    const regex = new RegExp(find, `${global ? 'g' : ''}${config.multiline ? 'm' : ''}`)
    const matches = input.match(regex)
    replacements = matches ? (global ? matches.length : 1) : 0
    result = input.replace(regex, replaceWith)
  } else {
    const parts = input.split(find)
    replacements = global ? parts.length - 1 : Math.min(1, parts.length - 1)
    result = global ? parts.join(replaceWith) : input.replace(find, () => replaceWith)
  }

  return createResult({ result, replacements })
}

export async function executeUrlEncodeDecode(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const operation = String(config.operation ?? 'url-encode')

  let result: string

  switch (operation) {
    case 'url-encode':
      result = encodeURIComponent(input)
      break
    case 'url-decode':
      result = decodeURIComponent(input)
      break
    case 'base64-encode':
      result = Buffer.from(input, 'utf-8').toString('base64')
      break
    case 'base64-decode':
      result = Buffer.from(input, 'base64').toString('utf-8')
      break
    case 'html-encode':
      result = input
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
      break
    case 'html-decode':
      result = input
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, '>')
        .replace(/&lt;/g, '<')
        .replace(/&amp;/g, '&')
      break
    default:
      throw new Error(`URL Encode/Decode failed: unknown operation "${operation}"`)
  }

  return createResult({ result, operation })
}

export async function executeHashGenerate(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = String(config.input ?? '')
  const algorithm = String(config.algorithm ?? 'sha256')

  const supported = ['md5', 'sha1', 'sha256', 'sha512']
  if (!supported.includes(algorithm)) {
    throw new Error(
      `Hash Generate failed: unsupported algorithm "${algorithm}". Supported: ${supported.join(', ')}`,
    )
  }

  const hash = createHash(algorithm).update(input).digest('hex')

  return createResult({ hash, algorithm })
}

export async function executeArrayOperations(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const arr = parseJsonArray(config.input, 'Array Operations')
  const operation = String(config.operation ?? 'unique')
  let result: unknown

  switch (operation) {
    case 'filter': {
      const expression = String(config.filterExpression ?? '')
      if (!expression) throw new Error('Array Operations failed: no filter expression configured')
      result = arr.filter(createArrayFilter(expression))
      break
    }
    case 'sort': {
      const sortKey = config.sortKey ? String(config.sortKey) : undefined
      const valueOf = (item: unknown): unknown => (sortKey ? (item as Record<string, unknown>)?.[sortKey] : item)
      const direction = config.sortDirection === 'desc' ? -1 : 1
      result = [...arr].sort((a, b) => {
        const [aVal, bVal] = [valueOf(a), valueOf(b)]
        if (typeof aVal === 'number' && typeof bVal === 'number') return (aVal - bVal) * direction
        return String(aVal ?? '').localeCompare(String(bVal ?? '')) * direction
      })
      break
    }
    case 'unique':
      if (arr.length > 0 && typeof arr[0] === 'object') {
        const seen = new Set<string>()
        result = arr.filter((item) => {
          const key = JSON.stringify(item)
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      } else {
        result = [...new Set(arr)]
      }
      break
    case 'flatten':
      result = arr.flat(Number(config.flattenDepth ?? Infinity))
      break
    case 'reverse':
      result = [...arr].reverse()
      break
    case 'slice': {
      const start = Number(config.sliceStart ?? 0)
      // The editor says: 0 is the end of the list.
      const end = Number(config.sliceEnd) || undefined
      result = arr.slice(start, end)
      break
    }
    case 'group-by': {
      const groupByKey = String(config.groupByKey ?? '')
      if (!groupByKey) throw new Error('Array Operations failed: no groupByKey configured')
      result = arr.reduce<Record<string, unknown[]>>((acc, item) => {
        const key = String((item as Record<string, unknown>)[groupByKey] ?? 'undefined')
        if (!acc[key]) acc[key] = []
        acc[key].push(item)
        return acc
      }, {})
      break
    }
    default:
      throw new Error(`Array Operations failed: unknown operation "${operation}"`)
  }

  return createResult({
    result,
    count: Array.isArray(result) ? result.length : Object.keys(result as object).length,
  })
}

export async function executeObjectOperations(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const obj = parseJsonObject(config.input, 'Object Operations')
  const operation = String(config.operation ?? 'pick')
  let result: unknown

  switch (operation) {
    case 'pick': {
      const keys = Array.isArray(config.keys)
        ? (config.keys as string[])
        : String(config.keys ?? '').split(',').map((key) => key.trim()).filter(Boolean)
      result = Object.fromEntries(
        keys.filter((key) => key in obj).map((key) => [key, obj[key]]),
      )
      break
    }
    case 'omit': {
      const keys = Array.isArray(config.keys)
        ? new Set(config.keys as string[])
        : new Set(String(config.keys ?? '').split(',').map((key) => key.trim()).filter(Boolean))
      result = Object.fromEntries(
        Object.entries(obj).filter(([key]) => !keys.has(key)),
      )
      break
    }
    case 'merge': {
      const otherRaw = config.mergeSource ?? config.other ?? '{}'
      const other = parseJsonObject(otherRaw, 'Object Operations merge source')
      result = Object.assign({}, obj, other)
      break
    }
    case 'flatten': {
      const flat: Record<string, unknown> = {}
      const separator = String(config.flattenSeparator ?? '.')
      const flattenObj = (value: Record<string, unknown>, prefix: string): void => {
        for (const [keyPart, nestedValue] of Object.entries(value)) {
          const key = prefix ? `${prefix}${separator}${keyPart}` : keyPart
          if (typeof nestedValue === 'object' && nestedValue !== null && !Array.isArray(nestedValue)) {
            flattenObj(nestedValue as Record<string, unknown>, key)
          } else {
            flat[key] = nestedValue
          }
        }
      }
      flattenObj(obj, '')
      result = flat
      break
    }
    case 'get-path': {
      const path = String(config.path ?? '')
      if (!path) throw new Error('Object Operations failed: no path configured')
      result = getPathValue(obj, path)
      break
    }
    default:
      throw new Error(`Object Operations failed: unknown operation "${operation}"`)
  }

  return createResult({ result })
}

export async function executeTypeConverter(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const input = config.input
  const conversion = String(config.conversion ?? 'json-stringify')

  let result: unknown
  let fromType: string
  let toType: string

  switch (conversion) {
    case 'string-to-number':
      fromType = 'string'
      toType = 'number'
      result = Number(input)
      if (Number.isNaN(result as number)) {
        throw new Error(`Type Converter failed: cannot convert "${String(input)}" to number`)
      }
      break
    case 'number-to-string':
      fromType = 'number'
      toType = 'string'
      result = String(input)
      break
    case 'string-to-boolean':
      fromType = 'string'
      toType = 'boolean'
      result = ['true', '1', 'yes', 'on'].includes(String(input).toLowerCase().trim())
      break
    case 'boolean-to-string':
      fromType = 'boolean'
      toType = 'string'
      result = String(input)
      break
    case 'string-to-json':
    case 'json-parse':
      fromType = 'string'
      toType = 'object'
      try {
        result = JSON.parse(String(input))
      } catch (err) {
        throw new Error(
          `Type Converter failed: invalid JSON: ${err instanceof Error ? err.message : String(err)}`,
        )
      }
      break
    case 'string-to-array':
      fromType = 'string'
      toType = 'array'
      result = String(input).split(',').map((item) => item.trim())
      break
    case 'array-to-string':
      fromType = 'array'
      toType = 'string'
      result = parseJsonArray(input, 'Type Converter').join(', ')
      break
    case 'number-to-boolean':
      fromType = 'number'
      toType = 'boolean'
      result = Number(input) !== 0
      break
    case 'boolean-to-number':
      fromType = 'boolean'
      toType = 'number'
      result = String(input) === 'true' ? 1 : 0
      break
    case 'json-to-string':
    case 'json-stringify':
      fromType = typeof input
      toType = 'string'
      result = JSON.stringify(input, null, 2)
      break
    case 'parse-int':
      fromType = 'string'
      toType = 'number'
      result = parseInt(String(input), 10)
      if (Number.isNaN(result as number)) {
        throw new Error(`Type Converter failed: cannot parse int from "${String(input)}"`)
      }
      break
    case 'parse-float':
      fromType = 'string'
      toType = 'number'
      result = parseFloat(String(input))
      if (Number.isNaN(result as number)) {
        throw new Error(`Type Converter failed: cannot parse float from "${String(input)}"`)
      }
      break
    default:
      throw new Error(`Type Converter failed: unknown conversion "${conversion}"`)
  }

  return createResult({ result, fromType, toType })
}

export async function executeJsonMerge(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const sourcesRaw = config.sources
  const strategy = String(config.strategy ?? 'shallow')

  let sources: unknown[]
  if (typeof sourcesRaw === 'string') {
    try {
      const parsed = JSON.parse(sourcesRaw)
      if (!Array.isArray(parsed)) {
        throw new Error('JSON Merge failed: sources must be a JSON array of JSON strings')
      }
      sources = parsed.map((item: unknown) => {
        if (typeof item === 'string') {
          return JSON.parse(item)
        }
        return item
      })
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('JSON Merge failed:')) throw err
      throw new Error(
        `JSON Merge failed: could not parse sources: ${err instanceof Error ? err.message : String(err)}`,
      )
    }
  } else if (Array.isArray(sourcesRaw)) {
    sources = sourcesRaw.map((item: unknown) => {
      if (typeof item === 'string') {
        try {
          return JSON.parse(item)
        } catch {
          return item
        }
      }
      return item
    })
  } else {
    throw new Error('JSON Merge failed: no sources configured')
  }

  if (sources.length === 0) {
    return createResult({ result: {}, mergedKeys: [] })
  }

  let result: unknown

  switch (strategy) {
    case 'deep': {
      const deepMerge = (
        target: Record<string, unknown>,
        source: Record<string, unknown>,
      ): Record<string, unknown> => {
        const output = { ...target }
        for (const key of Object.keys(source)) {
          if (
            source[key] &&
            typeof source[key] === 'object' &&
            !Array.isArray(source[key]) &&
            target[key] &&
            typeof target[key] === 'object' &&
            !Array.isArray(target[key])
          ) {
            output[key] = deepMerge(
              target[key] as Record<string, unknown>,
              source[key] as Record<string, unknown>,
            )
          } else {
            output[key] = source[key]
          }
        }
        return output
      }

      result = sources.reduce((acc: Record<string, unknown>, src) => {
        if (typeof src === 'object' && src !== null && !Array.isArray(src)) {
          return deepMerge(acc, src as Record<string, unknown>)
        }
        return acc
      }, {})
      break
    }
    case 'concat': {
      const allArrays = sources.every((source) => Array.isArray(source))
      if (allArrays) {
        result = ([] as unknown[]).concat(...(sources as unknown[][]))
      } else {
        result = Object.assign({}, ...sources.filter((source) => typeof source === 'object' && source !== null))
      }
      break
    }
    default:
      result = Object.assign({}, ...sources.filter((source) => typeof source === 'object' && source !== null))
      break
  }

  const mergedKeys =
    typeof result === 'object' && result !== null && !Array.isArray(result)
      ? Object.keys(result)
      : []

  return createResult({ result, mergedKeys })
}

export async function executeDataValidator(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const raw = config.input
  const throwOnFail = Boolean(config.throwOnFail)

  let data: Record<string, unknown>
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw) as Record<string, unknown>
    } catch {
      data = { value: raw }
    }
  } else if (typeof raw === 'object' && raw !== null) {
    data = raw as Record<string, unknown>
  } else {
    data = { value: raw }
  }

  let rules: DataValidationRule[]
  const rulesRaw = config.rules
  if (typeof rulesRaw === 'string') {
    try {
      rules = JSON.parse(rulesRaw)
    } catch {
      throw new Error('Data Validator failed: could not parse rules as JSON array')
    }
  } else if (Array.isArray(rulesRaw)) {
    rules = rulesRaw as DataValidationRule[]
  } else {
    throw new Error('Data Validator failed: rules must be a JSON array')
  }

  const errors: string[] = []

  for (const rule of rules) {
    const fieldValue = data[rule.field]
    const fieldStr = fieldValue !== undefined && fieldValue !== null ? String(fieldValue) : ''

    switch (rule.type) {
      case 'required':
        if (fieldValue === undefined || fieldValue === null || fieldStr === '') {
          errors.push(`Field "${rule.field}" is required`)
        }
        break
      case 'min':
        if (Number(fieldStr) < Number(rule.value)) {
          errors.push(`Field "${rule.field}" must be at least ${rule.value}`)
        }
        break
      case 'max':
        if (Number(fieldStr) > Number(rule.value)) {
          errors.push(`Field "${rule.field}" must be at most ${rule.value}`)
        }
        break
      case 'minLength':
        if (fieldStr.length < Number(rule.value)) {
          errors.push(`Field "${rule.field}" must have at least ${rule.value} characters`)
        }
        break
      case 'maxLength':
        if (fieldStr.length > Number(rule.value)) {
          errors.push(`Field "${rule.field}" must have at most ${rule.value} characters`)
        }
        break
      case 'email':
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fieldStr)) {
          errors.push(`Field "${rule.field}" must be a valid email address`)
        }
        break
      case 'url':
        try {
          new URL(fieldStr)
        } catch {
          errors.push(`Field "${rule.field}" must be a valid URL`)
        }
        break
      case 'regex': {
        const pattern = String(rule.value ?? '')
        if (!new RegExp(pattern).test(fieldStr)) {
          errors.push(`Field "${rule.field}" must match pattern ${pattern}`)
        }
        break
      }
      case 'type':
        if (typeof fieldValue !== String(rule.value)) {
          errors.push(`Field "${rule.field}" must be of type ${rule.value} (got ${typeof fieldValue})`)
        }
        break
      default:
        errors.push(`Unknown rule type "${rule.type}" for field "${rule.field}"`)
    }
  }

  const valid = errors.length === 0

  if (!valid && throwOnFail) {
    throw new Error(`Data Validator failed: ${errors.join('; ')}`)
  }

  return createResult({ valid, errors, fieldCount: Object.keys(data).length })
}

export async function executeCsvWrite(
  config: Record<string, unknown>,
): Promise<WorkflowExecutorResult> {
  const rows = parseRows(config.input)
  const delimiter = String(config.delimiter ?? ',')
  const includeHeaders = config.includeHeaders !== false
  const outputPath = config.outputPath ? String(config.outputPath) : undefined
  const safeOutputPath = outputPath
    ? assertSafeWorkflowPath(outputPath, 'CSV output path')
    : undefined

  if (rows.length === 0) {
    const content = ''
    if (safeOutputPath) {
      await writeFile(safeOutputPath, content, 'utf-8')
    }
    return createResult({ content, rowCount: 0, path: safeOutputPath ?? null })
  }

  const headersSet = new Set<string>()
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      headersSet.add(key)
    }
  }
  const headers = [...headersSet]

  const escapeField = (value: unknown): string => {
    const str = value !== undefined && value !== null ? String(value) : ''
    if (str.includes(delimiter) || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const lines: string[] = []
  if (includeHeaders) {
    lines.push(headers.map(escapeField).join(delimiter))
  }

  for (const row of rows) {
    lines.push(headers.map((header) => escapeField(row[header])).join(delimiter))
  }

  const content = lines.join('\n')

  if (safeOutputPath) {
    await writeFile(safeOutputPath, content, 'utf-8')
  }

  return createResult({ content, rowCount: rows.length, path: safeOutputPath ?? null })
}
