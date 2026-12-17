// @strm/feedback: the feedback model, shared by any project that collects feedback.
// Config in, validators and a sink contract out. No UI, no copy, no project ids.

export {
  configProblems,
  defineFeedbackConfig,
  type FeedbackConfig,
  type FeedbackFeatures,
  type FeedbackLang,
  type FeedbackQuestion,
  type FollowupQuestion,
  type Localized,
  type Persona,
  type Reason,
  type Scale,
} from "./config.ts"
export { bodyWithinLimit, parseEvent, readStored, MAX_BODY, type FeedbackEvent } from "./parse.ts"
export { readOptionalKey, readText, type ThemeName, type Viewport } from "./read.ts"
export {
  eventNames,
  type ClickEvent,
  type EventName,
  type FeedbackScores,
  type FeedbackSubmitted,
  type FeedbackUnlocked,
  type ModalDismissed,
  type ScrollMilestone,
  type SessionStart,
  type TelemetryEventV1,
  type VariantSwitched,
} from "./schema-v1.ts"
export {
  SCHEMA_V2,
  readDevice,
  readEnvironment,
  type DeviceV2,
  type EnvironmentV2,
  type EnvironmentWithdrawn,
  type FeedbackSubmittedV2,
  type FollowupAnswered,
  type ScoresV2,
  type SessionStartV2,
  type TelemetryEventV2,
} from "./schema-v2.ts"
export {
  createEventBus,
  createHttpSink,
  postAndWait,
  type EventBus,
  type EventSink,
  type SinkEvent,
} from "./sink.ts"
export { cleanName } from "./text.ts"
export {
  DECISION_SCALES,
  FLAG_RULES,
  MIN_FOR_AVERAGE,
  filterByPersona,
  flagIds,
  flagsFor,
  nextVariant,
  summariseVariants,
  type FlagId,
  type FlagInput,
  type ScaleDistribution,
  type SummaryInput,
  type VariantSummary,
} from "./review.ts"
