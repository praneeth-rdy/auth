// The admin panel's server (admin.praneeth-rdy.com). Every request:
// 1. needs a valid user JWT (withSupabase auth: 'user');
// 2. is checked for the admin role, read fresh from auth.users
//    (app_metadata.roles contains "admin"), never from the token alone;
// 3. runs with the service key, which never leaves this function.
//
// Metadata only: the database functions it calls return counts, dates and
// sizes. Board, task and card content is never read into a response.
import { withSupabase } from 'npm:@supabase/server@1.10.0'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

const ORIGIN = 'https://admin.praneeth-rdy.com'
const AUTH_SITE = 'https://auth.praneeth-rdy.com'
const FROM = 'praneeth-rdy <no-reply@praneeth-rdy.com>'
const HELP = 'contact@praneeth-rdy.com'
const GRACE_DAYS = 30
const DAY = 24 * 60 * 60 * 1000
const FOREVER = '876000h' // Supabase bans by duration; 100 years stands for "until unsuspended".

const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  Vary: 'Origin',
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })
const fail = (error: string, status = 400) => json({ error }, status)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const APP = /^[a-z][a-z0-9_]{0,40}$/
const STATUSES = new Set(['active', 'unverified', 'suspended', 'pending'])

type Body = Record<string, unknown>
const str = (v: unknown, max = 200) => (typeof v === 'string' && v.length <= max ? v : undefined)

async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const key = Deno.env.get('RESEND_API_KEY')
  if (!key) return false
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to: [to], subject, text }),
  })
  if (!res.ok) console.error('email failed', res.status, await res.text())
  return res.ok
}

const longDate = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

async function rpc(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}) {
  const { data, error } = await db.rpc(fn, args)
  if (error) throw new Error(`${fn}: ${error.message}`)
  return data
}

/** Loads the target account, or null. */
async function target(db: SupabaseClient, id: unknown) {
  if (typeof id !== 'string' || !UUID.test(id)) return null
  const { data, error } = await db.auth.admin.getUserById(id)
  if (error || !data.user) return null
  return data.user
}

const handler = withSupabase({ auth: 'user' }, async (req, ctx) => {
  const db = ctx.supabaseAdmin as SupabaseClient
  const callerId = ctx.userClaims?.id
  if (!callerId) return fail('not_signed_in', 401)

  // The role check, on every request, from the database rather than the token.
  const { data: me, error: meError } = await db.auth.admin.getUserById(callerId)
  const roles = me?.user?.app_metadata?.roles
  if (meError || !Array.isArray(roles) || !roles.includes('admin')) return fail('not_admin', 403)

  let body: Body
  try {
    body = (await req.json()) as Body
  } catch {
    return fail('bad_request')
  }

  try {
    switch (body.action) {
      case 'me':
        return json({ email: me.user.email })

      case 'overview':
        return json(await rpc(db, 'admin_overview'))

      case 'users': {
        const status = str(body.status, 20)
        const app = str(body.app, 41)
        const provider = str(body.provider, 40)
        const page = Number.isInteger(body.page) && (body.page as number) > 0 ? Math.min(body.page as number, 1_000_000) : 1
        return json(
          await rpc(db, 'admin_users', {
            p_search: str(body.search, 200)?.trim() || null,
            p_status: status && STATUSES.has(status) ? status : null,
            p_app: app && APP.test(app) ? app : null,
            p_provider: provider && APP.test(provider) ? provider : null,
            p_page: page,
          }),
        )
      }

      case 'user': {
        if (typeof body.id !== 'string' || !UUID.test(body.id)) return fail('not_found', 404)
        const user = await rpc(db, 'admin_user', { p_id: body.id })
        return user ? json(user) : fail('not_found', 404)
      }
    }

    // Everything below acts on one account.
    const user = await target(db, body.id)
    if (!user) return fail('not_found', 404)
    const destructive = ['suspend', 'delete_account', 'delete_app'].includes(String(body.action))
    if (destructive && user.id === callerId) return fail('not_on_self', 400)

    switch (body.action) {
      case 'suspend': {
        // `days` is 7, 30 or null ("until unsuspended"). An undo may instead
        // pass the original `until` (in the future, at most 31 days ahead).
        let until: Date | null
        if (typeof body.until === 'string') {
          const t = Date.parse(body.until)
          if (!Number.isFinite(t) || t <= Date.now() || t > Date.now() + 31 * DAY) return fail('bad_request')
          until = new Date(t)
        } else if (body.days === 7 || body.days === 30) {
          until = new Date(Date.now() + body.days * DAY)
        } else if (body.days === null) {
          until = null
        } else {
          return fail('bad_request')
        }
        const reason = str(body.reason, 200) ?? null
        // Row first, so sync stops even if the ban step fails; then the ban; then sessions.
        await rpc(db, 'admin_set_suspension', { p_id: user.id, p_until: until?.toISOString() ?? null, p_reason: reason })
        const hours = until ? `${Math.ceil((until.getTime() - Date.now()) / 3600000)}h` : FOREVER
        const { error } = await db.auth.admin.updateUserById(user.id, { ban_duration: hours })
        if (error) throw error
        await rpc(db, 'admin_sign_out', { p_id: user.id })
        return json({ ok: true, until: until?.toISOString() ?? null })
      }

      case 'unsuspend': {
        // Row first, so a failed ban lift still shows as suspended and can be retried.
        await rpc(db, 'admin_clear_suspension', { p_id: user.id })
        const { error } = await db.auth.admin.updateUserById(user.id, { ban_duration: 'none' })
        if (error) throw error
        return json({ ok: true })
      }

      case 'sign_out': {
        const sessions = await rpc(db, 'admin_sign_out', { p_id: user.id })
        return json({ ok: true, sessions })
      }

      case 'reset_password': {
        if (!user.email) return fail('no_email')
        const sent = await sendEmail(
          user.email,
          'Reset your password',
          [
            'We were asked to send you a password reset for your praneeth-rdy account.',
            '',
            `To choose a new password, go to ${AUTH_SITE}/forgot and enter this email. We'll send you a 6-digit code to use there.`,
            '',
            "If you weren't expecting this, you can ignore it. Your password hasn't changed.",
            `Questions: ${HELP}`,
          ].join('\n'),
        )
        return sent ? json({ ok: true }) : fail('email_failed', 502)
      }

      case 'resend_verification': {
        if (!user.email) return fail('no_email')
        if (user.email_confirmed_at) return fail('already_verified')
        const sent = await sendEmail(
          user.email,
          'Finish setting up your account',
          [
            "Your praneeth-rdy account isn't verified yet.",
            '',
            `To finish, go to ${AUTH_SITE}/signup, enter this email and type the 6-digit code we send you.`,
            '',
            "If you didn't sign up, you can ignore this.",
            `Questions: ${HELP}`,
          ].join('\n'),
        )
        return sent ? json({ ok: true }) : fail('email_failed', 502)
      }

      case 'delete_account': {
        // The same type-to-confirm the dialog asks for, checked here too.
        if (typeof body.confirm !== 'string' || body.confirm !== user.email) return fail('confirm_mismatch')
        const deleteAfter = new Date(Date.now() + GRACE_DAYS * DAY)
        const { error } = await db.from('profiles').upsert({ id: user.id, delete_after: deleteAfter.toISOString() })
        if (error) throw error
        await rpc(db, 'admin_sign_out', { p_id: user.id })
        const emailed = user.email
          ? await sendEmail(
              user.email,
              'Your account will be deleted',
              [
                'Your praneeth-rdy account is set to be deleted.',
                '',
                `It will be deleted on ${longDate(deleteAfter)}, with everything your apps have synced to it.`,
                "You've been signed out on every device.",
                '',
                `Want to keep it? Sign in at ${AUTH_SITE} before then and choose "Keep my account".`,
                '',
                "Data saved in each app's browser storage is not affected.",
                `Questions: ${HELP}`,
              ].join('\n'),
            )
          : false
        return json({ ok: true, delete_after: deleteAfter.toISOString(), emailed })
      }

      case 'restore_account': {
        const { error } = await db.from('profiles').update({ delete_after: null }).eq('id', user.id)
        if (error) throw error
        return json({ ok: true })
      }

      case 'delete_app':
      case 'restore_app': {
        const app = str(body.app, 41)
        if (!app || !APP.test(app)) return fail('bad_request')
        if (body.action === 'delete_app' && (typeof body.confirm !== 'string' || body.confirm !== user.email)) {
          return fail('confirm_mismatch')
        }
        const deletedAt = body.action === 'delete_app' ? new Date().toISOString() : null
        const { data, error } = await db
          .from('app_states')
          .update({ deleted_at: deletedAt })
          .eq('user_id', user.id)
          .eq('app', app)
          .select('app')
        if (error) throw error
        if (!data?.length) return fail('not_found', 404)
        return json({ ok: true, deleted_at: deletedAt })
      }
    }
    return fail('unknown_action')
  } catch (e) {
    console.error('admin action failed', body.action, e instanceof Error ? e.message : e)
    return fail('server_error', 500)
  }
})

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: cors })
  return handler(req)
})
