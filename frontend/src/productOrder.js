const COOKIE = 'ofs_shop_order'
let guestValue

// A random seed for visitors without an account, kept in a cookie that ends with the browser session.
const guestSeed = () => {
  const saved = document.cookie.match(new RegExp(`(?:^|; )${COOKIE}=([a-z0-9]+)`))
  if (saved) return saved[1]
  guestValue = guestValue || Math.random().toString(36).slice(2, 12)
  document.cookie = `${COOKIE}=${guestValue}; path=/; SameSite=Lax`
  return guestValue
}

// Accounts always get the same seed (so the same order on every visit and device); guests get one per browser session.
export const shopOrderSeed = (user) => (user && !user.is_guest ? `account-${user.user_id}` : guestSeed())

// A well-mixed number for a piece of text (FNV-1a with a final scramble).
const hash = (text) => {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

// The shop's default order: each product's place depends only on the seed and its number, so a new product
// slots in at a random spot without moving the others.
export const orderForShop = (products, seed) =>
  products
    .map((product) => [hash(`${seed}:${product.product_id}`), product])
    .sort((a, b) => a[0] - b[0] || a[1].product_id - b[1].product_id)
    .map(([, product]) => product)
