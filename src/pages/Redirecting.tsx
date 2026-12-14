import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '@/lib/session'
import { clearReturn, getReturn } from '@/lib/returnTo'
import { clearFlow } from '@/lib/flow'
import { Card, Layout, TypedPrompt, Muted, Title, Waiting } from '@/ui/kit'

/**
 * After any successful sign-in: an account set to be deleted goes to the
 * pending screen; otherwise people go back to the app they came from, or to
 * their account page.
 */
export function Redirecting() {
  const { loading, user, profile } = useSession()
  const navigate = useNavigate()
  const [target, setTarget] = useState<string | null>(null)
  // Decide once. Auth events right after sign-in (Google especially) reload
  // the session and profile several times; re-running this effect used to
  // cancel the pending redirect after the return URL had been cleared.
  const decided = useRef(false)

  useEffect(() => {
    if (decided.current) return
    if (loading || (user && !profile)) return
    decided.current = true
    if (!user) {
      navigate('/', { replace: true })
      return
    }
    clearFlow()
    if (profile?.delete_after) {
      navigate('/account/pending', { replace: true })
      return
    }
    const ret = getReturn()
    if (!ret) {
      navigate('/account', { replace: true })
      return
    }
    setTarget(ret)
    // Not cancelled on re-render: once decided, the redirect always happens.
    setTimeout(() => {
      clearReturn()
      window.location.assign(ret)
    }, 700)
  }, [loading, user, profile, navigate])

  if (!target) return <Waiting />
  return (
    <Layout band={false}>
      <Card>
        <div className="flex flex-col items-center gap-6 text-center" style={{ padding: '24px 0' }}>
          <Title>You're signed in</Title>
          <TypedPrompt text="taking you back" />
          <Muted center>
            Not moving? <a href={target} className="font-bold">Continue</a>
          </Muted>
        </div>
      </Card>
    </Layout>
  )
}

/** Google (OAuth) returns here; supabase-js exchanges the code on load. */
export function Callback() {
  const { loading, user } = useSession()
  const navigate = useNavigate()
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    const hash = new URLSearchParams(location.hash.slice(1))
    const error = params.get('error') ?? hash.get('error')
    if (error) {
      navigate('/?cancelled=google', { replace: true })
      return
    }
    if (loading) return
    if (user) navigate('/redirecting', { replace: true })
    else {
      // The code exchange can finish just after the first session read.
      const t = setTimeout(() => navigate('/?cancelled=google', { replace: true }), 4000)
      return () => clearTimeout(t)
    }
  }, [loading, user, navigate])
  return <Waiting text="signing you in" />
}
