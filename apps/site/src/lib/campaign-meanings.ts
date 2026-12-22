// What each tag of the registry (campaigns.ts) means, for the link builder in the Usage room.
// Apart from the words, so the tracker, which reads the words before the page's load, does not
// carry these sentences.
import type { Campaign, Medium, Source } from "./campaigns.ts"

export const SOURCES: Record<Source, string> = {
  linkedin: "a post, a message or the profile on LinkedIn",
  mail: "an e-mail sent by Jan",
  reddit: "a post or a comment on Reddit",
  facebook: "a post on Facebook",
  x: "a post on X",
  github: "the profile or a repository on GitHub",
  newsletter: "a newsletter that links to the site",
  message: "a direct message on any app",
  other: "anywhere else, said in the campaign",
}

export const MEDIUMS: Record<Medium, string> = {
  post: "a public post",
  cv: "the CV sent as a file or a link",
  profile: "a profile's own link",
  ad: "a paid advertisement",
  message: "a message to one person or a group",
}

export const CAMPAIGNS: Record<Campaign, string> = {
  "premiere-2027-01": "the premiere of the site, January 2027",
}
