import { describe, expect, it } from 'vitest'
import { checkPassword } from '../src/lib/password'

describe('checkPassword', () => {
  it('needs 8 characters', () => {
    expect(checkPassword('short1!').long).toBe(false)
    expect(checkPassword('long enough phrase').ok).toBe(true)
  })
  it('rejects common passwords', () => {
    expect(checkPassword('password123').notCommon).toBe(false)
    expect(checkPassword('Password123').notCommon).toBe(false)
  })
  it('rejects the email or its local part', () => {
    expect(checkPassword('someone@example.com', 'someone@example.com').notEmail).toBe(false)
    expect(checkPassword('someonelong', 'someonelong@example.com').notEmail).toBe(false)
    expect(checkPassword('quiet harbour lamp', 'someone@example.com').ok).toBe(true)
  })
  it('rates strength', () => {
    expect(checkPassword('abcdefgh').strength).toBe(1)
    expect(checkPassword('quiet harbour lamp tree').label).toBe('Strong')
  })
})
