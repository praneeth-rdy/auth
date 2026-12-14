import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { supabase } from '@/lib/supabase'
import { avatarUrl, displayName, firstName, useSession } from '@/lib/session'
import { friendly } from '@/lib/errors'
import { getReturn, returnApp } from '@/lib/returnTo'
import { isEmail } from '@/lib/flow'
import { PROVIDERS } from '@/config'
import { renderGoogleButton } from '@/lib/google'
import { AppsRow, Button, Card, Divider, Field, GoogleMark, Layout, Muted, Notice, PasswordField, Title, Waiting } from '@/ui/kit'

export function backToApp() {
  const ret = getReturn()
  if (!ret) return null
  const app = returnApp(ret)
  return { to: ret, label: app ? `Back to ${app.name}` : 'Back', external: true }
}

export async function continueWithGoogle(): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${location.origin}/callback` },
  })
  return error ? friendly(error).message : null
}

export function ProviderButtons({ onError }: { onError: (m: string) => void }) {
  const navigate = useNavigate()
  const slot = useRef<HTMLDivElement>(null)
  // 'google': Google's own button is drawn; 'fallback': it couldn't load, so
  // our button runs the redirect flow instead.
  const [mode, setMode] = useState<'loading' | 'google' | 'fallback'>('loading')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!PROVIDERS.google || !slot.current) return
    let live = true
    renderGoogleButton(slot.current, async (token, nonce) => {
      setBusy(true)
      const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })
      if (!live) return
      if (error) {
        setBusy(false)
        onError(friendly(error).message)
        return
      }
      navigate('/redirecting', { replace: true })
    })
      .then(() => live && setMode('google'))
      .catch(() => live && setMode('fallback'))
    return () => {
      live = false
    }
  }, [navigate, onError])

  if (!PROVIDERS.google && !PROVIDERS.microsoft) return null
  return (
    <>
      {PROVIDERS.google && (
        <>
          <div
            ref={slot}
            aria-busy={mode === 'loading' || busy}
            className="flex justify-center"
            style={{ minHeight: mode === 'fallback' ? 0 : 44, display: mode === 'fallback' ? 'none' : undefined }}
          />
          {mode === 'fallback' && (
            <Button
              variant="secondary"
              loading={busy}
              onClick={async () => {
                setBusy(true)
                const err = await continueWithGoogle()
                if (err) {
                  setBusy(false)
                  onError(err)
                }
              }}
            >
              {!busy && <GoogleMark />}
              Continue with Google
            </Button>
          )}
        </>
      )}
      <Divider />
    </>
  )
}

export function SignIn() {
  const { loading, user } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(
    params.get('cancelled') === 'google' ? 'Google sign-in was cancelled. Nothing was shared. Try again or use email.' : null,
  )
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  if (loading) return <Waiting />
  if (user) return getReturn() ? <SignedIn /> : <Navigate to="/account" replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!isEmail(email)) {
      setEmailError('Enter a full email address.')
      setShake((s) => s + 1)
      return
    }
    setEmailError(null)
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    if (error) {
      setError(friendly(error).message)
      setShake((s) => s + 1)
      return
    }
    navigate('/redirecting')
  }

  return (
    <Layout back={backToApp()}>
      <Card>
        <AppsRow />
        <Title sub="Welcome back. Choose how you want to continue.">Sign in</Title>
        <ProviderButtons onError={setError} />
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
            shakeKey={shake}
            required
          />
          <div className="flex flex-col gap-1.5">
            <PasswordField
              label="Password"
              name="password"
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={error && error.startsWith('That email') ? error : null}
              shakeKey={shake}
              required
            />
            <Link to="/forgot" className="self-end font-semibold" style={{ fontSize: 13 }}>
              Forgot password?
            </Link>
          </div>
          {error && !error.startsWith('That email') && <Notice tone="error">{error}</Notice>}
          <Button type="submit" loading={busy}>
            {busy ? 'Signing in' : 'Sign in'}
          </Button>
        </form>
        <Muted center>
          New here?{' '}
          <Link to="/signup" className="font-bold">
            Create an account
          </Link>
        </Muted>
      </Card>
    </Layout>
  )
}

/** Shown when someone arrives from an app while already signed in. */
export function SignedIn() {
  const { user } = useSession()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const name = displayName(user)
  const photo = avatarUrl(user)
  return (
    <Layout back={backToApp()}>
      <Card>
        <AppsRow />
        <Title sub="You're already signed in on this device.">Welcome back</Title>
        <div className="flex items-center gap-3 rounded-lg border border-rule" style={{ padding: 14 }}>
          <Avatar name={name} photo={photo} />
          <div className="min-w-0">
            <p className="m-0 font-bold text-ink truncate" style={{ fontSize: 15 }}>
              {name}
            </p>
            <p className="m-0 text-body truncate" style={{ fontSize: 14 }}>
              {user?.email}
            </p>
          </div>
        </div>
        <Button onClick={() => navigate('/redirecting')}>Continue as {firstName(user)}</Button>
        <Button
          variant="secondary"
          loading={busy}
          onClick={async () => {
            setBusy(true)
            await supabase.auth.signOut({ scope: 'local' })
            setBusy(false)
          }}
        >
          Use another account
        </Button>
        <Muted center>
          <Link to="/account" className="font-bold">
            Manage account and data
          </Link>
        </Muted>
        <p className="m-0 text-quiet text-center" style={{ fontSize: 13 }}>
          The app will get your name and email.
        </p>
      </Card>
    </Layout>
  )
}

export function Avatar({ name, photo, size = 44 }: { name: string; photo?: string; size?: number }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join('') || '?'
  if (photo)
    return <img src={photo} alt="" referrerPolicy="no-referrer" className="rounded-full flex-none object-cover" style={{ width: size, height: size }} />
  return (
    <span aria-hidden="true" className="grid place-items-center rounded-full flex-none bg-[#e7eef2] text-ink font-bold" style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {initials}
    </span>
  )
}
