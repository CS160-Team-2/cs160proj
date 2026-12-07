import { test, expect } from '@playwright/test'

const names = (page) => page.locator('a[href^="/item/"]').allInnerTexts()

test('ticking filters at once; they survive a product visit but not other pages', async ({ page }) => {
  await page.goto('/products')
  await expect(page.locator('a[href^="/item/"]').first()).toBeVisible()
  const all = (await names(page)).length
  const box = page.getByRole('checkbox').first()

  await box.check()
  await expect.poll(async () => (await names(page)).length).toBeLessThan(all)
  const filtered = await names(page)

  // Browser back
  await page.locator('a[href^="/item/"]').first().click()
  await expect(page).toHaveURL(/\/item\//)
  await page.goBack()
  await expect(box).toBeChecked()
  expect(await names(page)).toEqual(filtered)

  // The PRODUCTS link on a product page
  await page.locator('a[href^="/item/"]').first().click()
  await expect(page).toHaveURL(/\/item\//)
  await page.locator('div.fixed').getByRole('link', { name: 'PRODUCTS' }).click()
  await expect(box).toBeChecked()

  // Any other page forgets them
  await page.locator('div.fixed').getByRole('link', { name: 'HOME', exact: true }).first().click()
  await page.locator('div.fixed').getByRole('link', { name: 'PRODUCTS' }).click()
  await expect(box).not.toBeChecked()
  await expect.poll(async () => (await names(page)).length).toBe(all)
})
