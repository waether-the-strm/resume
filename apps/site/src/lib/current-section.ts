/**
 * The index of the title stop for a scroll position: the last section whose top has passed the
 * reading line, or 0 (the top of the page) before the first one. At the very end of the page
 * the last section is current, even when it is too short to reach the line.
 */
export function currentSection(tops: readonly number[], line: number, atEnd = false): number {
  if (atEnd && tops.length > 0) return tops.length
  let current = 0
  tops.forEach((top, index) => {
    if (top <= line) current = index + 1
  })
  return current
}
