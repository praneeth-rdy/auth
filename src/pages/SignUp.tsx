import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useSession } from '@/lib/session'
import { friendly } from '@/lib/errors'
import { checkPassword } from '@/lib/password'
import { isEmail, readFlow, writeFlow } from '@/lib/flow'
import { CODE_LENGTH, CODE_VALID_MINUTES, RESEND_AFTER_SECONDS } from '@/config'
import {
  AppsRow,
  Button,
  Card,
  CodeInput,
  Field,
  Hint,
  Layout,
  Muted,
  Notice,
  PasswordField,
  Step,
  Title,
  mmss,
  useCountdown,
} from '@/ui/kit'
import { ProviderButtons, backToApp } from './SignIn'

/* Step 1: name and email. */
export function SignUp() {
  const navigate = useNavigate()
  const flow = readFlow()
  const [name, setName] = useState(flow.name ?? '')
  const [email, setEmail] = useState(flow.email ?? '')
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Enter your name.'
    if (!isEmail(email)) next.email = 'Enter a full email address.'
    setErrors(next)
    setError(null)
    if (next.name || next.email) {
      setShake((s) => s + 1)
      return
    }
    setBusy(true)
    const { error } = await sendSignUpCode(email.trim(), name.trim())
    setBusy(false)
    if (error) {
      setError(friendly(error).message)
      return
    }
    writeFlow({ name: name.trim(), email: email.trim(), sentAt: Date.now() })
    navigate('/signup/verify')
  }

  return (
    <Layout back={backToApp()}>
      <Card>
        <AppsRow />
        <Title sub="Sign up once, use it in every app.">Create your account</Title>
        <ProviderButtons onError={setError} />
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <Field label="Name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} shakeKey={shake} required />
          <Field
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={errors.email}
            shakeKey={shake}
            hint={`We'll send a ${CODE_LENGTH}-digit code to verify it.`}
            required
          />
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" loading={busy}>
            {busy ? 'Sending code' : 'Continue'}
          </Button>
        </form>
        <Hint>
          By continuing, you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.
        </Hint>
        <Muted center>
          Have an account?{' '}
          <Link to="/" className="font-bold">
            Sign in
          </Link>
        </Muted>
      </Card>
    </Layout>
  )
}

function sendSignUpCode(email: string, name?: string) {
  return supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, data: name ? { full_name: name } : undefined },
  })
}

/* Step 2: the 6-digit code. */
export function SignUpVerify() {
  const navigate = useNavigate()
  const [flow, setFlow] = useState(readFlow)
  const [code, setCode] = useState('')
  const [state, setState] = useState<'idle' | 'error' | 'ok'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [existing, setExisting] = useState(false)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)
  const wait = useCountdown(flow.sentAt, RESEND_AFTER_SECONDS)

  if (!flow.email) return <Navigate to="/signup" replace />
  const email = flow.email

  const verify = async (token: string) => {
    if (token.length !== CODE_LENGTH || busy) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase.auth.verifyOtp({ email, token, type: 'email' })
    setBusy(false)
    if (error) {
      setState('error')
      setError(friendly(error).message)
      setShake((s) => s + 1)
      return
    }
    setState('ok')
    // The code also signs in an existing account. One that already has a
    // password doesn't need step 3.
    if (data.user?.user_metadata?.has_password) {
      setExisting(true)
      return
    }
    navigate('/signup/password')
  }

  const resend = async () => {
    setError(null)
    setInfo(null)
    const { error } = await sendSignUpCode(email, flow.name)
    if (error) {
      setError(friendly(error).message)
      return
    }
    setFlow(writeFlow({ sentAt: Date.now() }))
    setCode('')
    setState('idle')
    setInfo('We sent a new code to your email.')
  }

  return (
    <Layout back={{ to: '/signup', label: 'Back' }}>
      <Card>
        <Step n={2} of={3} label="Verify email" />
        <Title
          sub={
            <>
              Enter the {CODE_LENGTH}-digit code we sent to <strong className="text-ink">{email}</strong>.
            </>
          }
        >
          Check your email
        </Title>
        {existing ? (
          <>
            <Notice tone="info">There's already an account with this email. The code signed you in to it.</Notice>
            <Button onClick={() => navigate('/redirecting')}>Continue</Button>
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void verify(code)
            }}
            className="flex flex-col gap-4"
          >
            <CodeInput
              value={code}
              onChange={(v) => {
                setCode(v)
                if (state !== 'idle') setState('idle')
              }}
              onComplete={verify}
              state={state}
              shakeKey={shake}
              error={error}
            />
            {info && <Notice tone="info">{info}</Notice>}
            <Button type="submit" loading={busy} disabled={code.length !== CODE_LENGTH}>
              Verify
            </Button>
            <Muted center>
              {wait > 0 ? (
                <span className="text-quiet">Resend code in {mmss(wait)}</span>
              ) : (
                <button type="button" onClick={resend} className="border-0 bg-transparent p-0 font-bold text-link cursor-pointer" style={{ font: 'inherit', fontWeight: 700 }}>
                  Resend code
                </button>
              )}
              {' · '}
              <Link to="/signup" className="font-bold">
                Change email
              </Link>
            </Muted>
            <Hint>
              The code expires in {CODE_VALID_MINUTES} minutes. Check spam if it hasn't arrived.
            </Hint>
          </form>
        )}
      </Card>
    </Layout>
  )
}

/* Step 3: the password. */
export function SignUpPassword() {
  const { loading, user } = useSession()
  const navigate = useNavigate()
  const flow = readFlow()
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  if (loading) return null
  if (!user) return <Navigate to="/signup" replace />
  const email = user.email ?? flow.email ?? ''
  const check = checkPassword(password, email)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!check.ok) {
      setError(!check.long ? 'Use at least 8 characters.' : !check.notCommon ? 'This password is too common. Try a short phrase of 3 or 4 words.' : 'Choose a password that isn’t your email.')
      setShake((s) => s + 1)
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({
      password,
      data: { has_password: true, ...(flow.name ? { full_name: flow.name } : {}) },
    })
    setBusy(false)
    if (error) {
      setError(friendly(error).message)
      setShake((s) => s + 1)
      return
    }
    navigate('/redirecting')
  }

  return (
    <Layout>
      <Card>
        <Step n={3} of={3} label="Create password" />
        <Notice tone="success">
          Email verified. <strong>{email}</strong> is yours.
        </Notice>
        <Title sub="You'll use it with this email on any device.">Create a password</Title>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <PasswordField
            label="Password"
            name="new-password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value)
              setError(null)
            }}
            error={error}
            shakeKey={shake}
            required
          />
          <PasswordRules password={password} email={email} />
          <Button type="submit" loading={busy}>
            Create account
          </Button>
        </form>
      </Card>
    </Layout>
  )
}

export function PasswordRules({ password, email }: { password: string; email: string }) {
  const c = checkPassword(password, email)
  const rows: [boolean, string][] = [
    [c.long, 'At least 8 characters'],
    [c.notCommon, 'Not a common password'],
    [c.notEmail, 'Not the same as your email'],
  ]
  const colors = ['var(--color-error)', '#b7791f', 'var(--color-sky)', 'var(--color-success)']
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <div className="flex flex-1 gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="flex-1 rounded-full transition-colors"
              style={{ height: 4, background: password && i < Math.max(c.strength, 1) ? colors[c.strength] : 'var(--color-rule)' }}
            />
          ))}
        </div>
        {password && (
          <span className="text-body" style={{ fontSize: 13 }} aria-live="polite">
            Strength: {c.label}
          </span>
        )}
      </div>
      <ul className="m-0 p-0 list-none flex flex-col gap-1">
        {rows.map(([ok, text]) => (
          <li key={text} className="flex items-center gap-2" style={{ fontSize: 13, color: ok ? 'var(--color-success)' : 'var(--color-quiet)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {ok ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <circle cx="12" cy="12" r="4" />}
            </svg>
            <span>
              {text}
              <span className="sr-only">{ok ? ': met' : ': not met yet'}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
