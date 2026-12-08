import { test, expect } from '@playwright/test'

const long = 'a'.repeat(150)
const product = {
  product_id: 999, name: long, description: 'b'.repeat(1500), category: 'Other', price: '1.00',
  unit_weight_lb: '1.00', image_key: 'apples', stock: 3, available: true,
}

// The product is only handed to the page, so nothing is added to the database.
test('very long words wrap and the product picture keeps its size', async ({ page }) => {
  await page.route('**/api/products', (route) => route.fulfill({ json: { ok: true, products: [product] } }))
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/item/999')
    const picture = page.getByRole('img', { name: long }).first()
    await expect(picture).toBeVisible()
    expect((await picture.boundingBox()).width).toBeGreaterThan(width > 600 ? 400 : 300)
    expect(await fits()).toBe(true)

    await page.goto('/products')
    await expect(page.locator('a[href="/item/999"]')).toBeVisible()
    expect(await fits()).toBe(true)
  }
})
