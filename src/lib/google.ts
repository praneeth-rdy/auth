// Google's own sign-in button (Google Identity Services). Google's popup then
// names auth.praneeth-rdy.com instead of the Supabase project address. The
// ID token it returns is handed to Supabase with signInWithIdToken. See
// docs/DECISIONS.md, "Google's own sign-in button".
//
// The script is loaded only on the pages that show the button, never in the
// apps. If it can't load (blocked, offline), the caller falls back to the
// redirect flow.
import { GOOGLE_CLIENT_ID } from '@/config'

const SCRIPT = 'https://accounts.google.com/gsi/client'

type CredentialResponse = { credential?: string }
type Gsi = {
  accounts: {
    id: {
      initialize(options: Record<string, unknown>): void
      renderButton(parent: HTMLElement, options: Record<string, unknown>): void
      cancel(): void
    }
  }
}
declare global {
  interface Window {
    google?: Gsi
  }
}

let loading: Promise<Gsi> | null = null

export function loadGsi(timeoutMs = 8000): Promise<Gsi> {
  if (window.google?.accounts?.id) return Promise.resolve(window.google)
  if (loading) return loading
  loading = new Promise<Gsi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT
    script.async = true
    const timer = setTimeout(() => fail(new Error('Google sign-in did not load')), timeoutMs)
    function fail(e: Error) {
      clearTimeout(timer)
      script.remove()
      loading = null
      reject(e)
    }
    script.onload = () => {
      clearTimeout(timer)
      if (window.google?.accounts?.id) resolve(window.google)
      else fail(new Error('Google sign-in did not load'))
    }
    script.onerror = () => fail(new Error('Google sign-in did not load'))
    document.head.appendChild(script)
  })
  return loading
}

/** A random nonce, and its SHA-256 hex digest. Google gets the digest, Supabase the raw value. */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  const raw = btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, '')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))
  const hashed = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
  return { raw, hashed }
}

/** Draws Google's button into `parent`; `onToken` gets the ID token once someone picks an account. */
export async function renderGoogleButton(
  parent: HTMLElement,
  onToken: (token: string, rawNonce: string) => void,
): Promise<void> {
  const [gsi, nonce] = await Promise.all([loadGsi(), makeNonce()])
  gsi.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce: nonce.hashed,
    callback: (res: CredentialResponse) => {
      if (res.credential) onToken(res.credential, nonce.raw)
    },
    auto_select: false,
    cancel_on_tap_outside: true,
    itp_support: true,
    use_fedcm_for_button: true,
  })
  gsi.accounts.id.renderButton(parent, {
    type: 'standard',
    theme: 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'rectangular',
    logo_alignment: 'center',
    width: Math.min(400, Math.max(200, Math.floor(parent.clientWidth))),
  })
}
