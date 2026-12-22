// Tagged links (#530): the one list of the tags a link to the site may carry and the site's own
// rows keep. A link is made from this list (the builder in the Usage room), never typed, so the
// rows never fill with spellings of one thing. A campaign is added by adding a line here.
//
// A tag names a channel or a campaign, never a person or a single recipient: no value here may
// name a company, a person or anyone who got one link (that is a decision of Jan's, #540).
// Lower case, short, letters, digits and hyphens.
//
// Umami (#528) gets whatever tags a link carries, cut short; only the site's own rows are held to
// this list.

// The words alone: the tracker loads this before the page's load, so what each means lives in
// campaign-meanings.ts, which only the Usage room reads.
export const SOURCE_VALUES = [
  "linkedin",
  "mail",
  "reddit",
  "facebook",
  "x",
  "github",
  "newsletter",
  "message",
  "other",
] as const
export const MEDIUM_VALUES = ["post", "cv", "profile", "ad", "message"] as const
export const CAMPAIGN_VALUES = ["premiere-2027-01"] as const

export type Source = (typeof SOURCE_VALUES)[number]
export type Medium = (typeof MEDIUM_VALUES)[number]
export type Campaign = (typeof CAMPAIGN_VALUES)[number]

/** The pages a link may lead to, in the builder. */
export const LINK_PAGES = ["/", "/cv/", "/play/"] as const
/** The origin of every link made: production's, whatever stage draws the builder. */
export const LINK_ORIGIN = "https://strm.dev"

/** A value as the registry writes it: lower case, short, letters, digits and hyphens. */
export const TAG_FORM = /^[a-z0-9]+(-[a-z0-9]+)*$/
export const TAG_MAX = 24

export interface Tags {
  source?: Source
  medium?: Medium
  campaign?: Campaign
}

const known = <T extends string>(values: readonly T[], value: string | null): T | undefined =>
  value !== null && (values as readonly string[]).includes(value) ? (value as T) : undefined

/** The tags of an address's query that the registry knows; anything else is left out. */
export function tagsOf(search: string): Tags {
  const params = new URLSearchParams(search)
  const source = known(SOURCE_VALUES, params.get("utm_source"))
  const medium = known(MEDIUM_VALUES, params.get("utm_medium"))
  const campaign = known(CAMPAIGN_VALUES, params.get("utm_campaign"))
  return {
    ...(source ? { source } : {}),
    ...(medium ? { medium } : {}),
    ...(campaign ? { campaign } : {}),
  }
}

/** A tagged link to a page of the site, on production's origin. */
export function taggedLink(page: string, tags: Tags): string {
  const url = new URL(page, LINK_ORIGIN)
  if (tags.source) url.searchParams.set("utm_source", tags.source)
  if (tags.medium) url.searchParams.set("utm_medium", tags.medium)
  if (tags.campaign) url.searchParams.set("utm_campaign", tags.campaign)
  return url.href
}
