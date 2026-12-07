import { test, expect } from '@playwright/test'

// Bad names are refused in the browser, so no order or guest account is ever created by this test.
test('the name on the card cannot be numbers or symbols', async ({ page }) => {
  // Show the built-in card form even on a machine where Stripe is switched on.
  await page.route('**/api/payments/config', (route) => route.fulfill({ json: { ok: true, gateway: 'fake', currency: 'usd' } }))
  const writes = []
  page.on('request', (request) => { if (/\/api\/(orders$|checkout\/guest)/.test(request.url())) writes.push(request.url()) })

  await page.goto('/item/1')
  await page.getByRole('button', { name: 'ADD TO CART' }).click()
  await expect(page.getByText('Added 1 to your cart.')).toBeVisible()
  await page.goto('/checkout')
  await page.getByPlaceholder('First name').fill('Anna')
  await page.getByPlaceholder('Last name').fill('Tester')
  await page.getByPlaceholder('Email address').fill('card-name@example.test')
  await page.getByPlaceholder('Phone number').fill('408 555 0123')
  await page.getByPlaceholder('Street address').fill('1 Washington Sq')
  await page.getByPlaceholder('City').fill('San Jose')
  await page.getByPlaceholder('ZIP').fill('95192')
  await page.getByPlaceholder('Card number').fill('4242 4242 4242 4242')
  await page.getByPlaceholder('MM/YY').fill('12/34')
  await page.getByPlaceholder('CVC').fill('123')

  for (const name of ['21342137o492421342', '12345', '@@##$$']) {
    await page.getByPlaceholder('Name on card').fill(name)
    await page.getByRole('button', { name: 'PLACE ORDER' }).click()
    await expect(page.getByText('Enter the name as it appears on the card, without numbers or symbols.')).toBeVisible()
  }
  expect(writes).toEqual([])
})
