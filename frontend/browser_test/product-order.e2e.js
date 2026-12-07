import { test, expect } from '@playwright/test'

// The product names in the order the Products page shows them.
async function shownOrder(page) {
  await page.goto('/products')
  const links = page.locator('a[href^="/item/"]')
  await expect(links.first()).toBeVisible()
  return (await links.allInnerTexts()).map((text) => text.split('\n')[0])
}

test('a guest keeps one order for the session; a new session gets another', async ({ page, browser }) => {
  const first = await shownOrder(page)
  await page.reload()
  expect(await shownOrder(page)).toEqual(first)

  // Coming back to the window reloads the product list; the order must not move.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await page.waitForTimeout(800)
  expect(await page.locator('a[href^="/item/"]').first().innerText()).toContain(first[0])

  const other = await browser.newContext()
  expect(await shownOrder(await other.newPage())).not.toEqual(first)
  await other.close()
})

test('a signed-in customer sees the same order after signing out and in again, even in a new browser', async ({ page, browser }) => {
  const signIn = async (target) => {
    await target.goto('/login')
    await target.getByPlaceholder('Email').fill('customer@ofs.test')
    await target.getByPlaceholder('Password').fill('customer-pass-1')
    await target.getByRole('button', { name: 'Sign in' }).click()
    await expect(target).not.toHaveURL(/\/login/)
  }

  await signIn(page)
  const mine = await shownOrder(page)
  await page.request.post('http://localhost:5001/api/auth/logout')
  await signIn(page)
  expect(await shownOrder(page)).toEqual(mine)

  const other = await browser.newContext()
  const otherPage = await other.newPage()
  await signIn(otherPage)
  expect(await shownOrder(otherPage)).toEqual(mine)
  await other.close()
})
