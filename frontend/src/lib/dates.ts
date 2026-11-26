// Dates are passed around as local "YYYY-MM-DD" strings, never as UTC
// timestamps: Date.toISOString() would shift late-evening meals to the next
// day for anyone west of Greenwich.

import type { MealType } from '../api/types'

const pad = (n: number) => String(n).padStart(2, '0')

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Parse "YYYY-MM-DD" as local midnight. */
export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1)
}

export function isValidISODate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  return toISODate(parseISODate(value)) === value // rejects 2026-02-31
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now)
}

export function addDays(iso: string, days: number): string {
  const d = parseISODate(iso)
  d.setDate(d.getDate() + days)
  return toISODate(d)
}

/** Current local time as "HH:MM" -- the format <input type="time"> uses. */
export function nowHHMM(now: Date = new Date()): string {
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`
}

/** "15:00:39.908" -> "15:00" */
export function toHHMM(time: string): string {
  return time.slice(0, 5)
}

export function formatTime(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const d = new Date(2000, 0, 1, h ?? 0, m ?? 0)
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function formatLongDate(iso: string): string {
  return parseISODate(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: parseISODate(iso).getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  })
}

export function formatMonthYear(year: number, month: number): string {
  return new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export function relativeDayLabel(iso: string, today: string = todayISO()): string | null {
  if (iso === today) return 'Today'
  if (iso === addDays(today, -1)) return 'Yesterday'
  if (iso === addDays(today, 1)) return 'Tomorrow'
  return null
}

/**
 * The 6-week (42-day) grid shown for a month, Sunday first, including the
 * trailing days of the previous month and leading days of the next. A fixed
 * six rows keeps the calendar from changing height between months.
 */
export function monthGrid(year: number, month: number): string[][] {
  const first = new Date(year, month, 1)
  const start = new Date(year, month, 1 - first.getDay())
  const weeks: string[][] = []
  for (let w = 0; w < 6; w++) {
    const week: string[] = []
    for (let d = 0; d < 7; d++) {
      week.push(toISODate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + d)))
    }
    weeks.push(week)
  }
  return weeks
}

export const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const

/** A sensible default meal slot for the current time of day. */
export function mealTypeForTime(now: Date = new Date()): MealType {
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (minutes < 4 * 60) return 'snacks' // after-midnight eating
  if (minutes < 10 * 60 + 30) return 'breakfast'
  if (minutes < 15 * 60) return 'lunch'
  if (minutes < 21 * 60) return 'dinner'
  return 'snacks'
}
