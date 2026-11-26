import type { Recipe } from '../api/types'

const URL_ONLY = /^https?:\/\/\S+$/i

/**
 * The recipe form has one "ingredients" box that accepts either a pasted
 * ingredient list or a recipe URL. The text is always kept verbatim in
 * ingredients_raw; when the whole box is just a link it is also stored in
 * ingredients_url, so the future AI macro calculator knows to fetch it.
 */
export function splitIngredientsInput(text: string): {
  ingredients_raw: string | null
  ingredients_url: string | null
} {
  const trimmed = text.trim()
  if (!trimmed) return { ingredients_raw: null, ingredients_url: null }
  return {
    ingredients_raw: trimmed,
    ingredients_url: URL_ONLY.test(trimmed) && trimmed.length <= 500 ? trimmed : null,
  }
}

/** What to show in the ingredients box when editing an existing recipe. */
export function ingredientsText(recipe: Pick<Recipe, 'ingredients_raw' | 'ingredients_url'>): string {
  return recipe.ingredients_raw ?? recipe.ingredients_url ?? ''
}

export function isUrl(text: string | null | undefined): boolean {
  return !!text && URL_ONLY.test(text.trim())
}
