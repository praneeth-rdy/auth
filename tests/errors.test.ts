import { AuthApiError } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { friendly } from '../src/lib/errors'

describe('friendly', () => {
  it('tells a suspended person their account is suspended', () => {
    const err = new AuthApiError('User is banned', 400, 'user_banned')
    expect(friendly(err)).toEqual({ kind: 'suspended', message: 'This account is suspended. Questions: contact@praneeth-rdy.com' })
  })
})
