import { cx } from './cx'

/** Shared look for text inputs, number inputs, selects and textareas. */
export const inputClass = cx(
  'block w-full rounded-lg bg-surface px-3 py-2 text-sm text-ink ring-1 ring-line-strong ring-inset',
  'placeholder:text-ink-2/70 focus:ring-2 focus:ring-accent focus:outline-none',
  'aria-invalid:ring-danger',
)
