import { useState, type FormEvent } from 'react'

import { useRecipeMutations, useRecipes } from '../api/hooks'
import type { Recipe, RecipeInput } from '../api/types'
import {
  Button,
  Card,
  ConfirmDelete,
  ErrorNote,
  Field,
  Modal,
  NumberInput,
  PageHeader,
  PlusIcon,
  Segmented,
  TextArea,
  TextInput,
} from '../components/ui'
import { numberToInput, parseNumber, parseNumbers, type FieldErrors } from '../lib/forms'
import { ingredientsText, isUrl, splitIngredientsInput } from '../lib/ingredients'
import { MACROS, formatMacro, formatNumber, recipePerServing, type MacroKey } from '../lib/macros'

type Editor = { kind: 'closed' } | { kind: 'new' } | { kind: 'edit'; recipe: Recipe }

export function RecipesPage() {
  const recipes = useRecipes()
  const { remove } = useRecipeMutations()
  const [editor, setEditor] = useState<Editor>({ kind: 'closed' })
  const close = () => setEditor({ kind: 'closed' })

  return (
    <>
      <PageHeader
        title="Recipes"
        subtitle="Meal-prep batches with fixed servings. Logging one copies its macros onto the entry."
        action={
          <Button variant="primary" onClick={() => setEditor({ kind: 'new' })}>
            <PlusIcon /> New recipe
          </Button>
        }
      />

      {recipes.isError && <ErrorNote error={recipes.error} />}
      {recipes.isPending && <Card className="h-32 animate-pulse" />}

      {recipes.data?.length === 0 && (
        <Card className="p-8 text-center">
          <p className="font-medium">No recipes yet</p>
          <p className="mt-1 text-sm text-ink-2">
            Add the meals you prep in bulk, then log them in a couple of taps.
          </p>
          <Button className="mt-4" variant="primary" onClick={() => setEditor({ kind: 'new' })}>
            <PlusIcon /> New recipe
          </Button>
        </Card>
      )}

      <ErrorNote error={remove.error} />

      <ul className="grid gap-4 md:grid-cols-2">
        {recipes.data?.map((recipe) => {
          const per = recipePerServing(recipe)
          const ingredients = ingredientsText(recipe)
          return (
            <li key={recipe.id}>
              <Card className="flex h-full flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold">{recipe.name}</h2>
                    <p className="text-sm text-ink-2">
                      {formatNumber(recipe.total_servings, 2)} servings · {formatMacro('calories', per.calories)} kcal each
                    </p>
                  </div>
                </div>
                {recipe.description && <p className="mt-2 text-sm">{recipe.description}</p>}

                <dl className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-surface-2 p-3 text-center">
                  {MACROS.filter((m) => m.key !== 'calories').map((def) => (
                    <div key={def.key}>
                      <dt className="text-xs text-ink-2">{def.label}</dt>
                      <dd className="font-medium tabular-nums">{formatMacro(def.key, per[def.key])} g</dd>
                    </div>
                  ))}
                </dl>

                {ingredients && (
                  <div className="mt-3 text-sm">
                    {isUrl(ingredients) ? (
                      <a
                        href={ingredients}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="break-all text-accent-ink hover:underline"
                      >
                        {ingredients}
                      </a>
                    ) : (
                      <details>
                        <summary className="cursor-pointer text-ink-2 hover:text-ink">Ingredients</summary>
                        <p className="mt-1 whitespace-pre-line">{ingredients}</p>
                      </details>
                    )}
                  </div>
                )}

                <div className="mt-auto flex justify-end gap-1 pt-4">
                  <ConfirmDelete
                    pending={remove.isPending && remove.variables === recipe.id}
                    onConfirm={() => remove.mutate(recipe.id)}
                  />
                  <Button size="sm" onClick={() => setEditor({ kind: 'edit', recipe })}>
                    Edit
                  </Button>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>

      <Modal
        open={editor.kind !== 'closed'}
        onClose={close}
        title={editor.kind === 'edit' ? 'Edit recipe' : 'New recipe'}
      >
        {editor.kind !== 'closed' && (
          <RecipeForm recipe={editor.kind === 'edit' ? editor.recipe : undefined} onDone={close} />
        )}
      </Modal>
    </>
  )
}

type Basis = 'serving' | 'batch'
type FormKey = MacroKey | 'name' | 'total_servings'

const BASES = [
  { value: 'serving', label: 'Per serving' },
  { value: 'batch', label: 'Whole batch' },
] as const

const macroRules = Object.fromEntries(MACROS.map((m) => [m.key, { min: 0 }])) as Record<
  MacroKey,
  { min: number }
>

function RecipeForm({ recipe, onDone }: { recipe?: Recipe; onDone: () => void }) {
  const { create, update } = useRecipeMutations()
  const mutation = recipe ? update : create

  const [name, setName] = useState(recipe?.name ?? '')
  const [description, setDescription] = useState(recipe?.description ?? '')
  const [servings, setServings] = useState(numberToInput(recipe?.total_servings))
  const [basis, setBasis] = useState<Basis>('serving')
  const [macros, setMacros] = useState<Record<MacroKey, string>>(() =>
    Object.fromEntries(
      MACROS.map((m) => [m.key, numberToInput(recipe ? recipePerServing(recipe)[m.key] : undefined)]),
    ) as Record<MacroKey, string>,
  )
  const [ingredients, setIngredients] = useState(recipe ? ingredientsText(recipe) : '')
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  const servingsValue = parseNumber(servings)
  const validServings = servingsValue !== null && servingsValue > 0 ? servingsValue : null

  /** Switch between per-serving and whole-batch entry, converting what's typed. */
  function changeBasis(next: Basis) {
    if (next === basis) return
    if (validServings) {
      const factor = next === 'batch' ? validServings : 1 / validServings
      setMacros((current) => {
        const converted = { ...current }
        for (const def of MACROS) {
          const value = parseNumber(current[def.key])
          if (value !== null) converted[def.key] = numberToInput(value * factor)
        }
        return converted
      })
    }
    setBasis(next)
  }

  const parsedMacros = parseNumbers(macros, macroRules)
  const perServingPreview =
    basis === 'batch' && parsedMacros.ok && validServings ? parsedMacros.numbers.calories / validServings : null

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const nextErrors: FieldErrors<FormKey> = {}
    if (!name.trim()) nextErrors.name = 'Required'
    if (!validServings) nextErrors.total_servings = 'Must be more than 0'
    if (!parsedMacros.ok) Object.assign(nextErrors, parsedMacros.errors)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length || !parsedMacros.ok || !validServings) return

    const divisor = basis === 'batch' ? validServings : 1
    const per = (key: MacroKey) => Math.round((parsedMacros.numbers[key] / divisor) * 100) / 100

    const body: RecipeInput = {
      name: name.trim(),
      description: description.trim() || null,
      total_servings: validServings,
      cal_per_serving: per('calories'),
      protein_per_serving: per('protein'),
      carbs_per_serving: per('carbs'),
      fat_per_serving: per('fat'),
      fiber_per_serving: per('fiber'),
      ...splitIngredientsInput(ingredients),
    }

    if (recipe) update.mutate({ id: recipe.id, body }, { onSuccess: onDone })
    else create.mutate(body, { onSuccess: onDone })
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <Field label="Name" error={errors.name}>
        {(a11y) => (
          <TextInput {...a11y} value={name} onChange={(e) => setName(e.target.value)} maxLength={200} placeholder="e.g. Chicken rice bowl" />
        )}
      </Field>

      <Field label="Description" hint="Optional">
        {(a11y) => <TextInput {...a11y} value={description} onChange={(e) => setDescription(e.target.value)} />}
      </Field>

      <Field label="Total servings" error={errors.total_servings} hint="How many equal portions the batch makes">
        {(a11y) => (
          <div className="w-32">
            <NumberInput {...a11y} value={servings} onChange={(e) => setServings(e.target.value)} />
          </div>
        )}
      </Field>

      <fieldset>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="text-sm font-medium">Macros</legend>
          <div className="w-56">
            <Segmented label="Macros are entered" value={basis} options={BASES} onChange={changeBasis} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {MACROS.map((def) => (
            <Field key={def.key} label={`${def.label} (${def.unit})`} error={errors[def.key]}>
              {(a11y) => (
                <NumberInput
                  {...a11y}
                  value={macros[def.key]}
                  onChange={(e) => setMacros((m) => ({ ...m, [def.key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink-2">
          {basis === 'batch'
            ? perServingPreview !== null
              ? `Saved per serving: ${formatNumber(perServingPreview, 0)} kcal each (totals ÷ ${formatNumber(validServings ?? 0, 2)}).`
              : 'Enter totals for the whole batch; they are divided by the servings when saved.'
            : 'Values for one serving.'}
        </p>
      </fieldset>

      <Field
        label="Ingredients"
        hint="Paste an ingredient list or a recipe URL. Stored as-is for the upcoming AI macro calculator."
      >
        {(a11y) => (
          <TextArea
            {...a11y}
            value={ingredients}
            onChange={(e) => setIngredients(e.target.value)}
            rows={5}
            placeholder={'600 g chicken breast\n300 g basmati rice\n1 tbsp olive oil\n\n— or —\n\nhttps://…'}
          />
        )}
      </Field>

      <ErrorNote error={mutation.error} />

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : recipe ? 'Save' : 'Create recipe'}
        </Button>
      </div>
    </form>
  )
}
