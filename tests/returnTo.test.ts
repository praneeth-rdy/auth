import { describe, expect, it } from 'vitest'
import { safeReturn } from '../src/lib/returnTo'

describe('safeReturn', () => {
  it('accepts the apps', () => {
    expect(safeReturn('https://nxt.praneeth-rdy.com/settings', false)).toBe('https://nxt.praneeth-rdy.com/settings')
    expect(safeReturn('https://vibeboard.praneeth-rdy.com/b/abc?x=1', false)).toBe('https://vibeboard.praneeth-rdy.com/b/abc?x=1')
    expect(safeReturn('https://remember.praneeth-rdy.com/', false)).toBe('https://remember.praneeth-rdy.com/')
  })
  it('rejects anything else', () => {
    for (const bad of [
      'https://evil.com',
      'https://nxt.praneeth-rdy.com.evil.com/',
      'http://nxt.praneeth-rdy.com/',
      'https://cvbuddy.praneeth-rdy.com/',
      'javascript:alert(1)',
      '//evil.com',
      '/account',
      'https://praneeth-rdy.com@evil.com/',
      '',
      null,
    ]) expect(safeReturn(bad as string | null, false)).toBeNull()
  })
  it('allows localhost only in development', () => {
    expect(safeReturn('http://localhost:5173/', false)).toBeNull()
    expect(safeReturn('http://localhost:5173/', true)).toBe('http://localhost:5173/')
  })
})
