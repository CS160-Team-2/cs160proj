import { describe, expect, test } from 'vitest'
import { isPersonName } from '../src/nameRules'

describe('isPersonName', () => {
  test.each([
    'Anna Rivera', 'John Smith Jr.', 'Smith, John Jr.', 'Henry Ford III', 'Dr. J. R. R. Tolkien', "Sinead O'Brien",
    'Sinead O’Brien', 'Mary-Jane Watson', 'José Núñez', 'Nguyễn Thị Minh', '李小龙', 'Cher', '  Anna Rivera  ',
  ])('accepts %s', (name) => expect(isPersonName(name)).toBe(true))

  test.each([
    '21342137o492421342', '12345', 'Anna2', '!!!!!', '@@##$$', '...', "-'-", '', '   ', 'Anna_Rivera', '<b>Anna</b>',
  ])('refuses %s', (name) => expect(isPersonName(name)).toBe(false))
})
