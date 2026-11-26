import { useState, type FormEvent } from 'react'

import { useMealLogMutations, useRecipes } from '../api/hooks'
import type { Macros, MealLog, MealType } from '../api/types'
import { cx } from '../lib/cx'
import { isValidISODate, nowHHMM, toHHMM } from '../lib/dates'
import { numberToInput, parseNumber, parseNumbers, type FieldErrors } from '../lib/forms'
import {
  MACROS,
  MEAL_TYPES,
  formatMacro,
  formatNumber,
  formatServings,
  recipePerServing,
  scaleMacros,
  type MacroKey,
} from '../lib/macros'
import { inputClass } from '../lib/styles'
import { Button, ConfirmDelete, ErrorNote, Field, Link, NumberInput, Segmented, TextInput } from './ui'

type Mode = 'recipe' | 'manual'
type ErrorKey = MacroKey | 'name' | 'servings' | 'recipe' | 'date' | 'time'

const MODES = [
  { value: 'recipe', label: 'From recipe' },
  { value: 'manual', label: 'Manual' },
] as const

const SERVING_PRESETS = [0.5, 1, 1.5, 2]

interface MealEntryFormProps {
  /** Day being viewed; new entries default to it. */
  date: string
  defaultMealType: MealType
  /** Present when editing an existing entry. */
  entry?: MealLog
  onDone: () => void
}

export function MealEntryForm({ date, defaultMealType, entry, onDone }: MealEntryFormProps) {
  const recipesQuery = useRecipes()
  const recipes = recipesQuery.data ?? []
  const { create, update, remove } = useMealLogMutations()

  // When editing, show the entry's per-serving snapshot so that changing the
  // quantity scales everything, exactly like it does for a new entry.
  const perServingSnapshot = entry ? scaleMacros(entry, 1 / entry.servings) : null

  const [mode, setMode] = useState<Mode>('recipe')
  const [recipeId, setRecipeId] = useState('')
  const [name, setName] = useState(entry?.name ?? '')
  const [servings, setServings] = useState(numberToInput(entry?.servings ?? 1))
  const [mealType, setMealType] = useState<MealType>(entry?.meal_type ?? defaultMealType)
  const [day, setDay] = useState(entry?.date ?? date)
  const [time, setTime] = useState(entry ? toHHMM(entry.time) : nowHHMM())
  const [macroInputs, setMacroInputs] = useState<Record<MacroKey, string>>(() => ({
    calories: numberToInput(perServingSnapshot?.calories),
    protein: numberToInput(perServingSnapshot?.protein),
    carbs: numberToInput(perServingSnapshot?.carbs),
    fat: numberToInput(perServingSnapshot?.fat),
    fiber: numberToInput(perServingSnapshot?.fiber),
  }))
  const [errors, setErrors] = useState<FieldErrors<ErrorKey>>({})

  const usesRecipe = !entry && mode === 'recipe'
  const selectedRecipe = recipes.find((r) => String(r.id) === recipeId)
  const servingsValue = parseNumber(servings)
  const linkedRecipe = entry?.recipe_id != null ? recipes.find((r) => r.id === entry.recipe_id) : undefined

  // Per-serving macros for the live preview (null until they're all valid).
  let perServing: Macros | null = null
  if (usesRecipe) {
    perServing = selectedRecipe ? recipePerServing(selectedRecipe) : null
  } else {
    const parsed = parseNumbers(macroInputs, macroRules)
    perServing = parsed.ok ? parsed.numbers : null
  }
  const preview = perServing && servingsValue && servingsValue > 0 ? scaleMacros(perServing, servingsValue) : null

  const mutation = entry ? update : create
  const busy = mutation.isPending || remove.isPending

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: FieldErrors<ErrorKey> = {}

    if (servingsValue === null || servingsValue <= 0) nextErrors.servings = 'Must be more than 0'
    if (!isValidISODate(day)) nextErrors.date = 'Pick a date'
    if (!/^\d{2}:\d{2}/.test(time)) nextErrors.time = 'Pick a time'

    let macros: Macros | null = null
    if (usesRecipe) {
      if (!selectedRecipe) nextErrors.recipe = 'Choose a recipe'
    } else {
      if (!name.trim()) nextErrors.name = 'Required'
      const parsed = parseNumbers(macroInputs, macroRules)
      if (parsed.ok) macros = parsed.numbers
      else Object.assign(nextErrors, parsed.errors)
    }

    setErrors(nextErrors)
    if (Object.keys(nextErrors).length || servingsValue === null) return

    const base = { date: day, time, meal_type: mealType, servings: servingsValue }
    const done = { onSuccess: onDone }

    if (entry && macros) {
      update.mutate({ id: entry.id, body: { ...base, name: name.trim(), ...scaleMacros(macros, servingsValue) } }, done)
    } else if (usesRecipe && selectedRecipe) {
      create.mutate({ ...base, recipe_id: selectedRecipe.id }, done)
    } else if (macros) {
      // Manual entries: per-serving values × quantity = what gets stored.
      create.mutate({ ...base, name: name.trim(), ...scaleMacros(macros, servingsValue) }, done)
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {!entry && <Segmented label="Entry mode" value={mode} options={MODES} onChange={setMode} />}

      {entry?.recipe_id != null && (
        <p className="rounded-lg bg-surface-2 px-3 py-2 text-xs text-ink-2">
          Logged from {linkedRecipe ? <strong className="font-medium text-ink">{linkedRecipe.name}</strong> : 'a recipe'}.
          These macros are this entry's own copy, so editing the recipe never changes past days.
        </p>
      )}

      {usesRecipe ? (
        <Field label="Recipe" error={errors.recipe}>
          {(a11y) =>
            recipesQuery.isSuccess && recipes.length === 0 ? (
              <p className="rounded-lg bg-surface-2 px-3 py-2.5 text-sm text-ink-2">
                No recipes yet.{' '}
                <Link to="/recipes" className="font-medium text-accent-ink hover:underline">
                  Create one
                </Link>{' '}
                or{' '}
                <button type="button" className="font-medium text-accent-ink hover:underline" onClick={() => setMode('manual')}>
                  enter this meal manually
                </button>
                .
              </p>
            ) : (
              <select
                {...a11y}
                value={recipeId}
                onChange={(e) => setRecipeId(e.target.value)}
                className={cx(inputClass, 'appearance-auto')}
                disabled={recipesQuery.isPending}
              >
                <option value="">{recipesQuery.isPending ? 'Loading recipes…' : 'Choose a recipe…'}</option>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} · {formatNumber(r.cal_per_serving, 0)} kcal/serving
                  </option>
                ))}
              </select>
            )
          }
        </Field>
      ) : (
        <>
          <Field label="Name" error={errors.name}>
            {(a11y) => (
              <TextInput {...a11y} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Greek yogurt" maxLength={200} />
            )}
          </Field>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Per serving</legend>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {MACROS.map((def) => (
                <Field key={def.key} label={`${def.label} (${def.unit})`} error={errors[def.key]}>
                  {(a11y) => (
                    <NumberInput
                      {...a11y}
                      value={macroInputs[def.key]}
                      onChange={(e) => setMacroInputs((m) => ({ ...m, [def.key]: e.target.value }))}
                    />
                  )}
                </Field>
              ))}
            </div>
          </fieldset>
        </>
      )}

      <Field
        label={usesRecipe ? 'Servings eaten' : 'Quantity (servings)'}
        error={errors.servings}
        hint={usesRecipe && selectedRecipe ? `This recipe makes ${formatNumber(selectedRecipe.total_servings, 2)} servings` : undefined}
      >
        {(a11y) => (
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-24 shrink-0">
              <NumberInput {...a11y} value={servings} onChange={(e) => setServings(e.target.value)} />
            </div>
            <div className="flex gap-1">
              {SERVING_PRESETS.map((preset) => (
                <Button
                  key={preset}
                  size="sm"
                  variant={servingsValue === preset ? 'primary' : 'secondary'}
                  className="h-[38px] min-w-11"
                  onClick={() => setServings(String(preset))}
                  aria-label={formatServings(preset)}
                >
                  {formatNumber(preset, 1)}
                </Button>
              ))}
            </div>
          </div>
        )}
      </Field>

      <div>
        <p className="mb-1 text-sm font-medium">Meal</p>
        <Segmented label="Meal" value={mealType} options={MEAL_TYPES} onChange={setMealType} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date" error={errors.date}>
          {(a11y) => <TextInput {...a11y} type="date" value={day} onChange={(e) => setDay(e.target.value)} />}
        </Field>
        <Field label="Time" error={errors.time}>
          {(a11y) => <TextInput {...a11y} type="time" value={time} onChange={(e) => setTime(e.target.value)} />}
        </Field>
      </div>

      <div className="rounded-xl bg-surface-2 px-4 py-3" aria-live="polite">
        <p className="text-xs font-medium text-ink-2">This entry</p>
        {preview ? (
          <p className="mt-1 text-sm tabular-nums">
            <strong className="text-base font-semibold">{formatMacro('calories', preview.calories)} kcal</strong>
            <span className="text-ink-2">
              {' · '}
              {formatMacro('protein', preview.protein)} g protein · {formatMacro('carbs', preview.carbs)} g carbs ·{' '}
              {formatMacro('fat', preview.fat)} g fat · {formatMacro('fiber', preview.fiber)} g fiber
            </span>
          </p>
        ) : (
          <p className="mt-1 text-sm text-ink-2">
            {usesRecipe ? 'Choose a recipe to see the totals.' : 'Fill in the macros to see the totals.'}
          </p>
        )}
      </div>

      <ErrorNote error={mutation.error ?? remove.error} />

      <div className="flex items-center justify-between gap-2 pt-1">
        <div>
          {entry && (
            <ConfirmDelete
              size="md"
              pending={remove.isPending}
              onConfirm={() => remove.mutate(entry.id, { onSuccess: onDone })}
            />
          )}
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {mutation.isPending ? 'Saving…' : entry ? 'Save' : 'Add to log'}
          </Button>
        </div>
      </div>
    </form>
  )
}

const macroRules: Record<MacroKey, { min: number }> = {
  calories: { min: 0 },
  protein: { min: 0 },
  carbs: { min: 0 },
  fat: { min: 0 },
  fiber: { min: 0 },
}
