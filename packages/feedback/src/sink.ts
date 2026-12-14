// The event adapter. The feedback code emits events through sinks; the D1 endpoint is one
// sink, and an analytics provider would be another. The session id is made once and shared.

import type { TelemetryEventV1 } from "./schema-v1.ts"
import type { TelemetryEventV2 } from "./schema-v2.ts"

export type SinkEvent = TelemetryEventV1 | TelemetryEventV2

export interface EventSink {
  send(event: SinkEvent): void | Promise<void>
}

/** A sink that posts JSON to the project's Worker endpoint (the D1 sink). */
export function createHttpSink(path: string): EventSink {
  return {
    send(event) {
      post(path, JSON.stringify(event))
    },
  }
}

/** Same endpoint, for the one caller that needs the answer (the submit button). */
export function postAndWait(path: string, event: SinkEvent): Promise<Response> {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(event),
    keepalive: true,
  })
}

function post(path: string, body: string): void {
  try {
    void fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    })
  } catch {
    const blob = new Blob([body], { type: "application/json" })
    navigator.sendBeacon?.(path, blob)
  }
}

export interface EventBus {
  readonly sessionId: string
  emit(event: SinkEvent): void
}

/** Fans one event out to every sink. A sink that throws or rejects never stops the others. */
export function createEventBus(sessionId: string, sinks: readonly EventSink[]): EventBus {
  return {
    sessionId,
    emit(event) {
      for (const sink of sinks) {
        try {
          const result = sink.send(event)
          if (result) void result.catch(() => {})
        } catch {
          // A failed sink must not break the page or the other sinks.
        }
      }
    },
  }
}
