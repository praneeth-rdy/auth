// Supabase project and publishable key come from the environment: .env.local
// when developing (see .env.example), GitHub repo secrets in CI. Only the
// publishable key belongs here, never a secret key: row-level security
// protects every row (see supabase/migrations).
function env(name: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_PUBLISHABLE_KEY'): string {
  const value = import.meta.env[name]
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`)
  return value
}
export const SUPABASE_URL = env('VITE_SUPABASE_URL')
export const SUPABASE_PUBLISHABLE_KEY = env('VITE_SUPABASE_PUBLISHABLE_KEY')

export const SITE_URL = 'https://auth.praneeth-rdy.com'

// The session cookie is shared by every *.praneeth-rdy.com app. Locally it
// stays on the dev host.
export const COOKIE_DOMAIN: string | undefined =
  typeof location !== 'undefined' && /(^|\.)praneeth-rdy\.com$/.test(location.hostname) ? '.praneeth-rdy.com' : undefined

export const HELP_EMAIL = 'contact@praneeth-rdy.com'

// Microsoft stays hidden until a Microsoft Entra app is configured in Supabase.
export const PROVIDERS = { google: true, microsoft: false } as const

// Public OAuth client ID (not a secret) of "auth.praneeth-rdy.com (Supabase)"
// in Google Cloud project praneeth-rdy-auth. It must also be in Supabase's
// Google provider "Client IDs" so Supabase accepts its ID tokens.
export const GOOGLE_CLIENT_ID = '490135758153-o2o359jusij39n98klhnaknsbetpmqm9.apps.googleusercontent.com'

// Proposed defaults from the design, matched to the Supabase Auth settings.
export const CODE_LENGTH = 6
export const CODE_VALID_MINUTES = 10
export const RESEND_AFTER_SECONDS = 30
export const DELETE_GRACE_DAYS = 30
