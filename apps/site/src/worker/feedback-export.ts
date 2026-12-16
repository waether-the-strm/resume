// The filtered set as JSON and as Markdown, to paste into a model for the synthesis. Pure:
// the page embeds the result and a button downloads it. Every note carries its flags and its
// friction first; the matrix sits on top so a model reads the shape before the quotes.

import {
  flagIds,
  summariseVariants,
  type FeedbackConfig,
  type VariantSummary,
} from "@strm/feedback"
import type { Note } from "./feedback-data.ts"
import {
  FLAG_LABELS,
  FLAG_RULES_TEXT,
  SCALE_NAMES,
  chipName,
  followupPrompt,
  personaLine,
  personaName,
  reasonName,
  variantName,
} from "./feedback-labels.ts"

export interface ExportOptions {
  generatedAt: string
  /** The persona id the set was filtered to; null for everyone. */
  persona: string | null
  config: FeedbackConfig
}

export interface ExportNote {
  tester: string
  persona: string
  /** The invitation key the tester came in by; "" without one. */
  inviteKey: string
  variantRated: string
  scores: { clarity: number; level: number; conviction: number }
  flags: string[]
  friction: string
  favorite: string
  favoriteReasons: string[]
  followup: { question: string; chips: string[]; text: string } | null
  context: {
    variantsSeen: string[]
    secondsToNote: number | null
    furthestDepthPercent: number | null
    device: string
    viewport: string
    theme: string
    feedbackLang: string
    pageLang: string
  }
  receivedAt: string
}

export interface ExportJson {
  project: string
  generatedAt: string
  filter: { persona: string }
  count: number
  /** Per variant: who rated it, favourite votes, reasons, and each scale as counts per value. */
  variants: {
    variant: string
    testers: number
    favoriteVotes: number
    favoriteReasons: Record<string, number>
    scales: Record<string, { counts: Record<string, number>; average: number | null }>
  }[]
  flagRules: Record<string, string>
  notes: ExportNote[]
}

function exportNote(note: Note, config: FeedbackConfig): ExportNote {
  const c = note.context
  return {
    tester: note.testerName || note.signature || "Anonymous",
    persona: personaLine(config, note.persona, note.personaNote),
    inviteKey: note.inviteKey,
    variantRated: variantName(note.variantRated),
    scores: { ...note.scores },
    flags: note.flags.map((flag) => FLAG_LABELS[flag]),
    friction: note.friction,
    favorite: variantName(note.favorite),
    favoriteReasons: note.favoriteReasons.map((id) => reasonName(config, id)),
    followup: note.followup
      ? {
          question: followupPrompt(config, note.followup.questionId),
          chips: note.followup.chips.map((id) =>
            chipName(config, note.followup?.questionId ?? "", id)
          ),
          text: note.followup.text,
        }
      : null,
    context: {
      variantsSeen: c.variantsSeen.map(variantName),
      secondsToNote: c.secondsToNote,
      furthestDepthPercent: c.furthest ? c.furthest.depth : null,
      device: c.device,
      viewport: `${c.viewport.w}x${c.viewport.h}`,
      theme: c.theme,
      feedbackLang: c.feedbackLang,
      pageLang: c.pageLang,
    },
    receivedAt: note.receivedAt,
  }
}

function variantRows(summaries: VariantSummary[], config: FeedbackConfig): ExportJson["variants"] {
  return summaries.map((s) => ({
    variant: variantName(s.variant),
    testers: s.testers,
    favoriteVotes: s.favoriteVotes,
    favoriteReasons: Object.fromEntries(s.reasons.map((r) => [reasonName(config, r.id), r.count])),
    scales: Object.fromEntries(
      s.scales.map((scale) => [
        scale.scale,
        {
          counts: Object.fromEntries(
            scale.counts.map((count, i) => [String(scale.min + i), count])
          ),
          average: scale.average,
        },
      ])
    ),
  }))
}

export function buildExport(notes: readonly Note[], options: ExportOptions): ExportJson {
  const { config } = options
  return {
    project: config.project,
    generatedAt: options.generatedAt,
    filter: { persona: options.persona === null ? "All" : personaName(config, options.persona) },
    count: notes.length,
    variants: variantRows(summariseVariants(notes, config), config),
    flagRules: Object.fromEntries(flagIds.map((id) => [FLAG_LABELS[id], FLAG_RULES_TEXT[id]])),
    notes: notes.map((note) => exportNote(note, config)),
  }
}

export function exportJson(notes: readonly Note[], options: ExportOptions): string {
  return `${JSON.stringify(buildExport(notes, options), null, 2)}\n`
}

const quote = (text: string): string =>
  text
    .split(/\r?\n/)
    .map((line) => `> ${line}`)
    .join("\n")

export function exportMarkdown(notes: readonly Note[], options: ExportOptions): string {
  const data = buildExport(notes, options)
  const lines: string[] = [
    `# Feedback notes: ${data.project}`,
    "",
    `Read ${data.generatedAt.slice(0, 10)}. Filter: ${data.filter.persona}. ${data.count} ${data.count === 1 ? "note" : "notes"}.`,
    "",
    "Each tester rated one variant (scales 1 to 5: clarity, level from executes to shapes the product, conviction). Averages are given only from 5 notes. Flags are rule-based:",
    "",
    ...Object.entries(data.flagRules).map(([flag, rule]) => `- ${flag}: ${rule}`),
    "",
  ]
  for (const variant of data.variants) {
    const own = notes.filter((note) => variantName(note.variantRated) === variant.variant)
    lines.push(`## Variant ${variant.variant}`, "")
    lines.push(
      `Rated by ${variant.testers}. Favourite votes: ${variant.favoriteVotes}${
        Object.keys(variant.favoriteReasons).length > 0
          ? ` (${Object.entries(variant.favoriteReasons)
              .map(([reason, count]) => `${reason} ${count}`)
              .join(", ")})`
          : ""
      }.`
    )
    if (variant.testers > 0) {
      for (const [scale, value] of Object.entries(variant.scales)) {
        const counts = Object.entries(value.counts)
          .map(([score, count]) => `${score}: ${count}`)
          .join(", ")
        lines.push(
          `- ${SCALE_NAMES[scale] ?? scale}: ${counts}${value.average === null ? "" : `, average ${value.average}`}`
        )
      }
    }
    lines.push("")
    for (const note of own) {
      const item = data.notes[notes.indexOf(note)]
      if (!item) continue
      lines.push(
        `### ${item.tester} (${item.persona})${item.flags.length > 0 ? `: ${item.flags.join(", ")}` : ""}`,
        ""
      )
      lines.push(item.friction ? quote(item.friction) : "_No friction written._", "")
      lines.push(
        `Scores: clarity ${item.scores.clarity}, level ${item.scores.level}, conviction ${item.scores.conviction}. Favourite: ${item.favorite}${
          item.favoriteReasons.length > 0 ? ` (${item.favoriteReasons.join(", ")})` : ""
        }.`
      )
      if (item.inviteKey) lines.push(`Invitation: ${item.inviteKey}.`)
      if (item.followup) {
        const answer = [...item.followup.chips, item.followup.text].filter(Boolean).join("; ")
        lines.push(
          `Follow-up, "${item.followup.question}": ${answer || "answered with no content"}`
        )
      }
      const c = item.context
      lines.push(
        `Context: saw ${c.variantsSeen.join(", ")}; ${c.secondsToNote === null ? "time unknown" : `${c.secondsToNote} s to the note`}; ${c.furthestDepthPercent === null ? "no scroll recorded" : `${c.furthestDepthPercent}% deep`}; ${c.device} ${c.viewport}; ${c.theme} theme.`,
        ""
      )
    }
  }
  return `${lines.join("\n").trimEnd()}\n`
}
