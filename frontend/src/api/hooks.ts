import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { api } from './client'
import type { GoalProfileInput, MealLogCreate, MealLogUpdate, RecipeInput } from './types'

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useSummary(date: string) {
  return useQuery({
    queryKey: ['summary', date],
    queryFn: () => api.getSummary(date),
    // Keep showing the previous day while the next one loads (no flash).
    placeholderData: keepPreviousData,
  })
}

export function useDayTotals(start: string, end: string, enabled = true) {
  return useQuery({
    queryKey: ['days', start, end],
    queryFn: () => api.getDayTotals(start, end),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useRecipes() {
  return useQuery({ queryKey: ['recipes'], queryFn: api.listRecipes })
}

export function useGoalProfiles() {
  return useQuery({ queryKey: ['goal-profiles'], queryFn: api.listGoalProfiles })
}

// ---------------------------------------------------------------------------
// Mutations -- each one refreshes the queries whose data it changes.
// ---------------------------------------------------------------------------

function useInvalidate() {
  const queryClient = useQueryClient()
  return (...keys: string[]) =>
    Promise.all(keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
}

export function useMealLogMutations() {
  const invalidate = useInvalidate()
  const onSuccess = () => invalidate('summary', 'days')

  return {
    create: useMutation({ mutationFn: (body: MealLogCreate) => api.createMealLog(body), onSuccess }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: MealLogUpdate }) => api.updateMealLog(id, body),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: number) => api.deleteMealLog(id), onSuccess }),
  }
}

export function useRecipeMutations() {
  const invalidate = useInvalidate()

  return {
    create: useMutation({
      mutationFn: (body: RecipeInput) => api.createRecipe(body),
      onSuccess: () => invalidate('recipes'),
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: Partial<RecipeInput> }) =>
        api.updateRecipe(id, body),
      // Logged meals keep their own macro snapshot, so only recipes change.
      onSuccess: () => invalidate('recipes'),
    }),
    remove: useMutation({
      mutationFn: (id: number) => api.deleteRecipe(id),
      // Deleting unlinks logged meals (recipe_id -> null), so refresh days too.
      onSuccess: () => invalidate('recipes', 'summary'),
    }),
  }
}

export function useGoalProfileMutations() {
  const invalidate = useInvalidate()
  const onSuccess = () => invalidate('goal-profiles', 'summary')

  return {
    create: useMutation({
      mutationFn: (body: GoalProfileInput) => api.createGoalProfile(body),
      onSuccess,
    }),
    update: useMutation({
      mutationFn: ({ id, body }: { id: number; body: Partial<GoalProfileInput> }) =>
        api.updateGoalProfile(id, body),
      onSuccess,
    }),
    remove: useMutation({ mutationFn: (id: number) => api.deleteGoalProfile(id), onSuccess }),
    activate: useMutation({ mutationFn: (id: number) => api.activateGoalProfile(id), onSuccess }),
  }
}
