import React from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import Checkout from '../../src/pages/Checkout'
import { StoreContext } from '../../src/context/StoreContext'
import { api } from '../../src/api'

vi.mock('../../src/api', () => ({ api: vi.fn() }))
vi.mock('../../src/components/StripePayment', () => ({
  default: () => <div data-testid="stripe-widget" />,
  stripePublishableKey: () => 'pk_test_weight',
}))
vi.mock('../../src/components/PayPalPayment', () => ({ default: () => <div data-testid="paypal-widget" /> }))

const cart = { items: [{ product_id: 1, name: 'Test item', quantity: 1, line_total: '1.00' }],
  subtotal: '1.00', total_weight_lb: '250.00', delivery_fee: '10.00', estimated_total: '11.00',
  can_check_out: false }
const address = { address_id: 1, street: '1 Washington Sq', city: 'San Jose', state: 'CA', zip_code: '95192' }
const preview = { subtotal: '1.00', total_weight_lb: '200.00', delivery_fee: '10.00', tax: '0.09', grand_total: '11.09' }

beforeEach(() => {
  vi.resetAllMocks()
  api.mockImplementation(async (path) => {
    if (path === '/api/payments/config') return { gateway: 'stripe', paypal: { enabled: true, client_id: 'test' } }
    if (path === '/api/users/me/addresses') return { addresses: [address] }
    if (path.startsWith('/api/checkout/')) return preview
    throw new Error('Unexpected request ' + path)
  })
})

const draw = (user, value = cart) => <StoreContext.Provider value={{ user, cart: value, currency: '$',
  reloadCart: vi.fn(), reloadProducts: vi.fn(), guestCheckout: vi.fn() }}>
  <MemoryRouter><Checkout /></MemoryRouter>
</StoreContext.Provider>

test.each([null, { role: 'customer', user_id: 1 }])('overweight checkout blocks payment for guest/customer=%j', async (user) => {
  render(draw(user))
  expect(await screen.findByRole('alert')).toHaveTextContent('200')
  await waitFor(() => expect(api).toHaveBeenCalledWith('/api/payments/config'))
  expect(screen.getByRole('button', { name: 'PLACE ORDER' })).toBeDisabled()
  expect(screen.queryByTestId('stripe-widget')).not.toBeInTheDocument()
  expect(screen.queryByTestId('paypal-widget')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Review your cart' })).toHaveAttribute('href', '/cart')
  expect(api.mock.calls.some(([path]) => ['/api/orders', '/api/payments/paypal/order', '/api/checkout/guest'].includes(path))).toBe(false)
})

test('reducing checkout to exactly 200 lb allows its normal payment form again', async () => {
  const user = { user_id: 1, role: 'customer' }
  const { rerender } = render(draw(user))
  await screen.findByRole('alert')
  rerender(draw(user, { ...cart, total_weight_lb: '200.00', can_check_out: true }))
  expect(await screen.findByTestId('stripe-widget')).toBeInTheDocument()
  await waitFor(() => expect(screen.getByRole('button', { name: 'PLACE ORDER' })).toBeEnabled())
  const browserUser = userEvent.setup()
  await browserUser.click(screen.getByRole('radio', { name: /PayPal/ }))
  expect(await screen.findByTestId('paypal-widget')).toBeInTheDocument()
})
