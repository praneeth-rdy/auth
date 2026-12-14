import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useSession } from '@/lib/session'
import { friendly } from '@/lib/errors'
import { checkPassword } from '@/lib/password'
import { isEmail, readFlow, writeFlow } from '@/lib/flow'
import { CODE_LENGTH, RESEND_AFTER_SECONDS } from '@/config'
import { Button, ButtonLink, Card, CodeInput, Field, Hint, Layout, Muted, Notice, PasswordField, SuccessCheck, Title, mmss, useCountdown } from '@/ui/kit'
import { PasswordRules } from './SignUp'

/* 1. Email. */
export function Forgot() {
  const navigate = useNavigate()
  const [email, setEmail] = useState(readFlow().email ?? '')
  const [emailError, setEmailError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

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
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim())
    setBusy(false)
    if (error) {
      setError(friendly(error).message)
      return
    }
    writeFlow({ email: email.trim(), sentAt: Date.now() })
    navigate('/forgot/code')
  }

  return (
    <Layout back={{ to: '/', label: 'Back to sign in' }}>
      <Card>
        <Title sub={`Enter your email and we'll send you a ${CODE_LENGTH}-digit code.`}>Reset your password</Title>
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
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" loading={busy}>
            {busy ? 'Sending code' : 'Send code'}
          </Button>
        </form>
        <Hint>Signed up with Google? You don't have a password here: use that button on the sign-in page.</Hint>
      </Card>
    </Layout>
  )
}

/* 2. Code. */
export function ForgotCode() {
  const navigate = useNavigate()
  const [flow, setFlow] = useState(readFlow)
  const [code, setCode] = useState('')
  const [state, setState] = useState<'idle' | 'error' | 'ok'>('idle')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)
  const wait = useCountdown(flow.sentAt, RESEND_AFTER_SECONDS)

  if (!flow.email) return <Navigate to="/forgot" replace />
  const email = flow.email

  const verify = async (token: string) => {
    if (token.length !== CODE_LENGTH || busy || state === 'ok') return
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.verifyOtp({ email, token, type: 'recovery' })
    setBusy(false)
    if (error) {
      setState('error')
      setError(friendly(error).message)
      setShake((s) => s + 1)
      return
    }
    setState('ok')
  }

  const resend = async () => {
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email)
    if (error) {
      setError(friendly(error).message)
      return
    }
    setFlow(writeFlow({ sentAt: Date.now() }))
    setCode('')
    setState('idle')
    setInfo('If an account exists, we sent a new code.')
  }

  return (
    <Layout back={{ to: '/forgot', label: 'Back' }}>
      <Card>
        <Title
          sub={
            <>
              If an account exists for <strong className="text-ink">{email}</strong>, we've sent a {CODE_LENGTH}-digit code.
            </>
          }
        >
          Enter the code
        </Title>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (state === 'ok') navigate('/forgot/password')
            else void verify(code)
          }}
          className="flex flex-col gap-4"
        >
          <CodeInput
            value={code}
            onChange={(v) => {
              setCode(v)
              if (state === 'error') setState('idle')
            }}
            onComplete={verify}
            state={state}
            shakeKey={shake}
            error={error}
          />
          {state === 'ok' && <Notice tone="success">Code accepted.</Notice>}
          {info && state !== 'ok' && <Notice tone="info">{info}</Notice>}
          <Button type="submit" loading={busy} disabled={code.length !== CODE_LENGTH}>
            Continue
          </Button>
          <Muted center>
            Didn't get it?{' '}
            {wait > 0 ? (
              <span className="text-quiet">Resend code in {mmss(wait)}</span>
            ) : (
              <button type="button" onClick={resend} className="border-0 bg-transparent p-0 text-link cursor-pointer" style={{ font: 'inherit', fontWeight: 700 }}>
                Resend code
              </button>
            )}
          </Muted>
        </form>
      </Card>
    </Layout>
  )
}

/* 3. New password. Signs out other devices. */
export function ForgotPassword() {
  const { loading, user } = useSession()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [shake, setShake] = useState(0)
  const [busy, setBusy] = useState(false)

  if (loading) return null
  if (!user) return <Navigate to="/forgot" replace />
  const email = user.email ?? ''
  const check = checkPassword(password, email)
  const matches = confirm.length > 0 && confirm === password

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setConfirmError(null)
    if (!check.ok) {
      setError(!check.long ? 'Use at least 8 characters.' : !check.notCommon ? 'This password is too common. Try a short phrase of 3 or 4 words.' : 'Choose a password that isn’t your email.')
      setShake((s) => s + 1)
      return
    }
    if (!matches) {
      setConfirmError("Passwords don't match.")
      setShake((s) => s + 1)
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password, data: { has_password: true } })
    if (error) {
      setBusy(false)
      setError(friendly(error).message)
      setShake((s) => s + 1)
      return
    }
    await supabase.auth.signOut({ scope: 'others' })
    setBusy(false)
    navigate('/forgot/done')
  }

  return (
    <Layout>
      <Card>
        <Title sub="This signs you out on your other devices.">Choose a new password</Title>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
          <PasswordField label="New password" name="new-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={error} shakeKey={shake} required />
          <PasswordRules password={password} email={email} />
          <PasswordField
            label="Confirm password"
            name="confirm-password"
            autoComplete="new-password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={confirmError}
            shakeKey={shake}
            hint={matches ? 'Passwords match.' : undefined}
            required
          />
          <Button type="submit" loading={busy}>
            Update password
          </Button>
        </form>
      </Card>
    </Layout>
  )
}

/* 4. Done. */
export function ForgotDone() {
  return (
    <Layout>
      <Card>
        <div className="flex flex-col items-center gap-4 text-center" style={{ paddingTop: 8 }}>
          <SuccessCheck />
          <Title sub="You're signed in here. Other devices were signed out.">Password updated</Title>
        </div>
        <ButtonLink to="/redirecting">Continue</ButtonLink>
        <Muted center>
          <Link to="/account" className="font-bold">
            Go to your account
          </Link>
        </Muted>
      </Card>
    </Layout>
  )
}
