import { useState, type FormEvent } from 'react'

import { useGoalProfileMutations, useGoalProfiles } from '../api/hooks'
import type { GoalProfile, GoalProfileInput } from '../api/types'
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
  TextInput,
} from '../components/ui'
import { numberToInput, parseNumber, parseNumbers, type FieldErrors } from '../lib/forms'
import { MACROS, caloriesFromMacros, formatMacro, formatNumber, goalTargets, type MacroKey } from '../lib/macros'

type Editor = { kind: 'closed' } | { kind: 'new' } | { kind: 'edit'; profile: GoalProfile }

export function GoalsPage() {
  const profiles = useGoalProfiles()
  const { remove, activate } = useGoalProfileMutations()
  const [editor, setEditor] = useState<Editor>({ kind: 'closed' })
  const close = () => setEditor({ kind: 'closed' })
  const hasActive = profiles.data?.some((p) => p.is_active) ?? false

  return (
    <>
      <PageHeader
        title="Goal profiles"
        subtitle="Daily targets. The active profile drives the deltas on the day view."
        action={
          <Button variant="primary" onClick={() => setEditor({ kind: 'new' })}>
            <PlusIcon /> New profile
          </Button>
        }
      />

      {profiles.isError && <ErrorNote error={profiles.error} />}
      {profiles.isPending && <Card className="h-32 animate-pulse" />}

      {profiles.data?.length === 0 && (
        <Card className="p-8 text-center">
          <p className="font-medium">No goal profiles yet</p>
          <p className="mt-1 text-sm text-ink-2">Create one, such as “Cutting” or “Maintenance”, to track against.</p>
          <Button className="mt-4" variant="primary" onClick={() => setEditor({ kind: 'new' })}>
            <PlusIcon /> New profile
          </Button>
        </Card>
      )}

      <ErrorNote error={activate.error ?? remove.error} />

      <ul className="grid gap-4 md:grid-cols-2">
        {profiles.data?.map((profile) => {
          const targets = goalTargets(profile)
          return (
            <li key={profile.id}>
              <Card className="flex h-full flex-col p-5" highlighted={profile.is_active}>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="truncate font-semibold">{profile.name}</h2>
                  {profile.is_active ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-wash px-2.5 py-0.5 text-xs font-medium text-accent-ink">
                      <svg viewBox="0 0 16 16" className="size-3" aria-hidden="true">
                        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      Active
                    </span>
                  ) : (
                    <Button
                      size="sm"
                      disabled={activate.isPending}
                      onClick={() => activate.mutate(profile.id)}
                      className="shrink-0"
                    >
                      Set active
                    </Button>
                  )}
                </div>

                <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
                  {formatMacro('calories', targets.calories)}
                  <span className="ml-1 text-sm font-medium text-ink-2">kcal / day</span>
                </p>

                <dl className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-surface-2 p-3 text-center">
                  {MACROS.filter((m) => m.key !== 'calories').map((def) => (
                    <div key={def.key}>
                      <dt className="text-xs text-ink-2">{def.label}</dt>
                      <dd className="font-medium tabular-nums">{formatMacro(def.key, targets[def.key])} g</dd>
                    </div>
                  ))}
                </dl>

                <div className="mt-auto flex justify-end gap-1 pt-4">
                  <ConfirmDelete
                    pending={remove.isPending && remove.variables === profile.id}
                    onConfirm={() => remove.mutate(profile.id)}
                  />
                  <Button size="sm" onClick={() => setEditor({ kind: 'edit', profile })}>
                    Edit
                  </Button>
                </div>
              </Card>
            </li>
          )
        })}
      </ul>

      <Modal open={editor.kind !== 'closed'} onClose={close} title={editor.kind === 'edit' ? 'Edit profile' : 'New profile'}>
        {editor.kind !== 'closed' && (
          <GoalForm
            profile={editor.kind === 'edit' ? editor.profile : undefined}
            // The very first profile becomes active straight away.
            activateOnCreate={!hasActive}
            onDone={close}
          />
        )}
      </Modal>
    </>
  )
}

type FormKey = MacroKey | 'name'

const targetRules = Object.fromEntries(MACROS.map((m) => [m.key, { min: 0 }])) as Record<MacroKey, { min: number }>

function GoalForm({
  profile,
  activateOnCreate,
  onDone,
}: {
  profile?: GoalProfile
  activateOnCreate: boolean
  onDone: () => void
}) {
  const { create, update, activate } = useGoalProfileMutations()
  const mutation = profile ? update : create

  const [name, setName] = useState(profile?.name ?? '')
  const [targets, setTargets] = useState<Record<MacroKey, string>>(() =>
    Object.fromEntries(
      MACROS.map((m) => [m.key, numberToInput(profile ? goalTargets(profile)[m.key] : undefined)]),
    ) as Record<MacroKey, string>,
  )
  const [errors, setErrors] = useState<FieldErrors<FormKey>>({})

  // Sanity check: do the macro targets add up to roughly the calorie target?
  const p = parseNumber(targets.protein)
  const c = parseNumber(targets.carbs)
  const f = parseNumber(targets.fat)
  const kcal = parseNumber(targets.calories)
  const implied = p !== null && c !== null && f !== null ? caloriesFromMacros(p, c, f) : null

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseNumbers(targets, targetRules)
    const nextErrors: FieldErrors<FormKey> = parsed.ok ? {} : { ...parsed.errors }
    if (!name.trim()) nextErrors.name = 'Required'
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length || !parsed.ok) return

    const t = parsed.numbers
    const body: GoalProfileInput = {
      name: name.trim(),
      cal_target: t.calories,
      protein_target: t.protein,
      carbs_target: t.carbs,
      fat_target: t.fat,
      fiber_target: t.fiber,
    }

    if (profile) {
      update.mutate({ id: profile.id, body }, { onSuccess: onDone })
    } else {
      create.mutate(body, {
        onSuccess: (created) => {
          if (activateOnCreate) activate.mutate(created.id)
          onDone()
        },
      })
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <Field label="Name" error={errors.name}>
        {(a11y) => (
          <TextInput {...a11y} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} placeholder="e.g. Cutting" />
        )}
      </Field>

      <fieldset>
        <legend className="mb-2 text-sm font-medium">Daily targets</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {MACROS.map((def) => (
            <Field key={def.key} label={`${def.label} (${def.unit})`} error={errors[def.key]}>
              {(a11y) => (
                <NumberInput
                  {...a11y}
                  value={targets[def.key]}
                  onChange={(e) => setTargets((t) => ({ ...t, [def.key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        {implied !== null && (
          <p className="mt-2 text-xs text-ink-2">
            Protein, carbs and fat add up to about {formatNumber(implied, 0)} kcal
            {kcal !== null && kcal > 0 && ` (${formatNumber((implied / kcal) * 100, 0)}% of the calorie target)`}.
          </p>
        )}
      </fieldset>

      <ErrorNote error={mutation.error} />

      <div className="flex justify-end gap-2 pt-1">
        <Button variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : profile ? 'Save' : 'Create profile'}
        </Button>
      </div>
    </form>
  )
}
