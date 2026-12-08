// A 10-digit US number: (408) 555-0123, 408-555-0123, 408.555.0123, 4085550123, with or without +1; the server checks the same.
const PHONE = /^(\+?1[ .-]?)?(\([2-9]\d{2}\)|[2-9]\d{2})[ .-]?[2-9]\d{2}[ .-]?\d{4}$/

export const isPhoneNumber = (value) => PHONE.test(value.trim())

export const PHONE_HINT = 'Enter a 10-digit US phone number, like (408) 555-0123.'
