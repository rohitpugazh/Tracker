// A deliberately tiny router: three pages and one ?date= parameter don't
// need a routing library. Built on the History API, so the back button,
// reloads and shareable links all work.

import { useSyncExternalStore } from 'react'

const NAVIGATE_EVENT = 'app:navigate'

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

const currentHref = () => window.location.pathname + window.location.search

export function navigate(to: string, options: { replace?: boolean } = {}) {
  if (to === currentHref()) return
  if (options.replace) window.history.replaceState(null, '', to)
  else window.history.pushState(null, '', to)
  window.dispatchEvent(new Event(NAVIGATE_EVENT))
}

export function useLocation() {
  const href = useSyncExternalStore(subscribe, currentHref)
  const url = new URL(href, window.location.origin)
  return { pathname: url.pathname, searchParams: url.searchParams }
}

export type Route = 'day' | 'recipes' | 'goals' | 'not-found'

export function routeFor(pathname: string): Route {
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return 'day'
  if (path === '/recipes') return 'recipes'
  if (path === '/goals') return 'goals'
  return 'not-found'
}

export const dayHref = (date: string) => `/?date=${date}`
