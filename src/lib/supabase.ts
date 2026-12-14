import { createBrowserClient } from '@supabase/ssr'
import { COOKIE_DOMAIN, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '@/config'

// The session lives in a cookie on .praneeth-rdy.com so every app subdomain
// can read it (see docs/DECISIONS.md, "Session sharing"). PKCE flow.
export const supabase = createBrowserClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  cookieOptions: {
    domain: COOKIE_DOMAIN,
    path: '/',
    sameSite: 'lax',
    secure: typeof location !== 'undefined' && location.protocol === 'https:',
  },
})
