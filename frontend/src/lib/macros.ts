import type { GoalProfile, Macros, MealType, Recipe } from '../api/types'

export type MacroKey = keyof Macros

export interface MacroDef {
  key: MacroKey
  label: string
  short: string
  unit: 'kcal' | 'g'
  goalKey: keyof GoalProfile
  recipeKey: keyof Recipe
}

/** Display order everywhere in the app. */
export const MACROS: readonly MacroDef[] = [
  { key: 'calories', label: 'Calories', short: 'kcal', unit: 'kcal', goalKey: 'cal_target', recipeKey: 'cal_per_serving' },
  { key: 'protein', label: 'Protein', short: 'P', unit: 'g', goalKey: 'protein_target', recipeKey: 'protein_per_serving' },
  { key: 'carbs', label: 'Carbs', short: 'C', unit: 'g', goalKey: 'carbs_target', recipeKey: 'carbs_per_serving' },
  { key: 'fat', label: 'Fat', short: 'F', unit: 'g', goalKey: 'fat_target', recipeKey: 'fat_per_serving' },
  { key: 'fiber', label: 'Fiber', short: 'Fib', unit: 'g', goalKey: 'fiber_target', recipeKey: 'fiber_per_serving' },
]

export const MEAL_TYPES: readonly { value: MealType; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snacks', label: 'Snacks' },
]

export const ZERO_MACROS: Macros = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }

/** Round to 2 decimals so 0.1 + 0.2 style float noise never reaches the API. */
const round2 = (n: number) => Math.round(n * 100) / 100

export function scaleMacros(m: Macros, factor: number): Macros {
  return {
    calories: round2(m.calories * factor),
    protein: round2(m.protein * factor),
    carbs: round2(m.carbs * factor),
    fat: round2(m.fat * factor),
    fiber: round2(m.fiber * factor),
  }
}

export function sumMacros(list: readonly Macros[]): Macros {
  return list.reduce<Macros>(
    (acc, m) => ({
      calories: acc.calories + m.calories,
      protein: acc.protein + m.protein,
      carbs: acc.carbs + m.carbs,
      fat: acc.fat + m.fat,
      fiber: acc.fiber + m.fiber,
    }),
    ZERO_MACROS,
  )
}

export function recipePerServing(r: Recipe): Macros {
  return {
    calories: r.cal_per_serving,
    protein: r.protein_per_serving,
    carbs: r.carbs_per_serving,
    fat: r.fat_per_serving,
    fiber: r.fiber_per_serving,
  }
}

export function goalTargets(g: GoalProfile): Macros {
  return {
    calories: g.cal_target,
    protein: g.protein_target,
    carbs: g.carbs_target,
    fat: g.fat_target,
    fiber: g.fiber_target,
  }
}

/** Energy implied by the macros (4 kcal/g protein and carbs, 9 kcal/g fat). */
export function caloriesFromMacros(protein: number, carbs: number, fat: number): number {
  return protein * 4 + carbs * 4 + fat * 9
}

const numberFormats = new Map<number, Intl.NumberFormat>()

/** 1340 -> "1,340"; 42.25 -> "42.3" (at most `maxFraction` decimals). */
export function formatNumber(value: number, maxFraction = 1): string {
  let fmt = numberFormats.get(maxFraction)
  if (!fmt) {
    fmt = new Intl.NumberFormat(undefined, { maximumFractionDigits: maxFraction })
    numberFormats.set(maxFraction, fmt)
  }
  // Avoid "-0" for tiny negative float noise.
  return fmt.format(Math.abs(value) < 1e-9 ? 0 : value)
}

/** Calories are shown as whole numbers; grams keep one decimal. */
export function formatMacro(key: MacroKey, value: number): string {
  return formatNumber(value, key === 'calories' ? 0 : 1)
}

export function formatWithUnit(key: MacroKey, value: number): string {
  return key === 'calories' ? `${formatMacro(key, value)} kcal` : `${formatMacro(key, value)} g`
}

/** "2 servings", "1 serving", "0.5 servings" */
export function formatServings(servings: number): string {
  return `${formatNumber(servings, 2)} ${servings === 1 ? 'serving' : 'servings'}`
}
