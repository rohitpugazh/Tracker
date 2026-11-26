import { useEffect, useRef, useState, type ReactNode } from 'react'

import { useDayTotals } from '../api/hooks'
import { cx } from '../lib/cx'
import {
  WEEKDAY_INITIALS,
  formatLongDate,
  formatMonthYear,
  monthGrid,
  parseISODate,
  todayISO,
} from '../lib/dates'
import { formatNumber } from '../lib/macros'

interface DatePickerProps {
  value: string
  onChange: (iso: string) => void
  /** Contents of the button that opens the calendar. */
  children: ReactNode
}

/**
 * A button that opens a month calendar. Days with logged meals get a dot, so
 * past history is easy to find; any day (past or future) can be picked.
 */
export function DatePicker({ value, onChange, children }: DatePickerProps) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="group flex items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
      >
        {children}
        <svg viewBox="0 0 20 20" className="size-4 shrink-0 text-ink-2 group-hover:text-ink" aria-hidden="true">
          <rect x="3" y="4.5" width="14" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.5" />
          <path d="M3 8.5h14M7 3v3M13 3v3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <CalendarPanel
          // Re-mount on each open so the panel starts at the selected month.
          key={value}
          selected={value}
          onSelect={(iso) => {
            onChange(iso)
            setOpen(false)
          }}
        />
      )}
    </div>
  )
}

function CalendarPanel({ selected, onSelect }: { selected: string; onSelect: (iso: string) => void }) {
  const initial = parseISODate(selected)
  const [view, setView] = useState({ year: initial.getFullYear(), month: initial.getMonth() })
  const weeks = monthGrid(view.year, view.month)
  const gridStart = weeks[0]?.[0] ?? selected
  const gridEnd = weeks[weeks.length - 1]?.[6] ?? selected
  const { data } = useDayTotals(gridStart, gridEnd)
  const logged = new Map((data ?? []).map((d) => [d.date, d]))
  const today = todayISO()

  const shiftMonth = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1)
      return { year: d.getFullYear(), month: d.getMonth() }
    })

  return (
    <div
      role="dialog"
      aria-label="Choose a date"
      className="absolute top-full left-0 z-20 mt-2 w-[19rem] rounded-2xl bg-surface p-3 shadow-xl ring-1 ring-line"
    >
      <div className="mb-2 flex items-center justify-between">
        <MonthButton direction="previous" onClick={() => shiftMonth(-1)} />
        <p className="text-sm font-semibold" aria-live="polite">
          {formatMonthYear(view.year, view.month)}
        </p>
        <MonthButton direction="next" onClick={() => shiftMonth(1)} />
      </div>

      <table className="w-full table-fixed border-collapse text-center text-sm">
        <thead>
          <tr>
            {WEEKDAY_INITIALS.map((d, i) => (
              <th key={i} scope="col" className="pb-1 text-xs font-medium text-ink-2">
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((iso) => {
                const date = parseISODate(iso)
                const inMonth = date.getMonth() === view.month
                const isSelected = iso === selected
                const isToday = iso === today
                const day = logged.get(iso)
                const label = [
                  formatLongDate(iso),
                  day ? `${day.entries} logged, ${formatNumber(day.calories, 0)} kcal` : null,
                ]
                  .filter(Boolean)
                  .join(', ')
                return (
                  <td key={iso} className="p-0.5">
                    <button
                      type="button"
                      onClick={() => onSelect(iso)}
                      aria-label={label}
                      aria-pressed={isSelected}
                      title={day ? `${formatNumber(day.calories, 0)} kcal` : undefined}
                      className={cx(
                        'relative mx-auto flex size-9 items-center justify-center rounded-full tabular-nums transition-colors',
                        'focus-visible:outline-2 focus-visible:outline-accent',
                        isSelected
                          ? 'bg-primary font-semibold text-white'
                          : cx('hover:bg-surface-2', inMonth ? 'text-ink' : 'text-ink-2/60'),
                        isToday && !isSelected && 'font-semibold ring-1 ring-accent ring-inset',
                      )}
                    >
                      {date.getDate()}
                      {day && (
                        <span
                          aria-hidden="true"
                          className={cx(
                            'absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full',
                            isSelected ? 'bg-white' : 'bg-accent',
                          )}
                        />
                      )}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-xs text-ink-2">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" /> Meals logged
        </span>
        <button
          type="button"
          onClick={() => onSelect(today)}
          className="rounded-md px-2 py-1 font-medium text-accent-ink hover:bg-surface-2"
        >
          Today
        </button>
      </div>
    </div>
  )
}

function MonthButton({ direction, onClick }: { direction: 'previous' | 'next'; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${direction === 'previous' ? 'Previous' : 'Next'} month`}
      className="rounded-lg p-2 text-ink-2 hover:bg-surface-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
    >
      <Chevron direction={direction === 'previous' ? 'left' : 'right'} />
    </button>
  )
}

export function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 20 20" className="size-4" aria-hidden="true">
      <path
        d={direction === 'left' ? 'M12.5 4.5L7 10l5.5 5.5' : 'M7.5 4.5L13 10l-5.5 5.5'}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
