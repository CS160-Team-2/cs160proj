import { test, expect } from '@playwright/test'

const API = 'http://localhost:5001'
const stamp = Date.now()

test('C10: after too many wrong passwords the sign-in page asks the customer to wait', async ({ page }) => {
  await page.goto('/login')
  const email = `nobody-${stamp}@example.test`
  for (let attempt = 1; attempt <= 8; attempt++) {
    await page.getByPlaceholder('Email').fill(email)
    await page.getByPlaceholder('Password').fill(`wrong-password-${attempt}`)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Invalid email or password')).toBeVisible()
  }

  await page.getByPlaceholder('Password').fill('one-more-try-9')
  await page.getByRole('button', { name: 'Sign in' }).click()

  await expect(page.getByText(/Too many failed sign-in attempts for this account\. Please wait \d+ minutes? and try again\./)).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
})

test('C10: a script cannot be saved as a name, and one saved earlier is shown as plain text', async ({ page }) => {
  const payload = '<img src=x onerror=alert(1)>'
  let dialogs = 0
  page.on('dialog', async (dialog) => { dialogs += 1; await dialog.dismiss() })

  await page.goto('/login')
  await page.getByRole('button', { name: 'New here? Create an account' }).click()
  await page.getByPlaceholder('Full name').fill(payload)
  await page.getByPlaceholder('Email').fill(`xss-${stamp}@example.test`)
  await page.getByPlaceholder(/Password/).fill('xss-test-pass-1')
  await page.getByRole('button', { name: /create account/i }).last().click()
  await expect(page.getByText('Enter your name without numbers or symbols.')).toBeVisible()

  // Names saved before the check could still hold markup, so hand the page one and make sure it stays text.
  const user = { user_id: 1, full_name: payload, email: 'old@example.test', role: 'customer' }
  await page.route('**/api/auth/me', (route) => route.fulfill({ json: { ok: true, user } }))
  await page.route('**/api/users/me/addresses', (route) => route.fulfill({ json: { ok: true, addresses: [] } }))
  await page.goto('/account')
  await expect(page.getByLabel('Full name')).toHaveValue(payload)
  expect(dialogs).toBe(0)
  expect(await page.locator('img[onerror]').count()).toBe(0)
})
