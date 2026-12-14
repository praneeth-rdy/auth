// Schedules deletion of the caller's account (30-day grace), signs them out
// on every device, and emails a confirmation. Signing in again within 30 days
// lets them cancel (the auth site clears profiles.delete_after).
// The purge function deletes the account once delete_after has passed.
import { withSupabase } from 'npm:@supabase/server@1.10.0'
import { corsHeaders } from '../_shared/cors.ts'

const GRACE_DAYS = 30
const FROM = 'praneeth-rdy <no-reply@praneeth-rdy.com>'

const handler = withSupabase({ auth: 'user' }, async (req, ctx) => {
  const userId = ctx.userClaims?.id
  const email = ctx.userClaims?.email
  if (!userId) return Response.json({ error: 'not_signed_in' }, { status: 401, headers: corsHeaders(req) })

  const deleteAfter = new Date(Date.now() + GRACE_DAYS * 24 * 60 * 60 * 1000)

  const { error: updateError } = await ctx.supabaseAdmin
    .from('profiles')
    .update({ delete_after: deleteAfter.toISOString() })
    .eq('id', userId)
  if (updateError) {
    console.error('schedule failed', updateError.message)
    return Response.json({ error: 'schedule_failed' }, { status: 500, headers: corsHeaders(req) })
  }

  // Sign out everywhere: revokes every refresh token for this user.
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { error: signOutError } = await ctx.supabaseAdmin.auth.admin.signOut(jwt, 'global')
  if (signOutError) console.error('global sign-out failed', signOutError.message)

  let emailed = false
  const resendKey = Deno.env.get('RESEND_API_KEY')
  if (resendKey && email) {
    const when = deleteAfter.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    const text = [
      'Your praneeth-rdy account is set to be deleted.',
      '',
      `It will be deleted on ${when}, with everything your apps have synced to it.`,
      "You've been signed out on every device.",
      '',
      'Changed your mind? Sign in at https://auth.praneeth-rdy.com before then and choose "Keep my account".',
      '',
      "Data saved in each app's browser storage is not affected.",
      'Questions: contact@praneeth-rdy.com',
    ].join('\n')
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [email], subject: 'Your account will be deleted', text }),
    })
    emailed = res.ok
    if (!res.ok) console.error('email failed', res.status, await res.text())
  }

  return Response.json({ delete_after: deleteAfter.toISOString(), emailed }, { headers: corsHeaders(req) })
})

Deno.serve((req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders(req) })
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: corsHeaders(req) })
  return handler(req)
})
