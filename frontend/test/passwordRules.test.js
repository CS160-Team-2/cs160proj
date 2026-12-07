import { describe, expect, test } from 'vitest'
import { passwordProblem } from '../src/passwordRules'

describe('passwordProblem', () => {
  test.each(['abcdefgh', 'correct horse battery', 'p'.repeat(128)])('accepts %s', (password) => expect(passwordProblem(password)).toBe(''))

  test.each([
    ['short77', 'at least 8'], ['        ', 'only spaces'], [' leading-space', 'start or end'],
    ['trailing-space ', 'start or end'], ['p'.repeat(129), 'at most 128'],
  ])('refuses %s', (password, reason) => expect(passwordProblem(password)).toContain(reason))
})
