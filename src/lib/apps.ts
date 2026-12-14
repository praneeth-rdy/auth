// The apps that use this sign-in. Add a new app here (and to the
// app_states.app check in the database) when it launches; the copy on the
// auth screens stays the same ("& many more").
export type AppId = 'vibeboard' | 'nxt' | 'remember'

export interface App {
  id: AppId
  name: string
  origin: string
  icon: string
  logo: string
}

export const APPS: readonly App[] = [
  { id: 'vibeboard', name: 'vibeboard', origin: 'https://vibeboard.praneeth-rdy.com', icon: '/apps/vibeboard-icon.svg', logo: '/apps/vibeboard-logo.svg' },
  { id: 'nxt', name: 'nxt', origin: 'https://nxt.praneeth-rdy.com', icon: '/apps/nxt-icon.svg', logo: '/apps/nxt-logo.svg' },
  { id: 'remember', name: 'remember', origin: 'https://remember.praneeth-rdy.com', icon: '/apps/remember-icon.svg', logo: '/apps/remember-logo.svg' },
]

export const appById = (id: string): App | undefined => APPS.find((a) => a.id === id)

export const isAppId = (id: string): id is AppId => APPS.some((a) => a.id === id)
