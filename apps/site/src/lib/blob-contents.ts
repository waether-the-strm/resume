// What the blob holds on each kind of page (ADR 0012, ADR 0010). One place, so a page does not
// hide items with CSS: the markup is rendered from this list, and what is not listed is not in the
// page. A new kind of page (a project page, the 404) is a new entry here.
//
// Home keeps the whole blob: the tour's stops in the title, the name row that
// points at the card, the start of the story, the CV, and every setting. The CV is a page of its
// own: its title is the section the reader is in, the grid leads to the start of the site, the
// PDF and the sections, and sound has nothing to play. The cover (#291) is one screen: its title
// is a fixed label, the only way on is the CV, and the settings are the theme and the motion.

export type BlobContext = "home" | "cv" | "cover"

/** A cell of the navigation grid. */
export type BlobCell =
  /** Scrolls the story back to its start (home only: it needs the tour). */
  | "start"
  /** Goes to the CV (home only). */
  | "cv"
  /** Goes to the home page. */
  | "home"
  /** The printed CV, as a download. */
  | "pdf"
  /** One jump link per section the page names, in the page's order. */
  | "sections"

/** A control of the settings strip. */
export type BlobSetting = "sound" | "theme" | "motion" | "language" | "copy"

export interface BlobContents {
  /** What the folded title shows: the tour's stop, the section of the page, or one fixed label. */
  title: "tour" | "sections" | "label"
  /** The name row under the title. It leads to the card. */
  card: boolean
  navigation: readonly BlobCell[]
  settings: readonly BlobSetting[]
}

export const blobContents: Record<BlobContext, BlobContents> = {
  home: {
    title: "tour",
    card: true,
    navigation: ["start", "cv"],
    settings: ["sound", "theme", "language", "copy"],
  },
  cv: {
    title: "sections",
    card: false,
    navigation: ["home", "pdf", "sections"],
    // Language only where the stage launches more than one; the page decides that with
    // `launched`, as the home page does.
    settings: ["theme", "language"],
  },
  cover: {
    title: "label",
    card: false,
    navigation: ["cv"],
    // No sound: nothing plays on the cover. No language: the cover exists in English only for
    // now (Polish joins with #12), so there is nothing to switch to.
    // Motion for everyone (#520): it is also the way back from the notice about reduced motion.
    settings: ["theme", "motion"],
  },
}
