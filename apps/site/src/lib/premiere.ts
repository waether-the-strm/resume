// The premiere (#291, #234): the day the cover gives way to the story.

/** Monday 11 January 2027, as a calendar date. */
export const PREMIERE = "2027-01-11"

const DAY_MS = 86_400_000

/**
 * Whole calendar days from `now`, on the visitor's local calendar, to the premiere date: never
 * below 0 (the day itself and every day after it give 0). Calendar days, not 24-hour spans, so
 * 23:59 the evening before is 1, and a clock change in between does not move the count: both
 * dates are taken as UTC midnights, which are always 24 hours apart.
 */
export function daysUntil(now: Date, premiere: string = PREMIERE): number {
  const [year, month, day] = premiere.split("-").map(Number)
  if (!year || !month || !day) throw new Error(`Not a date (YYYY-MM-DD): "${premiere}"`)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const target = Date.UTC(year, month - 1, day)
  return Math.max(0, Math.round((target - today) / DAY_MS))
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]

/**
 * "Monday 11 January 2027", written out by hand so it does not depend on the ICU version of the
 * build (some put a comma after the weekday).
 */
export function writtenDate(date: string = PREMIERE): string {
  const [year, month, day] = date.split("-").map(Number)
  if (!year || !month || !day) throw new Error(`Not a date (YYYY-MM-DD): "${date}"`)
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()]
  return `${weekday} ${day} ${MONTHS[month - 1]} ${year}`
}
