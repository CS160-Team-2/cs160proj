import { describe, expect, test } from 'vitest'
import { isPhoneNumber } from '../src/phoneRules'

describe('isPhoneNumber', () => {
  test.each(['(408) 555-0123', '408-555-0123', '408.555.0123', '408 555 0123', '4085550123', '+1 (408) 555-0199', ' 408-555-0123 '])(
    'accepts %s', (phone) => expect(isPhoneNumber(phone)).toBe(true))

  test.each(['anythingworks', '555-0100', '408-555-012', '408-555-01234', '000-000-0000', '408-ABC-0123', '40855501234567', ''])(
    'refuses %s', (phone) => expect(isPhoneNumber(phone)).toBe(false))
})
