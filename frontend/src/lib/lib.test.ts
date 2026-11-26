import { describe, expect, it } from 'vitest'

import { describeErrorBody } from '../api/client'
import {
  addDays,
  isValidISODate,
  mealTypeForTime,
  monthGrid,
  parseISODate,
  relativeDayLabel,
  toISODate,
} from './dates'
import { numberToInput, parseNumber, parseNumbers } from './forms'
import { ingredientsText, splitIngredientsInput } from './ingredients'
import { caloriesFromMacros, formatServings, scaleMacros, sumMacros } from './macros'

describe('dates', () => {
  it('round-trips local dates without UTC drift', () => {
    // 11:30pm local must stay on the same calendar day.
    expect(toISODate(new Date(2026, 3, 6, 23, 30))).toBe('2026-04-06')
    expect(toISODate(parseISODate('2026-04-06'))).toBe('2026-04-06')
  })

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01')
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31')
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29') // leap year
  })

  it('validates ISO dates strictly', () => {
    expect(isValidISODate('2026-04-06')).toBe(true)
    expect(isValidISODate('2026-02-31')).toBe(false)
    expect(isValidISODate('2026-4-6')).toBe(false)
    expect(isValidISODate(null)).toBe(false)
  })

  it('labels nearby days', () => {
    expect(relativeDayLabel('2026-11-26', '2026-11-26')).toBe('Today')
    expect(relativeDayLabel('2026-11-25', '2026-11-26')).toBe('Yesterday')
    expect(relativeDayLabel('2026-11-27', '2026-11-26')).toBe('Tomorrow')
    expect(relativeDayLabel('2026-11-01', '2026-11-26')).toBeNull()
  })

  it('builds a 6x7 Sunday-first month grid', () => {
    const weeks = monthGrid(2026, 10) // November 2026 starts on a Sunday
    expect(weeks).toHaveLength(6)
    expect(weeks.every((w) => w.length === 7)).toBe(true)
    expect(weeks[0]?.[0]).toBe('2026-11-01')
    expect(monthGrid(2026, 3)[0]?.[0]).toBe('2026-03-29') // April 2026 starts Wednesday
  })

  it('suggests a meal slot from the time of day', () => {
    expect(mealTypeForTime(new Date(2026, 0, 1, 7, 0))).toBe('breakfast')
    expect(mealTypeForTime(new Date(2026, 0, 1, 12, 30))).toBe('lunch')
    expect(mealTypeForTime(new Date(2026, 0, 1, 19, 0))).toBe('dinner')
    expect(mealTypeForTime(new Date(2026, 0, 1, 23, 0))).toBe('snacks')
    expect(mealTypeForTime(new Date(2026, 0, 1, 2, 5))).toBe('snacks')
  })
})

describe('macros', () => {
  const bowl = { calories: 480, protein: 42, carbs: 55, fat: 8, fiber: 4 }

  it('scales per-serving macros by quantity, rounding float noise', () => {
    expect(scaleMacros(bowl, 1.5)).toEqual({ calories: 720, protein: 63, carbs: 82.5, fat: 12, fiber: 6 })
    expect(scaleMacros({ ...bowl, protein: 0.1 }, 3).protein).toBe(0.3)
  })

  it('sums entries', () => {
    expect(sumMacros([bowl, bowl]).calories).toBe(960)
    expect(sumMacros([]).calories).toBe(0)
  })

  it('computes energy from macros at 4/4/9 kcal per gram', () => {
    expect(caloriesFromMacros(160, 150, 55)).toBe(1735)
  })

  it('pluralises servings', () => {
    expect(formatServings(1)).toBe('1 serving')
    expect(formatServings(2)).toBe('2 servings')
    expect(formatServings(0.5)).toBe('0.5 servings')
  })
})

describe('forms', () => {
  it('parses typed numbers', () => {
    expect(parseNumber(' 42.5 ')).toBe(42.5)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('abc')).toBeNull()
    expect(numberToInput(480.0000001)).toBe('480')
  })

  it('reports per-field errors', () => {
    const result = parseNumbers(
      { servings: '0', calories: '', fat: '-1', fiber: '3' },
      { servings: { min: 0, exclusive: true }, calories: { min: 0 }, fat: { min: 0 }, fiber: { min: 0 } },
    )
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(Object.keys(result.errors).sort()).toEqual(['calories', 'fat', 'servings'])
    }
  })
})

describe('ingredients', () => {
  it('keeps pasted lists verbatim', () => {
    expect(splitIngredientsInput('  600g chicken\n300g rice  ')).toEqual({
      ingredients_raw: '600g chicken\n300g rice',
      ingredients_url: null,
    })
  })

  it('also records a lone URL as the recipe URL', () => {
    expect(splitIngredientsInput('https://example.com/bowl')).toEqual({
      ingredients_raw: 'https://example.com/bowl',
      ingredients_url: 'https://example.com/bowl',
    })
  })

  it('treats blank as nothing and reads old URL-only rows back', () => {
    expect(splitIngredientsInput('   ')).toEqual({ ingredients_raw: null, ingredients_url: null })
    expect(ingredientsText({ ingredients_raw: null, ingredients_url: 'https://x.y' })).toBe('https://x.y')
  })
})

describe('API errors', () => {
  it('flattens FastAPI validation errors', () => {
    const body = {
      detail: [
        { loc: ['body', 'servings'], msg: 'Input should be greater than 0' },
        { loc: ['body'], msg: 'Value error, Manual entries require: name.' },
      ],
    }
    expect(describeErrorBody(422, body)).toBe(
      'servings: Input should be greater than 0; Manual entries require: name.',
    )
    expect(describeErrorBody(404, { detail: 'Recipe not found' })).toBe('Recipe not found')
    expect(describeErrorBody(500, null)).toBe('Request failed (HTTP 500)')
  })
})
