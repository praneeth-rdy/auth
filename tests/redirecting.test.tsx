import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'

// Session state the test controls; re-rendering with a new profile object
// mimics the auth events that follow a Google sign-in.
let session: { loading: boolean; user: { id: string } | null; profile: { delete_after: string | null } | null }
vi.mock('@/lib/session', () => ({ useSession: () => session }))
vi.mock('@/ui/kit', () => ({
  Waiting: () => null,
  Layout: ({ children }: { children: unknown }) => children,
  Card: ({ children }: { children: unknown }) => children,
  Title: ({ children }: { children: unknown }) => children,
  Muted: ({ children }: { children: unknown }) => children,
  TypedPrompt: () => null,
}))

import { Redirecting } from '../src/pages/Redirecting'

describe('Redirecting', () => {
  const assign = vi.fn()
  beforeEach(() => {
    vi.useFakeTimers()
    sessionStorage.setItem('auth:return', 'https://nxt.praneeth-rdy.com/settings')
    Object.defineProperty(window, 'location', { configurable: true, value: { ...window.location, assign } })
    session = { loading: false, user: { id: 'u1' }, profile: { delete_after: null } }
  })
  afterEach(() => {
    vi.useRealTimers()
    assign.mockReset()
    sessionStorage.clear()
  })

  it('still returns to the app when the profile reloads during the redirect', () => {
    const view = render(<MemoryRouter><Redirecting /></MemoryRouter>)
    // Auth events reload the profile twice while the redirect is pending.
    session = { ...session, profile: { delete_after: null } }
    view.rerender(<MemoryRouter><Redirecting /></MemoryRouter>)
    session = { ...session, user: { id: 'u1' }, profile: { delete_after: null } }
    view.rerender(<MemoryRouter><Redirecting /></MemoryRouter>)
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    expect(assign).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledWith('https://nxt.praneeth-rdy.com/settings')
    expect(sessionStorage.getItem('auth:return')).toBeNull()
  })
})
