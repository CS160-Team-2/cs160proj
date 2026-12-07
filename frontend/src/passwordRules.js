// What is wrong with a new password, or '' when it is fine; the server checks the same rules.
export const passwordProblem = (password) => {
  if (password.length < 8) return 'Password must be at least 8 characters'
  if (password.length > 128) return 'Password must be at most 128 characters'
  if (!password.trim()) return 'Password cannot be only spaces'
  if (password !== password.trim()) return 'Password cannot start or end with a space'
  return ''
}
