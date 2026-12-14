// The feedback config: everything one project decides, as plain typed data. The package
// holds no copy, no variant ids and no milestones of its own.

export type FeedbackLang = "pl" | "en"

/** One string per feedback language. The feedback language is independent of the page's. */
export type Localized = Record<FeedbackLang, string>

export interface Scale {
  id: string
  label: Localized
  /** Words at the two ends of the scale. */
  anchors: { low: Localized; high: Localized }
  /** Inclusive. Scores outside [min, max] are rejected. */
  min: number
  max: number
}

export interface Persona {
  id: string
  label: Localized
}

export interface Reason {
  id: string
  label: Localized
}

/** One follow-up question, chosen by rules when a tension flag is raised (F3). */
export interface FollowupQuestion {
  id: string
  prompt: Localized
  chips: readonly Reason[]
  /** Free text allowed next to the chips. */
  text: boolean
}

export interface FeedbackQuestion {
  id: string
  kind: "scale" | "choice" | "text"
  prompt: Localized
  /** Hint inside an empty text field (`kind: "text"`). */
  placeholder?: Localized
  /** For `scale`: the id of an entry in `scales`. */
  scale?: string
}

export interface FeedbackFeatures {
  /** Ask who the tester is in the welcome (F1). */
  persona: boolean
  /** One follow-up question in the thank-you state (F3). */
  followUp: boolean
  /** The feedback language can be switched with the `?fl=` parameter. */
  languageSwitch: boolean
}

export interface FeedbackConfig {
  /** Stable name of the project, used in keys and in the README's examples. */
  project: string
  languages: readonly FeedbackLang[]
  defaultLanguage: FeedbackLang
  /** The query parameter that sets the feedback language. */
  languageParam: string
  variants: {
    /** The ids a page can be shown in (the empty string is the default one). */
    ids: readonly string[]
    /** What a tester can name as a favourite: the variant ids, plus any extra such as "only saw one". */
    favorites: readonly string[]
  }
  /** Scroll milestones in page order. */
  milestones: readonly string[]
  scales: readonly Scale[]
  questions: readonly FeedbackQuestion[]
  personas: readonly Persona[]
  /** Chips for "why this favourite" (schema v2). */
  favoriteReasons: readonly Reason[]
  followups: readonly FollowupQuestion[]
  features: FeedbackFeatures
}

/** Identity function that types a config literal and checks its references. */
export function defineFeedbackConfig<const C extends FeedbackConfig>(config: C): C {
  const problems = configProblems(config)
  if (problems.length > 0) throw new Error(`invalid feedback config: ${problems.join("; ")}`)
  return config
}

/** The list of things wrong with a config; empty when it is usable. */
export function configProblems(config: FeedbackConfig): string[] {
  const problems: string[] = []
  if (!config.languages.includes(config.defaultLanguage)) {
    problems.push("defaultLanguage is not in languages")
  }
  for (const [name, list] of [
    ["variants.ids", config.variants.ids],
    ["variants.favorites", config.variants.favorites],
    ["milestones", config.milestones],
    ["scales", config.scales.map((s) => s.id)],
    ["questions", config.questions.map((q) => q.id)],
    ["personas", config.personas.map((p) => p.id)],
    ["favoriteReasons", config.favoriteReasons.map((r) => r.id)],
    ["followups", config.followups.map((f) => f.id)],
  ] as const) {
    if (new Set(list).size !== list.length) problems.push(`${name} has a duplicate id`)
  }
  for (const id of config.variants.ids) {
    if (!config.variants.favorites.includes(id)) {
      problems.push(`variant "${id}" is not a possible favourite`)
    }
  }
  for (const scale of config.scales) {
    if (!Number.isInteger(scale.min) || !Number.isInteger(scale.max) || scale.min >= scale.max) {
      problems.push(`scale "${scale.id}" has no usable range`)
    }
  }
  const scaleIds = config.scales.map((s) => s.id)
  for (const question of config.questions) {
    if (question.kind === "scale" && !(question.scale && scaleIds.includes(question.scale))) {
      problems.push(`question "${question.id}" names a scale that does not exist`)
    }
  }
  return problems
}
