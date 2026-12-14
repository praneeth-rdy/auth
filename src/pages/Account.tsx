import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import clsx from 'clsx'
import { supabase } from '@/lib/supabase'
import { avatarUrl, displayName, useSession } from '@/lib/session'
import { appById } from '@/lib/apps'
import { friendly } from '@/lib/errors'
import { exportApp, exportFilename, formatDate, listAppStates, purgeDate, restoreAppData, saveJson, type AppState } from '@/lib/data'
import { DELETE_GRACE_DAYS } from '@/config'
import { Button, Field, Layout, Notice, Spinner } from '@/ui/kit'
import { Avatar } from './SignIn'

export function Section({ title, sub, children, danger = false }: { title: string; sub?: ReactNode; children: ReactNode; danger?: boolean }) {
  return (
    <section
      className={clsx('card flex flex-col gap-1.5 bg-white', !danger && 'anim-rise')}
      style={
        danger
          ? { border: '1px solid #F1C4BF', borderRadius: 14, padding: 28 }
          : { borderRadius: 14, boxShadow: '0 1px 2px rgba(19,19,19,.05),0 8px 28px rgba(19,19,19,.07)', padding: 28 }
      }
    >
      <h2 className={clsx('m-0 font-extrabold', danger ? 'text-error' : 'text-ink')} style={{ fontSize: 19, letterSpacing: '-.3px' }}>
        {title}
      </h2>
      {sub && (
        <p className="m-0 text-body" style={{ fontSize: 14, lineHeight: 1.55, marginBottom: 10 }}>
          {sub}
        </p>
      )}
      {children}
    </section>
  )
}

export function SmallButton({
  children,
  onClick,
  to,
  danger = false,
  busy = false,
  disabled = false,
}: {
  children: ReactNode
  onClick?: () => void
  to?: string
  danger?: boolean
  busy?: boolean
  disabled?: boolean
}) {
  const cls = clsx(
    'press inline-flex items-center gap-2 rounded-lg font-bold no-underline whitespace-nowrap bg-white cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed',
    danger ? 'text-error border border-[#F1C4BF] hover:text-error' : 'text-ink border border-rule hover:text-ink',
  )
  const style = { height: 36, padding: '0 14px', fontSize: 13.5 }
  if (to)
    return (
      <Link to={to} className={cls} style={style}>
        {children}
      </Link>
    )
  return (
    <button type="button" onClick={onClick} disabled={disabled || busy} aria-busy={busy || undefined} className={cls} style={style}>
      {busy && <Spinner size={14} />}
      {children}
    </button>
  )
}

export function Account() {
  const { user } = useSession()
  const navigate = useNavigate()
  const location = useLocation()
  const flash = (location.state as { notice?: string } | null)?.notice ?? null
  const [apps, setApps] = useState<AppState[] | null>(null)
  const [appsError, setAppsError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(flash)
  const [editing, setEditing] = useState(false)

  const load = useCallback(async () => {
    try {
      setApps(await listAppStates())
      setAppsError(null)
    } catch (e) {
      setAppsError(friendly(e).message)
    }
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  if (!user) return null
  const name = displayName(user)
  const providers = (user.app_metadata?.providers as string[] | undefined) ?? []
  const methods = [
    ...(user.user_metadata?.has_password ? ['Email and password'] : providers.includes('email') ? ['Email code'] : []),
    ...(providers.includes('google') ? ['Google'] : []),
    ...(providers.includes('azure') ? ['Microsoft'] : []),
  ]

  const download = async (app: AppState['app']) => {
    setBusy(`dl:${app}`)
    try {
      saveJson(exportFilename(app), await exportApp(app))
    } catch (e) {
      setNotice(friendly(e).message)
    }
    setBusy(null)
  }

  const restore = async (app: AppState['app']) => {
    setBusy(`rs:${app}`)
    try {
      await restoreAppData(app)
      await load()
      setNotice(`${appById(app)?.name ?? app} data restored.`)
    } catch (e) {
      setNotice(friendly(e).message)
    }
    setBusy(null)
  }

  const signOut = async (scope: 'local' | 'global') => {
    setBusy(scope)
    await supabase.auth.signOut({ scope })
    navigate('/', { replace: true })
  }

  return (
    <Layout
      align="start"
      right={
        <SmallButton onClick={() => signOut('local')} busy={busy === 'local'}>
          Sign out
        </SmallButton>
      }
    >
      <div className="w-full flex flex-col gap-5" style={{ maxWidth: 720 }}>
        <h1 className="m-0 font-extrabold text-ink" style={{ fontSize: 34, letterSpacing: '-.8px' }}>
          Your account
        </h1>
        {notice && <Notice tone="success">{notice}</Notice>}

        <Section title="Profile" sub="Used by every app you sign in to.">
          {editing ? (
            <EditName initial={name} onDone={() => setEditing(false)} />
          ) : (
            <div className="flex items-center gap-3.5">
              <Avatar name={name} photo={avatarUrl(user)} size={52} />
              <div className="flex-1 min-w-0 flex flex-col" style={{ lineHeight: 1.4 }}>
                <b className="text-ink truncate" style={{ fontSize: 16 }}>
                  {name}
                </b>
                <span className="text-quiet truncate" style={{ fontSize: 14 }}>
                  {user.email}
                </span>
              </div>
              <SmallButton onClick={() => setEditing(true)}>Edit</SmallButton>
            </div>
          )}
          {methods.length > 0 && (
            <p className="m-0 text-body" style={{ fontSize: 13, marginTop: 8 }}>
              Signs in with:{' '}
              {methods.map((m, i) => (
                <span key={m}>
                  {i > 0 && ', '}
                  <b className="text-ink">{m}</b>
                </span>
              ))}
            </p>
          )}
        </Section>

        <Section title="Apps and synced data" sub="Download or delete what one app has stored. Your account and the other apps are not affected.">
          {appsError && <Notice tone="error">{appsError}</Notice>}
          {!apps && !appsError && (
            <div className="flex items-center gap-2 text-quiet" style={{ fontSize: 14, padding: '10px 0' }}>
              <Spinner size={14} /> Loading
            </div>
          )}
          {apps?.length === 0 && (
            <p className="m-0 text-body border-t border-rule" style={{ fontSize: 14, padding: '14px 0 0' }}>
              No app has synced to this account yet. Turn on sync in an app's settings to see it here.
            </p>
          )}
          {apps?.map((s) => {
            const app = appById(s.app)
            if (!app) return null
            return (
              <div key={s.app} className="flex items-center gap-3.5 border-t border-rule flex-wrap" style={{ padding: '14px 0' }}>
                <img src={app.icon} alt="" style={{ width: 36, height: 36, borderRadius: 9 }} className="flex-none" />
                <div className="flex-1 min-w-0 flex flex-col" style={{ lineHeight: 1.35 }}>
                  <b className="text-ink" style={{ fontSize: 15 }}>
                    {app.name}
                  </b>
                  <span className={s.deleted_at ? 'text-error' : 'text-quiet'} style={{ fontSize: 13 }}>
                    {s.deleted_at ? `Deleted. You can restore it until ${formatDate(purgeDate(s.deleted_at))}.` : 'Synced with this account'}
                  </span>
                </div>
                <div className="flex gap-2 flex-wrap justify-end">
                  {s.deleted_at ? (
                    <SmallButton onClick={() => restore(s.app)} busy={busy === `rs:${s.app}`}>
                      Restore
                    </SmallButton>
                  ) : (
                    <>
                      <SmallButton onClick={() => download(s.app)} busy={busy === `dl:${s.app}`}>
                        Download
                      </SmallButton>
                      <SmallButton to={`/account/apps/${s.app}/delete`} danger>
                        Delete data
                      </SmallButton>
                    </>
                  )}
                </div>
              </div>
            )
          })}
          <p className="m-0 text-quiet" style={{ fontSize: 13, marginTop: 6 }}>
            New apps appear here when you first use them.
          </p>
        </Section>

        <Section title="Sessions" sub="Devices signed in to this account.">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <span className="text-body" style={{ fontSize: 14 }}>
              This device and others
            </span>
            <SmallButton onClick={() => signOut('global')} busy={busy === 'global'}>
              Sign out everywhere
            </SmallButton>
          </div>
        </Section>

        <Section danger title="Delete account" sub={`Deletes your account and the data every app has synced to it. You'll have ${DELETE_GRACE_DAYS} days to change your mind.`}>
          <div className="self-start" style={{ width: 220 }}>
            <Button variant="danger" onClick={() => navigate('/account/delete')}>
              Delete my account
            </Button>
          </div>
        </Section>
      </div>
    </Layout>
  )
}

function EditName({ initial, onDone }: { initial: string; onDone: () => void }) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError('Enter your name.')
      return
    }
    setBusy(true)
    const { error } = await supabase.auth.updateUser({ data: { full_name: name.trim() } })
    setBusy(false)
    if (error) {
      setError(friendly(error).message)
      return
    }
    onDone()
  }
  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <Field label="Name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={error} autoFocus />
      <div className="flex gap-2">
        <SmallButton onClick={onDone}>Cancel</SmallButton>
        <button
          type="submit"
          disabled={busy}
          className="press inline-flex items-center gap-2 rounded-lg font-bold bg-ink text-white border-0 cursor-pointer"
          style={{ height: 36, padding: '0 14px', fontSize: 13.5 }}
        >
          {busy && <Spinner size={14} />}
          Save
        </button>
      </div>
    </form>
  )
}
