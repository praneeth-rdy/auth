import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from './supabase'

interface Profile {
  delete_after: string | null
}

interface SessionState {
  loading: boolean
  session: Session | null
  user: User | null
  profile: Profile | null
  refreshProfile: () => Promise<void>
}

const Ctx = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null)
      return
    }
    const { data } = await supabase.from('profiles').select('delete_after').eq('id', userId).maybeSingle()
    setProfile(data ?? { delete_after: null })
  }, [])

  useEffect(() => {
    let alive = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!alive) return
      setSession(data.session)
      await loadProfile(data.session?.user.id)
      if (alive) setLoading(false)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      // Supabase advises against awaiting other calls inside this callback.
      setTimeout(() => void loadProfile(next?.user.id), 0)
    })
    return () => {
      alive = false
      sub.subscription.unsubscribe()
    }
  }, [loadProfile])

  const refreshProfile = useCallback(() => loadProfile(session?.user.id), [loadProfile, session?.user.id])

  return (
    <Ctx.Provider value={{ loading, session, user: session?.user ?? null, profile, refreshProfile }}>{children}</Ctx.Provider>
  )
}

export function useSession(): SessionState {
  const v = useContext(Ctx)
  if (!v) throw new Error('useSession must be used inside SessionProvider')
  return v
}

export function displayName(user: User | null): string {
  if (!user) return ''
  const m = user.user_metadata ?? {}
  return (m.full_name as string) || (m.name as string) || user.email?.split('@')[0] || ''
}

export function firstName(user: User | null): string {
  return displayName(user).split(/\s+/)[0] ?? ''
}

export function avatarUrl(user: User | null): string | undefined {
  const m = user?.user_metadata ?? {}
  const url = (m.avatar_url as string) || (m.picture as string)
  return url && /^https:\/\//.test(url) ? url : undefined
}
