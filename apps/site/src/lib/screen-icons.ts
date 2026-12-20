// The device marks (#358): drawn once, for the panel's notes (worker/feedback-page/codes.ts) and
// the game's two boards (scripts/game/standings.ts), so a phone is the same phone everywhere.
// Paths on a 16 by 16 grid, stroked with `currentColor`.

export const DEVICE_PATHS = {
  phone: '<rect x="5" y="1.5" width="6" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>',
  tablet: '<rect x="3" y="1.5" width="10" height="13" rx="1.5"/><path d="M7.25 12.25h1.5"/>',
  desktop: '<rect x="1.5" y="2.5" width="13" height="8.5" rx="1"/><path d="M5.5 14h5M8 11v3"/>',
} as const

export type Device = keyof typeof DEVICE_PATHS

/** The opening tag every mark shares, without its class and its label. */
export const DEVICE_SVG =
  'viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"'
