import { APPS, type App } from './apps'

// Where to send people after they sign in. Only the apps' own origins and the
// admin panel are accepted; anything else is ignored. The admin panel is not
// an app (it syncs nothing), so it is not in APPS.
const KEY = 'auth:return'
export const ADMIN_ORIGIN = 'https://admin.praneeth-rdy.com'
const ALLOWED_ORIGINS = new Set([...APPS.map((a) => a.origin), ADMIN_ORIGIN])

export function safeReturn(raw: string | null | undefined): string | null {
  if (!raw) return null
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return null
  }
  if (ALLOWED_ORIGINS.has(url.origin)) return url.href
  return null
}

/** Reads ?return= from the current URL (if valid) into session storage. */
export function captureReturn(search: string = location.search): void {
  const raw = new URLSearchParams(search).get('return')
  const safe = safeReturn(raw)
  if (safe) sessionStorage.setItem(KEY, safe)
}

export function getReturn(): string | null {
  return safeReturn(sessionStorage.getItem(KEY))
}

export function clearReturn(): void {
  sessionStorage.removeItem(KEY)
}

export function returnApp(url: string | null = getReturn()): App | undefined {
  if (!url) return undefined
  try {
    return APPS.find((a) => a.origin === new URL(url).origin)
  } catch {
    return undefined
  }
}
