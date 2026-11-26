import type { DailySummary } from '../api/types'
import { cx } from '../lib/cx'
import { MACROS, formatMacro, formatWithUnit, type MacroDef } from '../lib/macros'
import { Card, Link } from './ui'

/**
 * The day's totals: a hero calorie figure, then one meter per macro against
 * the active goal. Deltas come straight from the API (positive = over).
 */
export function MacroSummary({ summary }: { summary: DailySummary }) {
  const { totals, goal, deltas, goal_name } = summary
  const [calories, ...rest] = MACROS
  if (!calories) return null

  const calorieDelta = deltas?.calories ?? null

  return (
    <Card className="p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-ink-2">Day total</h2>
        {goal_name && (
          <Link to="/goals" className="truncate text-xs font-medium text-accent-ink hover:underline">
            Goal: {goal_name}
          </Link>
        )}
      </div>

      <p className="mt-2 text-5xl font-semibold tracking-tight">
        {formatMacro('calories', totals.calories)}
        <span className="ml-1.5 text-base font-medium text-ink-2">kcal</span>
      </p>
      {goal && calorieDelta !== null ? (
        <p className="mt-1 text-sm text-ink-2">
          of {formatWithUnit('calories', goal.calories)} ·{' '}
          <DeltaText def={calories} delta={calorieDelta} />
        </p>
      ) : (
        <p className="mt-1 text-sm text-ink-2">eaten</p>
      )}

      {goal && (
        <Meter def={calories} value={totals.calories} target={goal.calories} delta={calorieDelta ?? 0} className="mt-3" />
      )}

      <ul className="mt-5 space-y-4">
        {rest.map((def) => {
          const value = totals[def.key]
          const target = goal?.[def.key]
          return (
            <li key={def.key}>
              <div className="flex items-baseline justify-between text-sm">
                <span className="font-medium">{def.label}</span>
                <span className="tabular-nums">
                  <span className="font-medium">{formatMacro(def.key, value)}</span>
                  <span className="text-ink-2">
                    {target !== undefined ? ` / ${formatMacro(def.key, target)}` : ''} {def.unit}
                  </span>
                </span>
              </div>
              {target !== undefined && deltas && (
                <>
                  <Meter def={def} value={value} target={target} delta={deltas[def.key]} className="mt-1.5" />
                  <p className="mt-1 text-xs">
                    <DeltaText def={def} delta={deltas[def.key]} />
                  </p>
                </>
              )}
            </li>
          )
        })}
      </ul>

      {!goal && (
        <p className="mt-5 rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-ink-2">
          No active goal.{' '}
          <Link to="/goals" className="font-medium text-accent-ink hover:underline">
            Set one up
          </Link>{' '}
          to see how the day compares to your targets.
        </p>
      )}
    </Card>
  )
}

interface MeterProps {
  def: MacroDef
  value: number
  target: number
  delta: number
  className?: string
}

/** Fill = consumed / target. Past 100% the bar switches to the warning color. */
function Meter({ def, value, target, delta, className }: MeterProps) {
  const over = delta > 0
  let percent = target > 0 ? (value / target) * 100 : value > 0 ? 100 : 0
  percent = Math.min(100, percent)
  if (percent > 0 && percent < 2) percent = 2 // keep a sliver visible

  return (
    <div
      role="meter"
      aria-label={def.label}
      aria-valuemin={0}
      aria-valuemax={target}
      aria-valuenow={value}
      aria-valuetext={`${formatWithUnit(def.key, value)} of ${formatWithUnit(def.key, target)}`}
      className={cx('h-2 overflow-hidden rounded-full', over ? 'bg-warn-track' : 'bg-accent-track', className)}
    >
      <div
        className={cx('h-full rounded-full transition-[width] duration-300', over ? 'bg-warn' : 'bg-accent')}
        style={{ width: `${percent}%` }}
      />
    </div>
  )
}

function DeltaText({ def, delta }: { def: MacroDef; delta: number }) {
  if (delta > 0) {
    return (
      <span className="inline-flex items-center gap-1 font-medium text-warn-ink">
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
          <path d="M8 2.5l6 11H2z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M8 6.5v3M8 11.5v.01" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
        {formatWithUnit(def.key, delta)} over
      </span>
    )
  }
  if (delta === 0) return <span className="font-medium text-ink">On target</span>
  return <span className="text-ink-2">{formatWithUnit(def.key, -delta)} left</span>
}
