// The icons of the private part (#496): one small line drawing per room, the same wherever that
// room is named (the rail, the Overview's tiles and rows), and a few for the rail's controls.
// Less is more: a group heading has none, a room has one, a control has one only where it saves
// reading. 16×16, a 1.25 stroke in the text's colour, decorative (`aria-hidden`): the room's
// name is always written beside it. Pure strings, so both renderers draw the same marks.

const PATHS = {
  overview: `<rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="9" y="2.5" width="4.5" height="4.5" rx="1"/><rect x="2.5" y="9" width="4.5" height="4.5" rx="1"/><rect x="9" y="9" width="4.5" height="4.5" rx="1"/>`,
  notes: `<path d="M2.5 3.5h11v7.5h-6L4.5 13.5V11h-2z"/><path d="M5 6.25h6M5 8.5h4"/>`,
  invitations: `<rect x="2" y="3.5" width="12" height="9" rx="1"/><path d="m2.5 4.5 5.5 4.5 5.5-4.5"/>`,
  people: `<circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5c.8-2.6 2.7-4 5-4s4.2 1.4 5 4"/>`,
  board: `<path d="M1.5 13.5h13M3 13.5V9.5h3.25v4M6.25 13.5V6h3.5v7.5M9.75 13.5V8h3.25v5.5"/>`,
  usage: `<path d="M2 13.5h12M3 11l3-3.5 2.5 2L13 4"/>`,
  lab: `<path d="M6 2h4M6.5 2v4.2l-3.4 6.4a1 1 0 0 0 .9 1.4h8a1 1 0 0 0 .9-1.4L9.5 6.2V2M4.6 10h6.8"/>`,
  "design-system": `<path d="M8 2 2 5l6 3 6-3zM2 8l6 3 6-3M2 11l6 3 6-3"/>`,
  docs: `<path d="M4 2h5.5L12 4.5V14H4zM9.5 2v2.5H12M6 8h4M6 10.5h4"/>`,
  "share-cards": `<rect x="2" y="3.5" width="12" height="9" rx="1"/><path d="m4.5 10.5 2.5-2.5 2 2 2.5-3"/>`,
  skins: `<path d="M8 2a6 6 0 1 0 0 12c.9 0 1.3-.6 1-1.4-.3-.9.3-1.6 1.2-1.6H12a2 2 0 0 0 2-2A6 6 0 0 0 8 2z"/><circle cx="5" cy="7.5" r=".5"/><circle cx="8" cy="5" r=".5"/><circle cx="11" cy="7.5" r=".5"/>`,
  releases: `<path d="M2.5 2.5h5l6 6-5 5-6-6z"/><circle cx="5.5" cy="5.5" r=".75"/>`,
  plan: `<rect x="2" y="3" width="12" height="11" rx="1"/><path d="M2 6.5h12M5 1.5v3M11 1.5v3"/>`,
  "this-browser": `<rect x="2" y="2.5" width="12" height="8.5" rx="1"/><path d="M6 13.5h4M8 11v2.5"/>`,
  data: `<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8c0 1.1 2.2 2 5 2s5-.9 5-2"/>`,
  sun: `<circle cx="8" cy="8" r="2.75"/><path d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1"/>`,
  moon: `<path d="M13.5 9.75A5.75 5.75 0 0 1 6.25 2.5a5.75 5.75 0 1 0 7.25 7.25z"/>`,
  "sign-out": `<path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3M10 5l3 3-3 3M13 8H6"/>`,
  settings: `<path d="M2.5 4.5h6M12 4.5h1.5M2.5 11.5H4M7.5 11.5h6"/><circle cx="10.25" cy="4.5" r="1.75"/><circle cx="5.75" cy="11.5" r="1.75"/>`,
  chevron: `<path d="m4.5 6.5 3.5 3.5 3.5-3.5"/>`,
  back: `<path d="M13 8H3M7 4 3 8l4 4"/>`,
  menu: `<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>`,
  close: `<path d="m4 4 8 8M12 4l-8 8"/>`,
} as const

export type IconName = keyof typeof PATHS

export function isIconName(name: string): name is IconName {
  return Object.hasOwn(PATHS, name)
}

/** The icon as inline SVG, decorative. `cls` is the class its place gives it. */
export function icon(name: IconName, cls = "pf-ico"): string {
  return `<svg class="${cls}" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`
}

/** A room's or a foot item's icon, by its id; "" for an id with none. */
export function roomIcon(id: string, cls?: string): string {
  return isIconName(id) ? icon(id, cls) : ""
}
