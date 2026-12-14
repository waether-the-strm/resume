import assert from "node:assert/strict"
import { test } from "node:test"
import type { FeedbackSubmittedV2 } from "@strm/feedback"
import { enqueueFeedbackMail, type MailEnv } from "./feedback-mail.ts"

const mailEnv: MailEnv = {
  RESEND_API_KEY: "re_test",
  ADMIN_EMAIL: "jan@strm.dev",
  FEEDBACK_FROM: "Jan Mirecki <hi+feedback@strm.dev>",
}

function note(personaNote: string): FeedbackSubmittedV2 {
  return {
    schemaVersion: 2,
    type: "feedback_submitted",
    sessionId: "session-other",
    submissionId: "submit-other",
    testerName: "Ada",
    feedbackLang: "en",
    pageLang: "en",
    viewport: { w: 1280, h: 800 },
    theme: "light",
    reducedMotion: false,
    variantRated: "",
    persona: "other",
    personaNote,
    scores: { clarity: 3, level: 3, conviction: 3 },
    favorite: "one",
    favoriteReasons: [],
    friction: "A sentence.",
    signature: "Ada",
  }
}

function db() {
  return {
    prepare() {
      return {
        bind() {
          return {
            async run() {
              return { meta: { changes: 1 } }
            },
          }
        },
      }
    },
  }
}

async function mailed(personaNote: string): Promise<string> {
  const calls: RequestInit[] = []
  const task = enqueueFeedbackMail(
    note(personaNote),
    new Request("https://strm.dev/api/telemetry", { method: "POST" }),
    mailEnv,
    db(),
    {
      log: () => undefined,
      post: async (_url, init) => {
        calls.push(init)
        return new Response(null, { status: 200 })
      },
    }
  )
  assert.ok(task)
  await task
  const body = JSON.parse(String(calls[0]?.body)) as { text?: string }
  return body.text ?? ""
}

test("persona other is mailed with the phrase, and as the label alone when it is empty", async () => {
  assert.match(await mailed("product analyst"), /Persona: Something else: product analyst/)
  const empty = await mailed("  ")
  assert.match(empty, /Persona: Something else\n/)
  assert.doesNotMatch(empty, /Something else:/)
})
