import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import clsx from 'clsx'
import { APPS } from '@/lib/apps'
import { HELP_EMAIL } from '@/config'

/* ------------------------------------------------------------------ logo */

export function Logo({ size = 20 }: { size?: number }) {
  return (
    <span className="font-bold whitespace-nowrap text-ink leading-none" style={{ fontSize: size, letterSpacing: '.05em' }}>
      &gt; praneeth-rdy
      <span aria-hidden="true" className="cursor-blink inline-block bg-ink" style={{ width: '.62em', height: '.1em', marginLeft: '.08em' }} />
    </span>
  )
}

/* -------------------------------------------------------------- logo band */

// The apps' logos drift slowly behind the card: rotated -6°, 8% opacity
// (5% on mobile), 48-84 s per loop, rows alternating. Stops for reduced motion.
export function LogoBand() {
  const rows = 7
  return (
    <div
      aria-hidden="true"
      className="logo-band pointer-events-none absolute overflow-hidden flex flex-col justify-around"
      style={{ inset: -40, opacity: 0.08, transform: 'rotate(-6deg) scale(1.15)' }}
    >
      {Array.from({ length: rows }, (_, r) => {
        const order = [...APPS.slice(r % APPS.length), ...APPS.slice(0, r % APPS.length)]
        const logos = Array.from({ length: 6 }, () => order).flat()
        return (
          <div
            key={r}
            className="flex w-max"
            style={{ gap: 72, paddingLeft: (r % 3) * 60, animation: `run ${48 + r * 6}s linear infinite ${r % 2 ? 'reverse' : 'normal'}` }}
          >
            {logos.map((a, i) => (
              <img key={i} src={a.logo} alt="" className="flex-none w-auto" style={{ height: 40 }} />
            ))}
          </div>
        )
      })}
    </div>
  )
}

/* ---------------------------------------------------------------- layout */

export function Layout({
  children,
  back,
  right,
  band = true,
  align = 'center',
}: {
  children: ReactNode
  back?: { to: string; label: string; external?: boolean } | null
  right?: ReactNode
  band?: boolean
  align?: 'center' | 'start'
}) {
  return (
    <div className="page-bg relative overflow-hidden min-h-dvh bg-paper flex flex-col">
      {band && <LogoBand />}
      <div className="relative flex-1 flex flex-col">
        <header className="flex items-center justify-between gap-4 flex-wrap" style={{ padding: '24px clamp(20px,4vw,48px)' }}>
          <a href="/" className="no-underline" aria-label="praneeth-rdy sign-in home">
            <Logo />
          </a>
          {right ??
            (back &&
              (back.external ? (
                <a href={back.to} className="inline-flex items-center gap-1.5 text-sm font-semibold text-quiet no-underline hover:text-ink">
                  <BackArrow />
                  {back.label}
                </a>
              ) : (
                <Link to={back.to} className="inline-flex items-center gap-1.5 text-sm font-semibold text-quiet no-underline hover:text-ink">
                  <BackArrow />
                  {back.label}
                </Link>
              )))}
        </header>
        <main className={clsx('flex-1 flex justify-center', align === 'center' ? 'items-center' : 'items-start')} style={{ padding: '16px 20px 32px' }}>
          {children}
        </main>
        <Footer />
      </div>
    </div>
  )
}

export function Footer() {
  return (
    <footer className="flex flex-col items-center gap-2.5" style={{ padding: 20 }}>
      <nav aria-label="Help and policies" className="flex gap-4 justify-center text-quiet" style={{ fontSize: 12.5 }}>
        <a href={`mailto:${HELP_EMAIL}`} className="text-quiet no-underline hover:underline">
          Help
        </a>
        <Link to="/terms" className="text-quiet no-underline hover:underline">
          Terms
        </Link>
        <Link to="/privacy" className="text-quiet no-underline hover:underline">
          Privacy
        </Link>
      </nav>
      <span className="text-xs text-quiet">auth.praneeth-rdy.com</span>
    </footer>
  )
}

function BackArrow() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5m6-6-6 6 6 6" />
    </svg>
  )
}

/* ------------------------------------------------------------------ card */

export function Card({ children, wide = false, stepKey }: { children: ReactNode; wide?: boolean; stepKey?: string }) {
  return (
    <div className="w-full" style={{ maxWidth: wide ? 640 : 420 }}>
      <div
        key={stepKey}
        className="card anim-rise bg-white flex flex-col gap-4"
        style={{ borderRadius: 14, boxShadow: '0 1px 2px rgba(19,19,19,.05),0 8px 28px rgba(19,19,19,.07)', padding: 32 }}
      >
        {children}
      </div>
    </div>
  )
}

export function Title({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <h1 className="m-0 font-extrabold text-ink" style={{ fontSize: 28, lineHeight: 1.2, letterSpacing: '-.6px' }}>
        {children}
      </h1>
      {sub && (
        <p className="mt-1.5 mb-0 text-body" style={{ fontSize: 15, lineHeight: 1.55 }}>
          {sub}
        </p>
      )}
    </div>
  )
}

export function Step({ n, of, label }: { n: number; of: number; label: string }) {
  return (
    <p className="m-0 text-quiet font-bold uppercase" style={{ fontSize: 12, letterSpacing: '.06em' }}>
      Step {n} of {of} · {label}
    </p>
  )
}

export function AppsRow() {
  return (
    <div className="flex items-center gap-2.5 text-body" style={{ fontSize: 13 }}>
      <span className="flex" aria-hidden="true">
        {APPS.map((a, i) => (
          <img
            key={a.id}
            src={a.icon}
            alt=""
            style={{ width: 20, height: 20, borderRadius: 5, marginLeft: i ? -6 : 0, boxShadow: '0 0 0 2px #fff' }}
          />
        ))}
      </span>
      vibeboard, nxt, remember &amp; many more
    </div>
  )
}

export function Divider({ label = 'or' }: { label?: string }) {
  return (
    <div className="flex items-center gap-3 text-quiet" style={{ fontSize: 13 }}>
      <span className="flex-1 h-px bg-rule" />
      {label}
      <span className="flex-1 h-px bg-rule" />
    </div>
  )
}

/* --------------------------------------------------------------- buttons */

type BtnVariant = 'primary' | 'secondary' | 'danger'

const btnBase =
  'press flex items-center justify-center gap-2.5 rounded-lg font-bold no-underline box-border transition-transform duration-100 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 w-full'
const btnVariant: Record<BtnVariant, string> = {
  primary: 'bg-ink text-white border-0 hover:text-white',
  secondary: 'bg-white text-ink border border-rule hover:text-ink hover:bg-[#fafbfb]',
  danger: 'bg-error text-white border-0 hover:text-white',
}

export function Button({
  variant = 'primary',
  loading = false,
  children,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      aria-busy={loading || undefined}
      className={clsx(btnBase, btnVariant[variant], className)}
      style={{ height: 46, fontSize: 15, ...rest.style }}
    >
      {loading && <Spinner />}
      {children}
    </button>
  )
}

export function ButtonLink({ to, variant = 'primary', children }: { to: string; variant?: BtnVariant; children: ReactNode }) {
  return (
    <Link to={to} className={clsx(btnBase, btnVariant[variant])} style={{ height: 46, fontSize: 15 }}>
      {children}
    </Link>
  )
}

export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <svg className="spin" width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function GoogleMark() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

export function SuccessCheck({ size = 56 }: { size?: number }) {
  return (
    <span className="grid place-items-center rounded-full bg-success-bg text-success" style={{ width: size, height: size }} aria-hidden="true">
      <svg width={size / 2} height={size / 2} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" style={{ strokeDasharray: 40, animation: 'draw .45s ease both' }} />
      </svg>
    </span>
  )
}

/* ---------------------------------------------------------------- fields */

export function Field({
  label,
  hint,
  error,
  shakeKey,
  trailing,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null; shakeKey?: number; trailing?: ReactNode }) {
  const id = useId()
  const hintId = `${id}-hint`
  const errId = `${id}-err`
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-bold text-ink" style={{ fontSize: 13 }}>
        {label}
      </label>
      <span key={shakeKey} className={clsx('relative block', error && 'anim-shake')}>
        <input
          id={id}
          {...input}
          aria-invalid={error ? true : undefined}
          aria-describedby={[error ? errId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined}
          className="w-full box-border bg-white text-ink"
          style={{
            height: 44,
            border: `1px solid ${error ? 'var(--color-error)' : 'var(--color-rule)'}`,
            borderRadius: 8,
            padding: trailing ? '0 44px 0 14px' : '0 14px',
            font: '400 15px Mulish, sans-serif',
          }}
        />
        {trailing}
      </span>
      {error && (
        <p id={errId} role="alert" className="anim-rise-sm m-0 text-error" style={{ fontSize: 13 }}>
          {error}
        </p>
      )}
      {hint && !error && (
        <p id={hintId} className="m-0 text-quiet" style={{ fontSize: 13 }}>
          {hint}
        </p>
      )}
    </div>
  )
}

export function PasswordField(props: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null; shakeKey?: number }) {
  const [shown, setShown] = useState(false)
  return (
    <Field
      {...props}
      type={shown ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
          className="absolute grid place-items-center border-0 bg-transparent cursor-pointer text-quiet"
          style={{ right: 6, top: 5, width: 34, height: 34, borderRadius: 6 }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
            {shown && <path d="M3 3l18 18" />}
          </svg>
        </button>
      }
    />
  )
}

/** Six labelled boxes; paste fills all six; one-time-code autocomplete on the first. */
export function CodeInput({
  value,
  onChange,
  length = 6,
  state = 'idle',
  shakeKey,
  label = 'Verification code',
  error,
  onComplete,
}: {
  value: string
  onChange: (v: string) => void
  length?: number
  state?: 'idle' | 'error' | 'ok'
  shakeKey?: number
  label?: string
  error?: string | null
  onComplete?: (v: string) => void
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([])
  const groupId = useId()
  const digits = Array.from({ length }, (_, i) => value[i] ?? '')

  useEffect(() => {
    refs.current[0]?.focus()
  }, [])

  const set = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length)
    onChange(clean)
    if (clean.length === length) onComplete?.(clean)
    return clean
  }

  const color = state === 'error' ? 'var(--color-error)' : state === 'ok' ? 'var(--color-success)' : 'var(--color-rule)'
  return (
    <div className="flex flex-col gap-1.5">
      <span id={`${groupId}-label`} className="font-bold text-ink" style={{ fontSize: 13 }}>
        {label}
      </span>
      <div key={shakeKey} role="group" aria-labelledby={`${groupId}-label`} className={clsx('flex gap-2', state === 'error' && 'anim-shake')}>
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el
            }}
            value={d}
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={length}
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`Digit ${i + 1} of ${length}`}
            aria-invalid={state === 'error' || undefined}
            className={clsx('text-center text-ink bg-white min-w-0 flex-1', d && 'anim-pop')}
            style={{
              height: 52,
              border: `1px solid ${color}`,
              background: state === 'ok' ? 'var(--color-success-bg)' : '#fff',
              borderRadius: 8,
              font: '700 20px Mulish, sans-serif',
            }}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, '')
              if (v.length > 1) {
                // Pasted or autofilled several digits.
                const clean = set(value.slice(0, i) + v)
                refs.current[Math.min(clean.length, length - 1)]?.focus()
                return
              }
              const arr = digits.slice()
              arr[i] = v
              const clean = set(arr.join(''))
              if (v && i < length - 1) refs.current[i + 1]?.focus()
              void clean
            }}
            onKeyDown={(e) => {
              if (e.key === 'Backspace' && !digits[i] && i > 0) {
                refs.current[i - 1]?.focus()
                const arr = digits.slice()
                arr[i - 1] = ''
                set(arr.join(''))
                e.preventDefault()
              } else if (e.key === 'ArrowLeft' && i > 0) refs.current[i - 1]?.focus()
              else if (e.key === 'ArrowRight' && i < length - 1) refs.current[i + 1]?.focus()
            }}
            onPaste={(e) => {
              const text = e.clipboardData.getData('text').replace(/\D/g, '')
              if (!text) return
              e.preventDefault()
              const clean = set(text)
              refs.current[Math.min(clean.length, length - 1)]?.focus()
            }}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="anim-rise-sm m-0 text-error" style={{ fontSize: 13 }}>
          {error}
        </p>
      )}
    </div>
  )
}

/* -------------------------------------------------------------- messages */

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'success' | 'error'; children: ReactNode }) {
  const styles = {
    info: 'bg-info-bg text-ink',
    success: 'bg-success-bg text-success',
    error: 'bg-error-bg text-error',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={clsx('anim-rise-sm rounded-lg', styles)} style={{ padding: '10px 14px', fontSize: 14, lineHeight: 1.5 }}>
      {children}
    </div>
  )
}

export function Muted({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <p className={clsx('m-0 text-body', center && 'text-center')} style={{ fontSize: 14, lineHeight: 1.55 }}>
      {children}
    </p>
  )
}

export function Hint({ children }: { children: ReactNode }) {
  return (
    <p className="m-0 text-quiet" style={{ fontSize: 13, lineHeight: 1.5 }}>
      {children}
    </p>
  )
}

/** "> taking you back _" with a sky progress bar: page-level waits. */
export function TypedPrompt({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <p className="m-0 font-bold text-ink" style={{ fontSize: 18, letterSpacing: '.04em' }} aria-live="polite">
        &gt; {text}
        <span aria-hidden="true" className="cursor-blink inline-block bg-ink" style={{ width: '.62em', height: '.1em', marginLeft: '.12em' }} />
      </p>
      <div className="relative overflow-hidden rounded-full bg-[#e7eef2]" style={{ width: 180, height: 3 }} aria-hidden="true">
        <span className="absolute inset-y-0 left-0 bg-sky rounded-full" style={{ width: '45%', animation: 'bar 1.2s ease-in-out infinite' }} />
      </div>
    </div>
  )
}

/** Countdown helper for "Resend code in 0:24". */
export function useCountdown(from: number | undefined, seconds: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(t)
  }, [])
  if (!from) return 0
  return Math.max(0, Math.ceil((from + seconds * 1000 - now) / 1000))
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Full-page wait with the typed prompt. */
export function Waiting({ text = 'one moment' }: { text?: string }) {
  return (
    <Layout band={false}>
      <TypedPrompt text={text} />
    </Layout>
  )
}
