// ---------------------------------------------------------------------------
// FrostDeck  -  Typed IPC Handler Helper
// ---------------------------------------------------------------------------
//
// Usage:
//
//   import { defineHandler } from './_handler'
//   import { z } from 'zod'
//
//   defineHandler('secrets:set', z.tuple([z.string(), z.string()]), (_event, key, value) => {
//     setSecret(key, value)
//   })
//
//   // No schema (only trust check):
//   defineHandler('data:get-all', null, () => repo.getAll())
//
// Every handler registered through this utility:
//   1. Verifies the event comes from a trusted renderer origin (file:// or localhost)
//   2. Zod-parses the args tuple when a schema is provided (throws ZodError → IPC error)
//   3. Calls the underlying handler with typed, validated arguments
//
// Handlers that throw (or whose schema parse fails) bubble up to the renderer
// as a rejected promise — the renderer's `invoke()` call will throw.
//
// For legacy / bulk-registration code that is not yet migrated, keep using
// `ipcMain.handle` directly — this helper is opt-in.
// ---------------------------------------------------------------------------

import { ipcMain } from 'electron'
import type { IpcMainInvokeEvent } from 'electron'
import { z } from 'zod'
import { isTrustedSender } from '../utils/ipc-validation'

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

type AnyZodTuple = z.ZodTuple<[z.ZodTypeAny, ...z.ZodTypeAny[]] | []>

/**
 * Register a validated IPC handler.
 *
 * @param channel  IPC channel name (must match the renderer's `invoke` call)
 * @param schema   Zod tuple schema for the args array, or `null` to skip arg
 *                 validation (trust-check still runs)
 * @param handler  Handler function; receives the `IpcMainInvokeEvent` plus the
 *                 inferred arg types from the schema
 */
export function defineHandler<S extends AnyZodTuple | null>(
  channel: string,
  schema: S,
  handler: (
    event: IpcMainInvokeEvent,
    ...args: S extends AnyZodTuple ? z.infer<S> : unknown[]
  ) => unknown,
): void {
  ipcMain.handle(channel, (event, ...rawArgs) => {
    // 1. Origin check --------------------------------------------------------
    if (!isTrustedSender(event)) {
      throw new Error(`[IPC] Untrusted sender on channel "${channel}"`)
    }

    // 2. Arg validation ------------------------------------------------------
    if (schema !== null) {
      const result = schema.safeParse(rawArgs)
      if (!result.success) {
        const msg = result.error.issues.map((i) => i.message).join('; ')
        throw new Error(`[IPC] Invalid args on channel "${channel}": ${msg}`)
      }
      // Call handler with validated (typed) args
      return (handler as (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown)(
        event,
        ...(result.data as unknown[]),
      )
    }

    // 3. No schema — call with raw args --------------------------------------
    return (handler as (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown)(
      event,
      ...rawArgs,
    )
  })
}

/**
 * Register an IPC handler with the origin (trusted-sender) check but WITHOUT
 * Zod arg validation. Use this for local-only data handlers that keep their
 * own precise TypeScript arg types (the `...args: never[]` bound lets a
 * strongly-typed handler assign here while still receiving the raw args at
 * runtime). Prefer `defineHandler` with a schema for anything that parses
 * untrusted input; this exists to close the origin-check gap on the many
 * pre-existing typed CRUD handlers without rewriting each into a schema.
 */
export function defineTrustedHandler(
  channel: string,
  handler: (event: IpcMainInvokeEvent, ...args: never[]) => unknown,
): void {
  ipcMain.handle(channel, (event, ...rawArgs) => {
    if (!isTrustedSender(event)) {
      throw new Error(`[IPC] Untrusted sender on channel "${channel}"`)
    }
    return (handler as (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown)(
      event,
      ...rawArgs,
    )
  })
}

// ---------------------------------------------------------------------------
// Common reusable schemas
// ---------------------------------------------------------------------------

/** A non-empty string */
export const sId = z.string().min(1)

/** Optional numeric limit (>= 1) */
export const sLimit = z.number().int().min(1).optional()
