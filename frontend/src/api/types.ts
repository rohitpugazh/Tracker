// TypeScript mirrors of the FastAPI schemas in backend/app/schemas.py.

export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snacks'

/** Calories in kcal; everything else in grams. */
export interface Macros {
  calories: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

export interface GoalProfile {
  id: number
  name: string
  is_active: boolean
  cal_target: number
  protein_target: number
  carbs_target: number
  fat_target: number
  fiber_target: number
}

export type GoalProfileInput = Omit<GoalProfile, 'id' | 'is_active'>

export interface Recipe {
  id: number
  name: string
  description: string | null
  total_servings: number
  cal_per_serving: number
  protein_per_serving: number
  carbs_per_serving: number
  fat_per_serving: number
  fiber_per_serving: number
  ingredients_raw: string | null
  ingredients_url: string | null
  created_at: string
}

export type RecipeInput = Omit<Recipe, 'id' | 'created_at'>

/** A logged entry. Macro fields are totals for the entry (already × servings). */
export interface MealLog extends Macros {
  id: number
  date: string // YYYY-MM-DD
  time: string // HH:MM:SS
  meal_type: MealType
  recipe_id: number | null
  name: string
  servings: number
  created_at: string
}

interface MealLogBase {
  date: string
  time: string
  meal_type: MealType
  servings: number
}

/** Recipe mode: the backend multiplies the recipe's per-serving macros. */
export interface MealLogFromRecipe extends MealLogBase {
  recipe_id: number
  name?: string
}

/** Manual mode: macros are the entry totals. */
export interface MealLogManual extends MealLogBase, Macros {
  name: string
}

export type MealLogCreate = MealLogFromRecipe | MealLogManual

export type MealLogUpdate = Partial<MealLogBase & Macros & { name: string }>

export interface DailySummary {
  date: string
  meals: MealLog[]
  totals: Macros
  goal: Macros | null
  goal_name: string | null
  deltas: Macros | null
}

export interface DayTotals extends Macros {
  date: string
  entries: number
}
