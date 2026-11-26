import type {
  DailySummary,
  DayTotals,
  GoalProfile,
  GoalProfileInput,
  MealLog,
  MealLogCreate,
  MealLogUpdate,
  Recipe,
  RecipeInput,
} from './types'

// In development Vite proxies /api to FastAPI (see vite.config.ts).
// Set VITE_API_URL to call a backend on another origin instead.
const BASE_URL: string = import.meta.env.VITE_API_URL ?? '/api'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

interface ValidationIssue {
  loc?: (string | number)[]
  msg?: string
}

/** Turn FastAPI's error body into one readable sentence. */
export function describeErrorBody(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return (detail as ValidationIssue[])
      .map((issue) => {
        // loc looks like ["body", "servings"]; the first element is noise.
        const field = issue.loc?.filter((part) => part !== 'body').join('.')
        const msg = (issue.msg ?? 'Invalid value').replace(/^Value error, /, '')
        return field ? `${field}: ${msg}` : msg
      })
      .join('; ')
  }
  return `Request failed (HTTP ${status})`
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(BASE_URL + path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, "Can't reach the server. Is the backend running?")
  }

  if (!response.ok) {
    const parsed: unknown = await response.json().catch(() => null)
    if (parsed === null && response.status >= 500) {
      // The Vite proxy answers with an empty 5xx when FastAPI isn't up.
      throw new ApiError(response.status, "Can't reach the API. Is the backend running on port 8000?")
    }
    throw new ApiError(response.status, describeErrorBody(response.status, parsed))
  }

  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

const qs = (params: Record<string, string>) => new URLSearchParams(params).toString()

// Paths keep FastAPI's trailing slashes; without them FastAPI answers with a
// redirect to the backend's own origin, which bypasses the dev proxy.
export const api = {
  getSummary: (date: string) => request<DailySummary>('GET', `/summary/?${qs({ date })}`),
  getDayTotals: (start: string, end: string) =>
    request<DayTotals[]>('GET', `/summary/days?${qs({ start, end })}`),

  createMealLog: (body: MealLogCreate) => request<MealLog>('POST', '/meal-logs/', body),
  updateMealLog: (id: number, body: MealLogUpdate) =>
    request<MealLog>('PATCH', `/meal-logs/${id}`, body),
  deleteMealLog: (id: number) => request<void>('DELETE', `/meal-logs/${id}`),

  listRecipes: () => request<Recipe[]>('GET', '/recipes/'),
  createRecipe: (body: RecipeInput) => request<Recipe>('POST', '/recipes/', body),
  updateRecipe: (id: number, body: Partial<RecipeInput>) =>
    request<Recipe>('PATCH', `/recipes/${id}`, body),
  deleteRecipe: (id: number) => request<void>('DELETE', `/recipes/${id}`),

  listGoalProfiles: () => request<GoalProfile[]>('GET', '/goal-profiles/'),
  createGoalProfile: (body: GoalProfileInput) =>
    request<GoalProfile>('POST', '/goal-profiles/', body),
  updateGoalProfile: (id: number, body: Partial<GoalProfileInput>) =>
    request<GoalProfile>('PATCH', `/goal-profiles/${id}`, body),
  deleteGoalProfile: (id: number) => request<void>('DELETE', `/goal-profiles/${id}`),
  activateGoalProfile: (id: number) =>
    request<GoalProfile>('PATCH', `/goal-profiles/${id}/activate`),
}
