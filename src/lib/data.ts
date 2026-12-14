import { supabase } from './supabase'
import { SUPABASE_URL, DELETE_GRACE_DAYS } from '@/config'
import type { AppId } from './apps'

export interface AppState {
  app: AppId
  first_synced_at: string
  last_synced_at: string
  deleted_at: string | null
}

export async function listAppStates(): Promise<AppState[]> {
  const { data, error } = await supabase.from('app_states').select('app, first_synced_at, last_synced_at, deleted_at').order('first_synced_at')
  if (error) throw error
  return (data ?? []) as AppState[]
}

/** Everything one app has synced, as a JSON-ready object (tombstones left out). */
export async function exportApp(app: AppId): Promise<unknown> {
  const items: unknown[] = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from('sync_items')
      .select('kind, id, data, updated_at')
      .eq('app', app)
      .eq('deleted', false)
      .order('kind')
      .order('id')
      .range(from, from + pageSize - 1)
    if (error) throw error
    items.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }

  const files: Record<string, unknown> = {}
  const { data: user } = await supabase.auth.getUser()
  const prefix = `${user.user?.id}/${app}`
  const { data: listed, error: listError } = await supabase.storage.from('sync').list(prefix, { limit: 1000 })
  if (listError) throw listError
  for (const f of listed ?? []) {
    if (!f.id) continue
    const { data: blob, error } = await supabase.storage.from('sync').download(`${prefix}/${f.name}`)
    if (error) throw error
    try {
      files[f.name] = JSON.parse(await blob.text())
    } catch {
      files[f.name] = await blob.text()
    }
  }

  return { app, exportedAt: new Date().toISOString(), source: 'auth.praneeth-rdy.com', items, files }
}

export function saveJson(filename: string, value: unknown): void {
  const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const exportFilename = (app: string) => `${app}-synced-data-${new Date().toISOString().slice(0, 10)}.json`

/** Deletes one app's synced data. Restorable for DELETE_GRACE_DAYS, then purged. */
export async function deleteAppData(app: AppId): Promise<void> {
  const { error } = await supabase.from('app_states').update({ deleted_at: new Date().toISOString() }).eq('app', app)
  if (error) throw error
}

export async function restoreAppData(app: AppId): Promise<void> {
  const { error } = await supabase.from('app_states').update({ deleted_at: null }).eq('app', app)
  if (error) throw error
}

export function purgeDate(deletedAt: string | Date): Date {
  return new Date(new Date(deletedAt).getTime() + DELETE_GRACE_DAYS * 24 * 60 * 60 * 1000)
}

export const formatDate = (d: Date | string) =>
  new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

/** Schedules account deletion (30-day grace) and signs out everywhere. */
export async function scheduleAccountDeletion(): Promise<{ delete_after: string; emailed: boolean }> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('not_signed_in')
  const res = await fetch(`${SUPABASE_URL}/functions/v1/account-delete`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (!res.ok) throw new Error(`account-delete ${res.status}`)
  const result = (await res.json()) as { delete_after: string; emailed: boolean }
  // The server revoked every session; clear this device's cookie too.
  await supabase.auth.signOut({ scope: 'local' })
  return result
}

export async function cancelAccountDeletion(userId: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ delete_after: null }).eq('id', userId)
  if (error) throw error
}
