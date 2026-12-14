// Small per-tab state for multi-step flows (survives a refresh mid-flow).
const KEY = 'auth:flow'

export interface FlowState {
  name?: string
  email?: string
  /** When the last code was sent (ms), for the resend timer. */
  sentAt?: number
}

export function readFlow(): FlowState {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as FlowState
  } catch {
    return {}
  }
}

export function writeFlow(patch: FlowState): FlowState {
  const next = { ...readFlow(), ...patch }
  sessionStorage.setItem(KEY, JSON.stringify(next))
  return next
}

export function clearFlow(): void {
  sessionStorage.removeItem(KEY)
}

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
