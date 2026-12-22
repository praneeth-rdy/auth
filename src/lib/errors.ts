import { AuthError } from '@supabase/supabase-js'

// Plain messages from the design ("Errors and edge states"). They say what
// happened and what to do next, and never reveal whether an account exists
// (except on sign-up, where the person is creating one).
export type ErrorKind =
  | 'credentials'
  | 'code_wrong'
  | 'code_expired'
  | 'rate_limited'
  | 'weak_password'
  | 'same_password'
  | 'suspended'
  | 'network'
  | 'unknown'

export interface FriendlyError {
  kind: ErrorKind
  message: string
}

export function friendly(err: unknown): FriendlyError {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { kind: 'network', message: "We couldn't reach the server. Check your connection and try again." }
  }
  const code = err instanceof AuthError ? (err.code ?? '') : ''
  const status = err instanceof AuthError ? err.status : undefined
  switch (code) {
    case 'invalid_credentials':
      return { kind: 'credentials', message: "That email and password don't match. Try again or reset your password." }
    case 'otp_expired':
      // Supabase reports both wrong and expired codes as otp_expired.
      return { kind: 'code_wrong', message: "That code isn't right, or it has expired. Check it, or send a new one." }
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
    case 'over_sms_send_rate_limit':
      return { kind: 'rate_limited', message: 'Too many tries. For your safety, wait a few minutes before trying again.' }
    case 'weak_password':
      return { kind: 'weak_password', message: 'This password is too weak. Try a short phrase of 3 or 4 words.' }
    case 'user_banned':
      return { kind: 'suspended', message: 'This account is suspended. Questions: contact@praneeth-rdy.com' }
    case 'same_password':
      return { kind: 'same_password', message: 'Choose a password you haven’t used here before.' }
  }
  if (status === 429) return { kind: 'rate_limited', message: 'Too many tries. For your safety, wait a few minutes before trying again.' }
  if (err instanceof TypeError || status === 0 || (status !== undefined && status >= 500)) {
    return { kind: 'network', message: "We couldn't reach the server. Check your connection and try again." }
  }
  return { kind: 'unknown', message: 'Something went wrong. Try again, or get help if it keeps happening.' }
}
