import { beforeEach, describe, expect, test } from 'vitest'
import { orderForShop, shopOrderSeed } from '../src/productOrder'

const products = Array.from({ length: 39 }, (_, i) => ({ product_id: i + 1 }))
const ids = (list) => list.map((product) => product.product_id)

describe('the shop order', () => {
  beforeEach(() => { document.cookie = 'ofs_shop_order=; path=/; max-age=0' })

  test('is shuffled, complete and the same every time for one seed', () => {
    const first = ids(orderForShop(products, 'account-1'))

    expect(first).not.toEqual(ids(products))
    expect([...first].sort((a, b) => a - b)).toEqual(ids(products))
    expect(ids(orderForShop([...products].reverse(), 'account-1'))).toEqual(first)
  })

  test('differs between accounts', () => {
    expect(ids(orderForShop(products, 'account-1'))).not.toEqual(ids(orderForShop(products, 'account-2')))
  })

  test('a new product slots in without moving the others, and not always at the same end', () => {
    const before = ids(orderForShop(products, 'account-1'))
    const spots = [40, 41, 42, 43, 44].map((id) => {
      const after = ids(orderForShop([...products, { product_id: id }], 'account-1'))
      expect(after.filter((x) => x !== id)).toEqual(before)
      return after.indexOf(id)
    })

    expect(new Set(spots).size).toBeGreaterThan(1)
  })

  test('an account keeps its seed; a guest keeps one only while the session cookie lasts', () => {
    expect(shopOrderSeed({ user_id: 7, is_guest: false })).toBe('account-7')

    const guest = shopOrderSeed(null)
    expect(shopOrderSeed(null)).toBe(guest)
    expect(shopOrderSeed({ user_id: 9, is_guest: true })).toBe(guest)
    expect(document.cookie).toContain(`ofs_shop_order=${guest}`)
  })
})
