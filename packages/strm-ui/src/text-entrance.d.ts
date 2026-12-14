export interface EntranceTimers {
  setTimeout(callback: () => void, ms: number): unknown
  clearTimeout(id: unknown): void
}

export interface EntranceOptions {
  /** `split-flap` (the default) or `rise`. */
  kind?: "split-flap" | "rise"
  /** Override the reader's motion preference (tests). Default: `reducedMotion()`. */
  reduced?: boolean
  /** Source of random numbers in [0, 1) (tests). */
  random?: () => number
  /** Time source (tests). */
  timers?: EntranceTimers
  /** Called once when the entrance ends on its own (not when cancelled). */
  onDone?: () => void
}

export interface Entrance {
  /** Lands on the final text at once. Safe to call after the entrance ended. */
  cancel(): void
  readonly running: boolean
}

export const TIMING: {
  readonly flap: {
    readonly stagger: number
    readonly flipsMin: number
    readonly flipsMax: number
    readonly step: number
    readonly flap: number
  }
}
export const GLYPHS: string
export function reducedMotion(doc?: Document): boolean
export function enter(element: HTMLElement, text: string, options?: EntranceOptions): Entrance
