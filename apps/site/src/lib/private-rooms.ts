// The rooms of the private part, /_/ (ADR 0025, #496): one model, two renderers. The Worker's
// frame (worker/private-frame.ts) draws it today; an Astro component for the lab and /ui may
// draw it later. Pure data and pure functions: nothing here imports the Worker or Astro.
//
// A room has a status. `live` is the real thing; `soon` is dimmed and has a placeholder page;
// `planned` is hidden until "Show planned" is on, and has a placeholder page too. Planned rooms
// come from the roadmap (NOW, the issues named in `ref`), so Jan can see what may arrive.

export type RoomStatus = "live" | "soon" | "planned"

export type GroupId = "testing" | "game" | "reading" | "making" | "shipping"

export interface Group {
  id: GroupId
  title: string
}

/** The rail's groups, in order. */
export const GROUPS: readonly Group[] = [
  { id: "testing", title: "Testing" },
  { id: "game", title: "Game" },
  { id: "reading", title: "Reading" },
  { id: "making", title: "Making" },
  { id: "shipping", title: "Shipping" },
]

/** A number a rail item or an Overview tile carries. The frame is given the values. */
export type CountId = "notesNew" | "invitesOpen" | "boardWeek"

export interface Room {
  id: string
  /** Where it lives. A `page` room's path is its own; the stage's prefix is put in front. */
  path: string
  title: string
  group: GroupId | null
  status: RoomStatus
  /** One sentence: what is here, or what will be. */
  line: string
  /** Where it is tracked: "#415", "ADR 0023", "milestone 6", or several joined by ", ". */
  ref?: string
  /** A built Astro page (the lab, /ui): under /_/ on production, at its own path elsewhere. */
  page?: true
  count?: CountId
}

export const ROOMS: readonly Room[] = [
  {
    id: "overview",
    path: "/_/",
    title: "Overview",
    group: null,
    status: "live",
    line: "One number for each room, and a way into every one.",
  },
  {
    id: "notes",
    path: "/_/feedback/",
    title: "Notes",
    group: "testing",
    status: "live",
    line: "Testers' notes: variants, scores, quiet lists, exports.",
    count: "notesNew",
  },
  {
    id: "invitations",
    // Until series 2 moves it to /_/feedback/invites/, the section's anchor on the notes page.
    path: "/_/feedback/#fr-invites",
    title: "Invitations",
    group: "testing",
    status: "live",
    line: "The links handed to testers, and what became of each.",
    count: "invitesOpen",
  },
  {
    id: "people",
    path: "/_/people/",
    title: "People",
    group: "testing",
    status: "planned",
    line: "The notes seen by person: everything one tester said, in one place.",
    ref: "#346",
  },
  {
    id: "board",
    // Until series 2 gives it its own room, the section's anchor on the notes page.
    path: "/_/feedback/#board-h",
    title: "Board",
    group: "game",
    status: "live",
    line: "The game's shared board: every time, and Hide.",
    count: "boardWeek",
  },
  {
    id: "usage",
    path: "/_/usage/",
    title: "Usage",
    group: "reading",
    status: "soon",
    line: "How the site is used: visits and the paths through it, read from the usage rows.",
    ref: "#415",
  },
  {
    id: "lab",
    path: "/lab/",
    title: "Lab",
    group: "making",
    status: "live",
    line: "Experiments, each with a panel to tune it.",
    page: true,
  },
  {
    id: "design-system",
    path: "/ui/",
    title: "Design system",
    group: "making",
    status: "live",
    line: "strm-ui: tokens and primitives.",
    page: true,
  },
  {
    id: "docs",
    path: "/_/docs/",
    title: "Docs",
    group: "making",
    status: "soon",
    line: "The project's documents, read where the work is.",
    ref: "#486",
  },
  {
    id: "share-cards",
    path: "/_/share/",
    title: "Share cards",
    group: "making",
    status: "planned",
    line: "The rotating share cards, shown as they will be shared.",
    ref: "#434",
  },
  {
    id: "skins",
    path: "/_/skins/",
    title: "Skins",
    group: "making",
    status: "planned",
    line: "The page restyled through design tokens, side by side.",
    ref: "milestone 6",
  },
  {
    id: "releases",
    path: "/_/releases/",
    title: "Releases",
    group: "shipping",
    status: "planned",
    line: "What is on main and what is only on rebuild, and a release waiting for approval.",
    ref: "ADR 0023, #487",
  },
  {
    id: "plan",
    path: "/_/plan/",
    title: "Plan",
    group: "shipping",
    status: "planned",
    line: "The premiere countdown and Jan's queue on the board.",
    ref: "#234",
  },
]

/** An item of the rail's foot that is not a room. The live ones (theme, sign out, back to the
 *  site) the frame draws itself; these are the ones still to come. */
export interface FootItem {
  id: string
  title: string
  status: RoomStatus
  line: string
  ref: string
}

export const FOOT: readonly FootItem[] = [
  {
    id: "this-browser",
    title: "This browser",
    status: "planned",
    line: "Whether this browser is counted in the usage and the notes.",
    ref: "#495",
  },
  {
    id: "data",
    title: "Data: production / previews",
    status: "planned",
    line: "Which stage's data the rooms read: production or the previews'.",
    ref: "#441",
  },
]

/** The address of a room on a stage whose private prefix is `prefix` (`privatePrefix`). */
export function roomHref(room: Room, prefix: "" | "/_" = ""): string {
  return room.page ? `${prefix}${room.path}` : room.path
}

/** The room a pathname belongs to, ignoring a room's `#anchor`; the first room with that path. */
export function roomByPath(pathname: string): Room | undefined {
  const bare = pathname.length > 1 && !pathname.endsWith("/") ? `${pathname}/` : pathname
  return ROOMS.find((room) => room.path.split("#")[0] === bare)
}

export function roomsInGroup(id: GroupId): Room[] {
  return ROOMS.filter((room) => room.group === id)
}

/** The breadcrumb: `["Private", group?, room]`. */
export function crumbs(room: Room): string[] {
  const group = GROUPS.find((g) => g.id === room.group)
  return group ? ["Private", group.title, room.title] : ["Private", room.title]
}

const REPO_ISSUES = "https://github.com/waether-the-strm/resume/issues/"

export interface RefLink {
  text: string
  /** The issue on GitHub; null for an ADR or a milestone, which has no page of its own here. */
  url: string | null
}

/** A room's `ref` split into its parts, each linked when it is an issue. */
export function refLinks(ref: string): RefLink[] {
  return ref
    .split(/,\s*/)
    .filter(Boolean)
    .map((text) => {
      const issue = /^#(\d+)$/.exec(text)
      return { text, url: issue ? `${REPO_ISSUES}${issue[1]}` : null }
    })
}

/** The app layer of strm-ui, inlined by the build to `dist/_/app.css` (lib/app-css.ts): every
 * Worker page under /_/ links it, behind the gate. */
export const APP_CSS_PATH = "/_/app.css"
