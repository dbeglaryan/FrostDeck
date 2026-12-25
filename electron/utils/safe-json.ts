/**
 * Safe JSON.parse wrapper — returns fallback on failure instead of throwing.
 */
export function safeJsonParse<T>(input: string | null | undefined, fallback: T): T {
  if (input == null) return fallback
  try {
    return JSON.parse(input) as T
  } catch {
    return fallback
  }
}
