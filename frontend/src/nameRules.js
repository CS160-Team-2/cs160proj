// True for a person's name: letters from any language plus name punctuation (Jr., O'Brien, Mary-Jane, Smith, III); no digits or symbols.
export const isPersonName = (value) => {
  const name = value.trim()
  return /\p{L}/u.test(name) && /^[\p{L}\p{M} .,'’‐‑·-]+$/u.test(name)
}
