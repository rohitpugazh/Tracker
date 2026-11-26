/** Parse a number typed into a form field. Blank or garbage -> null. */
export function parseNumber(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const value = Number(trimmed)
  return Number.isFinite(value) ? value : null
}

/** Show a stored number in an input without float noise (480.0000001 -> "480"). */
export function numberToInput(value: number | null | undefined): string {
  if (value === null || value === undefined) return ''
  return String(Math.round(value * 100) / 100)
}

export type FieldErrors<K extends string> = Partial<Record<K, string>>

/**
 * Validate a set of numeric fields.
 * Returns the parsed numbers, or the per-field error messages.
 */
export function parseNumbers<K extends string>(
  values: Record<K, string>,
  rules: Record<K, { min: number; exclusive?: boolean }>,
): { ok: true; numbers: Record<K, number> } | { ok: false; errors: FieldErrors<K> } {
  const numbers = {} as Record<K, number>
  const errors: FieldErrors<K> = {}

  for (const key of Object.keys(rules) as K[]) {
    const rule = rules[key]
    const value = parseNumber(values[key])
    if (value === null) {
      errors[key] = 'Required'
    } else if (rule.exclusive ? value <= rule.min : value < rule.min) {
      errors[key] = rule.exclusive ? `Must be more than ${rule.min}` : `Can't be below ${rule.min}`
    } else {
      numbers[key] = value
    }
  }

  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, numbers }
}
