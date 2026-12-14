import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { supabase } from '@/lib/supabase'
import { useSession } from '@/lib/session'
import { APPS, appById, isAppId, type AppId } from '@/lib/apps'
import { friendly } from '@/lib/errors'
import {
  cancelAccountDeletion,
  deleteAppData,
  exportApp,
  exportFilename,
  formatDate,
  listAppStates,
  saveJson,
  scheduleAccountDeletion,
  type AppState,
} from '@/lib/data'
import { DELETE_GRACE_DAYS } from '@/config'
import { Button, ButtonLink, Card, Field, Hint, Layout, Muted, Notice, Spinner, Step, Title } from '@/ui/kit'
import { SmallButton } from './Account'

function TypeDelete({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string | null }) {
  return (
    <Field
      label="Type DELETE to confirm"
      name="confirm"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error}
    />
  )
}

/* Delete one app's synced data (restorable for 30 days). */
export function DeleteAppData() {
  const { app: param = '' } = useParams()
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState<'dl' | 'del' | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!isAppId(param)) return <Navigate to="/account" replace />
  const app = appById(param)!

  const remove = async (e: FormEvent) => {
    e.preventDefault()
    if (typed.trim() !== 'DELETE') return
    setBusy('del')
    setError(null)
    try {
      await deleteAppData(app.id)
      navigate('/account', { replace: true, state: { notice: `${app.name} data deleted. You can restore it for ${DELETE_GRACE_DAYS} days.` } })
    } catch (err) {
      setError(friendly(err).message)
      setBusy(null)
    }
  }

  return (
    <Layout back={{ to: '/account', label: 'Back to account' }}>
      <Card>
        <Title
          sub={`Everything ${app.name} has synced to your account is deleted. Your account, and your data in other apps, stay as they are. You can restore it for ${DELETE_GRACE_DAYS} days from your account page.`}
        >
          Delete {app.name} data
        </Title>
        <Button
          variant="secondary"
          loading={busy === 'dl'}
          onClick={async () => {
            setBusy('dl')
            try {
              saveJson(exportFilename(app.id), await exportApp(app.id))
            } catch (err) {
              setError(friendly(err).message)
            }
            setBusy(null)
          }}
        >
          Download {app.name} data first
        </Button>
        <form onSubmit={remove} className="flex flex-col gap-4">
          <TypeDelete value={typed} onChange={setTyped} />
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="danger" disabled={typed.trim() !== 'DELETE'} loading={busy === 'del'}>
            Delete {app.name} data
          </Button>
        </form>
        <Hint>Data saved in {app.name} on your devices stays there.</Hint>
      </Card>
    </Layout>
  )
}

/* Delete account, step 1: download. */
export function DeleteExport() {
  const navigate = useNavigate()
  const [apps, setApps] = useState<AppState[] | null>(null)
  const [state, setState] = useState<Record<string, 'idle' | 'busy' | 'done'>>({})
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    listAppStates()
      .then((all) => setApps(all.filter((a) => !a.deleted_at)))
      .catch((e) => setError(friendly(e).message))
  }, [])

  const download = async (app: AppId) => {
    setState((s) => ({ ...s, [app]: 'busy' }))
    try {
      saveJson(exportFilename(app), await exportApp(app))
      setState((s) => ({ ...s, [app]: 'done' }))
    } catch (e) {
      setError(friendly(e).message)
      setState((s) => ({ ...s, [app]: 'idle' }))
    }
  }

  const downloadAll = async () => {
    if (!apps) return
    setState(Object.fromEntries(apps.map((a) => [a.app, 'busy'])))
    try {
      const all: Record<string, unknown> = {}
      for (const a of apps) all[a.app] = await exportApp(a.app)
      saveJson(exportFilename('all-apps'), { exportedAt: new Date().toISOString(), source: 'auth.praneeth-rdy.com', apps: all })
      setState(Object.fromEntries(apps.map((a) => [a.app, 'done'])))
    } catch (e) {
      setError(friendly(e).message)
      setState({})
    }
  }

  return (
    <Layout back={{ to: '/account', label: 'Back to account' }}>
      <Card>
        <Step n={1} of={2} label="Download your data" />
        <Title sub={`Download a copy of what each app has stored. It's optional, but after ${DELETE_GRACE_DAYS} days it can't be recovered.`}>
          Before you go
        </Title>
        {error && <Notice tone="error">{error}</Notice>}
        {!apps && !error && (
          <div className="flex items-center gap-2 text-quiet" style={{ fontSize: 14 }}>
            <Spinner size={14} /> Loading
          </div>
        )}
        {apps?.length === 0 && <Muted>No app has synced data to this account, so there's nothing to download.</Muted>}
        {apps && apps.length > 0 && (
          <div className="flex flex-col">
            {apps.map((s) => {
              const app = appById(s.app)!
              const st = state[s.app] ?? 'idle'
              return (
                <div key={s.app} className="flex items-center gap-3 border-t border-rule" style={{ padding: '12px 0' }}>
                  <img src={app.icon} alt="" style={{ width: 32, height: 32, borderRadius: 8 }} />
                  <div className="flex-1 min-w-0 flex flex-col" style={{ lineHeight: 1.35 }}>
                    <b className="text-ink" style={{ fontSize: 15 }}>
                      {app.name}
                    </b>
                    <span className="text-quiet" style={{ fontSize: 13 }}>
                      Synced with this account
                    </span>
                  </div>
                  {st === 'done' ? (
                    <span className="text-success font-bold" style={{ fontSize: 13.5 }}>
                      Downloaded
                    </span>
                  ) : (
                    <SmallButton onClick={() => download(s.app)} busy={st === 'busy'}>
                      {st === 'busy' ? 'Preparing' : 'Download'}
                    </SmallButton>
                  )}
                </div>
              )
            })}
            <div className="border-t border-rule" style={{ paddingTop: 14 }}>
              <Button variant="secondary" onClick={downloadAll} loading={Object.values(state).includes('busy')}>
                Download everything
              </Button>
            </div>
          </div>
        )}
        <Button onClick={() => navigate('/account/delete/confirm')}>Continue</Button>
        <Muted center>
          Changed your mind?{' '}
          <Link to="/account" className="font-bold">
            Keep my account
          </Link>
        </Muted>
      </Card>
    </Layout>
  )
}

/* Delete account, step 2: type DELETE. */
export function DeleteConfirm() {
  const navigate = useNavigate()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const others = APPS.map((a) => a.name).join(', ')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (typed.trim() !== 'DELETE') return
    setBusy(true)
    setError(null)
    try {
      const { delete_after, emailed } = await scheduleAccountDeletion()
      navigate(`/account/deleted?on=${encodeURIComponent(delete_after)}${emailed ? '&emailed=1' : ''}`, { replace: true })
    } catch (err) {
      setError(friendly(err).message)
      setBusy(false)
    }
  }

  return (
    <Layout back={{ to: '/account/delete', label: 'Back' }}>
      <Card>
        <Step n={2} of={2} label="Confirm" />
        <Title
          sub={`Your account and everything synced from ${others} and any other app are deleted. You're signed out on every device now. For ${DELETE_GRACE_DAYS} days, signing in again cancels the deletion. After that it's permanent.`}
        >
          Delete your account?
        </Title>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <TypeDelete value={typed} onChange={setTyped} />
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" variant="danger" disabled={typed.trim() !== 'DELETE'} loading={busy}>
            Delete my account
          </Button>
          <Hint>The button turns on once you've typed DELETE.</Hint>
        </form>
        <Muted center>
          <Link to="/account" className="font-bold">
            Keep my account
          </Link>
        </Muted>
      </Card>
    </Layout>
  )
}

/* After scheduling: signed out everywhere. */
export function DeleteScheduled() {
  const [params] = useSearchParams()
  const on = params.get('on')
  const date = on && !Number.isNaN(Date.parse(on)) ? formatDate(on) : null
  return (
    <Layout>
      <Card>
        <Title
          sub={
            <>
              {date ? (
                <>
                  On <strong className="text-ink">{date}</strong>.{' '}
                </>
              ) : null}
              You've been signed out everywhere.
            </>
          }
        >
          Your account will be deleted
        </Title>
        <Muted>
          Changed your mind? Sign in before then and we'll cancel the deletion.
          {params.get('emailed') ? " We've emailed you this too." : ''}
        </Muted>
        <ButtonLink to="/">Sign in to cancel</ButtonLink>
      </Card>
    </Layout>
  )
}

/* Signed in during the 30-day grace period. */
export function DeletionPending() {
  const { user, profile, refreshProfile } = useSession()
  const navigate = useNavigate()
  const [busy, setBusy] = useState<'keep' | 'out' | null>(null)
  const [error, setError] = useState<string | null>(null)
  if (!user || !profile?.delete_after) return null

  return (
    <Layout>
      <Card>
        <Title
          sub={
            <>
              It will be deleted on <strong className="text-ink">{formatDate(profile.delete_after)}</strong>, with everything your apps have synced.
            </>
          }
        >
          Your account is set to be deleted
        </Title>
        {error && <Notice tone="error">{error}</Notice>}
        <Button
          loading={busy === 'keep'}
          onClick={async () => {
            setBusy('keep')
            try {
              await cancelAccountDeletion(user.id)
              await refreshProfile()
              navigate('/redirecting', { replace: true })
            } catch (e) {
              setError(friendly(e).message)
              setBusy(null)
            }
          }}
        >
          Keep my account
        </Button>
        <Button
          variant="secondary"
          loading={busy === 'out'}
          onClick={async () => {
            setBusy('out')
            await supabase.auth.signOut({ scope: 'local' })
            navigate('/', { replace: true })
          }}
        >
          Continue deleting and sign out
        </Button>
        <Hint>Keeping it restores everything as it was.</Hint>
      </Card>
    </Layout>
  )
}
