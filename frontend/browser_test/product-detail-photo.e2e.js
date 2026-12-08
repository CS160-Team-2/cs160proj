import { test, expect } from '@playwright/test'

test('an uploaded product photo stays visible beside a long description', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  const filename = '0123456789abcdef0123456789abcdef.png'
  const product = {
    product_id: 1, name: 'Uploaded Apple', category: 'Fruits', price: '2.50',
    unit_weight_lb: '1.00', description: 'a'.repeat(2000), stock: 5, available: true,
    image_key: `upload:${filename}`,
  }
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jHuoAAAAASUVORK5CYII=',
    'base64',
  )
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const headers = {
      'Access-Control-Allow-Origin': new URL(page.url()).origin,
      'Access-Control-Allow-Credentials': 'true',
    }
    if (path === `/api/product-images/${filename}`) {
      return route.fulfill({ headers, contentType: 'image/png', body: png })
    }
    if (path === '/api/products') return route.fulfill({ headers, json: { products: [product] } })
    if (path === '/api/auth/me') return route.fulfill({ headers, json: { user: null } })
    if (path === '/api/cart') {
      return route.fulfill({ headers, json: { cart: { items: [], item_count: 0 } } })
    }
    return route.fallback()
  })

  await page.goto('/products')
  const card = page.getByRole('link', { name: /Uploaded Apple/ })
  const cardPhoto = card.getByRole('img', { name: product.name })
  await expect(cardPhoto).toHaveJSProperty('naturalWidth', 1)
  const imageUrl = await cardPhoto.getAttribute('src')

  await card.click()
  await expect(page).toHaveURL(/\/item\/1$/)
  const detailPhoto = page.getByRole('img', { name: product.name })
  await expect(detailPhoto).toHaveAttribute('src', imageUrl)
  await expect(detailPhoto).toHaveJSProperty('naturalWidth', 1)
  expect((await detailPhoto.boundingBox()).width).toBeGreaterThan(250)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1024)
})
