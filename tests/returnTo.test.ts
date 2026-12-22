import { describe, expect, it } from 'vitest'
import { safeReturn } from '../src/lib/returnTo'

describe('safeReturn', () => {
  it('accepts the apps', () => {
    expect(safeReturn('https://nxt.praneeth-rdy.com/settings')).toBe('https://nxt.praneeth-rdy.com/settings')
    expect(safeReturn('https://vibeboard.praneeth-rdy.com/b/abc?x=1')).toBe('https://vibeboard.praneeth-rdy.com/b/abc?x=1')
    expect(safeReturn('https://remember.praneeth-rdy.com/')).toBe('https://remember.praneeth-rdy.com/')
  })
  it('accepts the admin panel', () => {
    expect(safeReturn('https://admin.praneeth-rdy.com/users')).toBe('https://admin.praneeth-rdy.com/users')
  })
  it('rejects anything else', () => {
    for (const bad of [
      'https://evil.com',
      'https://nxt.praneeth-rdy.com.evil.com/',
      'http://nxt.praneeth-rdy.com/',
      'https://cvbuddy.praneeth-rdy.com/',
      'http://admin.praneeth-rdy.com/',
      'https://admin.praneeth-rdy.com.evil.com/',
      'javascript:alert(1)',
      '//evil.com',
      '/account',
      'https://praneeth-rdy.com@evil.com/',
      '',
      null,
    ]) expect(safeReturn(bad as string | null)).toBeNull()
  })
  it('rejects localhost', () => {
    expect(safeReturn('http://localhost:5173/')).toBeNull()
    expect(safeReturn('http://127.0.0.1:5180/')).toBeNull()
  })
})
