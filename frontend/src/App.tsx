import { useEffect } from 'react'

import { Link } from './components/ui'
import { cx } from './lib/cx'
import { isValidISODate, todayISO } from './lib/dates'
import { DailyView } from './pages/DailyView'
import { GoalsPage } from './pages/GoalsPage'
import { RecipesPage } from './pages/RecipesPage'
import { routeFor, useLocation, type Route } from './router'

const NAV: { route: Route; to: string; label: string }[] = [
  { route: 'day', to: '/', label: 'Day' },
  { route: 'recipes', to: '/recipes', label: 'Recipes' },
  { route: 'goals', to: '/goals', label: 'Goals' },
]

const TITLES: Record<Route, string> = {
  day: 'Day',
  recipes: 'Recipes',
  goals: 'Goals',
  'not-found': 'Not found',
}

export default function App() {
  const { pathname, searchParams } = useLocation()
  const route = routeFor(pathname)
  const dateParam = searchParams.get('date')
  const date = isValidISODate(dateParam) ? dateParam : todayISO()

  useEffect(() => {
    document.title = `${TITLES[route]} · Calorie Tracker`
  }, [route])

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-10 border-b border-line bg-page/85 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" alt="" className="size-6" />
            <span className="hidden sm:inline">Calorie Tracker</span>
          </Link>
          <nav aria-label="Main">
            <ul className="flex gap-1">
              {NAV.map((item) => {
                const current = item.route === route
                return (
                  <li key={item.route}>
                    <Link
                      to={item.to}
                      aria-current={current ? 'page' : undefined}
                      className={cx(
                        'rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
                        current ? 'bg-accent-wash text-accent-ink' : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                      )}
                    >
                      {item.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {route === 'day' && <DailyView date={date} />}
        {route === 'recipes' && <RecipesPage />}
        {route === 'goals' && <GoalsPage />}
        {route === 'not-found' && (
          <div className="py-16 text-center">
            <p className="text-lg font-semibold">Page not found</p>
            <Link to="/" className="mt-2 inline-block text-sm font-medium text-accent-ink hover:underline">
              Go to today
            </Link>
          </div>
        )}
      </main>
    </div>
  )
}
