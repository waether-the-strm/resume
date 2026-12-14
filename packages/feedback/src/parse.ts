// The one entry for validating and reading events. `parseEvent` is what the Worker calls
// on a request body; `readStored` is what a reader calls on a stored row. Both go through
// the same validators, and both return a tagged union so v1 rows stay readable.

import type { FeedbackConfig } from "./config.ts"
import { isRecord } from "./read.ts"
import { MAX_BODY, parseV1, type TelemetryEventV1 } from "./schema-v1.ts"
import { parseV2, type TelemetryEventV2 } from "./schema-v2.ts"

export type FeedbackEvent =
  | { version: 1; event: TelemetryEventV1 }
  | { version: 2; event: TelemetryEventV2 }

/**
 * Validates one object. No `schemaVersion` means v1 (the rows written before versions
 * existed); `2` means v2; anything else is rejected, as is any unknown shape.
 */
export function parseEvent(input: unknown, config: FeedbackConfig): FeedbackEvent | null {
  if (!isRecord(input)) return null
  const version = input.schemaVersion
  if (version === undefined) {
    const event = parseV1(input, config)
    return event ? { version: 1, event } : null
  }
  if (version === 2) {
    const event = parseV2(input, config)
    return event ? { version: 2, event } : null
  }
  return null
}

/** Reads a stored JSON payload. Null when it is not JSON or not a shape the config accepts. */
export function readStored(json: string, config: FeedbackConfig): FeedbackEvent | null {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return null
  }
  return parseEvent(value, config)
}

/** Rejects a body before it is parsed, so a huge payload never reaches the store. */
export function bodyWithinLimit(text: string): boolean {
  return text.length > 0 && text.length <= MAX_BODY
}

export { MAX_BODY }
