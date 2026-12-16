// The sky of the intro and of the cover (#236, #291): a few dozen points, the same every time.
//
// Pure data, so the intro builds it in the browser and the cover renders it on the server from
// the same maths. The generator is seeded, so the sky of a given count is always the same, and a
// narrow screen's sky is the first stars of the wide one.

export interface Star {
  /** Horizontal position, in vw. */
  x: number
  /** Vertical position, in vh. */
  y: number
  /** Diameter, in px. */
  size: number
  opacity: number
  /** Twinkle delay, in ms. */
  delay: number
  /** One star in 13 is drawn in the accent colour. */
  accent: boolean
}

/** The sky: a few dozen points, fewer on a phone. */
export const STARS = 64
export const STARS_NARROW = 34
export const NARROW_PX = 760

/** The same sequence every time, so the same sky. */
function random(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }
}

/** `count` stars from `seed`. The first n stars do not depend on the count. */
export function sky(count: number = STARS, seed: number = 7): Star[] {
  const next = random(seed)
  const stars: Star[] = []
  for (let i = 0; i < count; i++) {
    stars.push({
      x: next() * 100,
      y: next() * 92,
      size: 1.4 + next() * 2.2,
      opacity: 0.35 + next() * 0.6,
      delay: next() * 1400,
      accent: i % 13 === 0,
    })
  }
  return stars
}

/** The inline style of a star: the custom properties its stylesheet reads. */
export function starStyle(star: Star): string {
  return (
    `--x:${star.x.toFixed(2)}vw;--y:${star.y.toFixed(2)}vh;` +
    `--s:${star.size.toFixed(1)}px;--o:${star.opacity.toFixed(2)};` +
    `--d:${Math.round(star.delay)}ms`
  )
}
