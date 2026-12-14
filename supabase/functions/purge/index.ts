// Daily clean-up, called by pg_cron (see migrations). Idempotent and only
// acts on what is already due, so it needs no caller authentication:
// - accounts whose delete_after has passed: storage files removed, user deleted
//   (profiles, app_states and sync_items cascade);
// - per-app deletions older than 30 days: that app's files and rows removed.
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const APPS = ['vibeboard', 'nxt', 'remember']
const APP_GRACE_DAYS = 30

const admin = createClient(Deno.env.get('SUPABASE_URL')!, JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')!)['default'], {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function removeFolder(prefix: string) {
  for (;;) {
    const { data, error } = await admin.storage.from('sync').list(prefix, { limit: 1000 })
    if (error) throw error
    const files = (data ?? []).filter((f) => f.id).map((f) => `${prefix}/${f.name}`)
    if (files.length === 0) return
    const { error: rmError } = await admin.storage.from('sync').remove(files)
    if (rmError) throw rmError
    if (files.length < 1000) return
  }
}

Deno.serve(async () => {
  const now = new Date().toISOString()
  const appCutoff = new Date(Date.now() - APP_GRACE_DAYS * 24 * 60 * 60 * 1000).toISOString()
  const result = { accounts: 0, apps: 0, errors: 0 }

  const { data: due } = await admin.from('profiles').select('id').lte('delete_after', now).limit(100)
  for (const { id } of due ?? []) {
    try {
      for (const app of APPS) await removeFolder(`${id}/${app}`)
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) throw error
      result.accounts++
    } catch (e) {
      result.errors++
      console.error('account purge failed', id, e)
    }
  }

  const { data: apps } = await admin.from('app_states').select('user_id, app').lte('deleted_at', appCutoff).limit(500)
  for (const { user_id, app } of apps ?? []) {
    try {
      await removeFolder(`${user_id}/${app}`)
      const { error } = await admin.from('app_states').delete().eq('user_id', user_id).eq('app', app)
      if (error) throw error
      result.apps++
    } catch (e) {
      result.errors++
      console.error('app purge failed', user_id, app, e)
    }
  }

  return Response.json(result)
})
