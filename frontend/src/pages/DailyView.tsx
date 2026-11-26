import { useState } from 'react'

import { useSummary } from '../api/hooks'
import type { MealLog, MealType } from '../api/types'
import { Chevron, DatePicker } from '../components/DatePicker'
import { MacroSummary } from '../components/MacroSummary'
import { MealEntryForm } from '../components/MealEntryForm'
import { Button, Card, ErrorNote, Modal, PlusIcon } from '../components/ui'
import { cx } from '../lib/cx'
import { addDays, formatLongDate, formatTime, mealTypeForTime, relativeDayLabel, todayISO } from '../lib/dates'
import { MEAL_TYPES, formatMacro, formatServings, sumMacros } from '../lib/macros'
import { dayHref, navigate } from '../router'

type Editor = { kind: 'closed' } | { kind: 'add'; mealType: MealType } | { kind: 'edit'; entry: MealLog }

export function DailyView({ date }: { date: string }) {
  const summary = useSummary(date)
  const [editor, setEditor] = useState<Editor>({ kind: 'closed' })
  const today = todayISO()
  const relative = relativeDayLabel(date, today)
  const goTo = (iso: string) => navigate(dayHref(iso))
  const closeEditor = () => setEditor({ kind: 'closed' })

  // While another day loads, keep the previous one on screen, dimmed.
  const stale = !!summary.data && summary.data.date !== date
  const meals = summary.data?.meals ?? []

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" aria-label="Previous day" onClick={() => goTo(addDays(date, -1))}>
            <Chevron direction="left" />
          </Button>
          <DatePicker value={date} onChange={goTo}>
            <span>
              <span className="block text-xs font-medium text-ink-2">{relative ?? ' '}</span>
              <span className="block text-xl font-semibold tracking-tight sm:text-2xl">{formatLongDate(date)}</span>
            </span>
          </DatePicker>
          <Button variant="ghost" size="sm" aria-label="Next day" onClick={() => goTo(addDays(date, 1))}>
            <Chevron direction="right" />
          </Button>
        </div>
        <div className="flex items-center gap-2">
          {date !== today && (
            <Button size="sm" onClick={() => goTo(today)}>
              Today
            </Button>
          )}
          <Button variant="primary" onClick={() => setEditor({ kind: 'add', mealType: mealTypeForTime() })}>
            <PlusIcon /> Log food
          </Button>
        </div>
      </div>

      {summary.isError && !summary.data ? (
        <Card className="p-5">
          <ErrorNote error={summary.error} />
          <Button className="mt-3" size="sm" onClick={() => summary.refetch()}>
            Try again
          </Button>
        </Card>
      ) : (
        <div
          className={cx(
            'grid items-start gap-6 transition-opacity lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]',
            stale && 'opacity-60',
          )}
        >
          <div className="lg:sticky lg:top-20">
            {summary.data ? (
              <MacroSummary summary={summary.data} />
            ) : (
              <Card className="h-72 animate-pulse p-5" />
            )}
          </div>

          <div className="space-y-4" aria-busy={summary.isFetching}>
            {MEAL_TYPES.map(({ value, label }) => (
              <MealSection
                key={value}
                label={label}
                entries={meals.filter((m) => m.meal_type === value)}
                loading={!summary.data}
                onAdd={() => setEditor({ kind: 'add', mealType: value })}
                onEdit={(entry) => setEditor({ kind: 'edit', entry })}
              />
            ))}
          </div>
        </div>
      )}

      <Modal
        open={editor.kind !== 'closed'}
        onClose={closeEditor}
        title={editor.kind === 'edit' ? 'Edit entry' : 'Log food'}
      >
        {editor.kind === 'add' && (
          <MealEntryForm date={date} defaultMealType={editor.mealType} onDone={closeEditor} />
        )}
        {editor.kind === 'edit' && (
          <MealEntryForm
            date={date}
            defaultMealType={editor.entry.meal_type}
            entry={editor.entry}
            onDone={closeEditor}
          />
        )}
      </Modal>
    </>
  )
}

interface MealSectionProps {
  label: string
  entries: MealLog[]
  loading: boolean
  onAdd: () => void
  onEdit: (entry: MealLog) => void
}

function MealSection({ label, entries, loading, onAdd, onEdit }: MealSectionProps) {
  const subtotal = sumMacros(entries)

  return (
    <Card>
      <header className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
        <h2 className="font-semibold">
          {label}
          {entries.length > 0 && (
            <span className="ml-2 text-sm font-normal text-ink-2 tabular-nums">
              {formatMacro('calories', subtotal.calories)} kcal
            </span>
          )}
        </h2>
        <Button size="sm" variant="ghost" onClick={onAdd} aria-label={`Add to ${label}`}>
          <PlusIcon /> Add
        </Button>
      </header>

      {loading ? (
        <div className="mx-5 mb-4 h-10 animate-pulse rounded-lg bg-surface-2" />
      ) : entries.length === 0 ? (
        <p className="px-5 pb-4 text-sm text-ink-2">Nothing logged.</p>
      ) : (
        <ul className="px-2 pb-2">
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onEdit(entry)}
                className="flex w-full items-center justify-between gap-4 rounded-xl px-3 py-2.5 text-left hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{entry.name}</span>
                  <span className="block text-xs text-ink-2">
                    {formatServings(entry.servings)} · {formatTime(entry.time)}
                    {entry.recipe_id != null && ' · recipe'}
                  </span>
                </span>
                <span className="shrink-0 text-right tabular-nums">
                  <span className="block font-medium">{formatMacro('calories', entry.calories)} kcal</span>
                  <span className="block text-xs text-ink-2">
                    P {formatMacro('protein', entry.protein)} · C {formatMacro('carbs', entry.carbs)} · F{' '}
                    {formatMacro('fat', entry.fat)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
