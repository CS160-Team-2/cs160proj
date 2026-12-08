import React from 'react'
import { describe, expect, test, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import Item from '../../src/pages/Item'
import { StoreContext } from '../../src/context/StoreContext'

vi.mock('../../src/components/RelatedItems', () =>
({
  default: () => <div />,
}))

const products =
[
  {
    product_id: 1,
    name: 'Apple',
    image: '/apple.jpeg',
    price: '2.50',
    unit_weight_lb: '1.00',
    description: 'Fresh apple',
    category: 'Fruit',
    stock: 5,
    available: true,
  },
  {
    product_id: 2,
    name: 'Milk',
    image: '/milk.jpeg',
    price: '3.00',
    unit_weight_lb: '2.00',
    description: 'Fresh milk',
    category: 'Dairy',
    stock: 0,
    available: false,
  },
]

const renderItem = (itemId) =>
{
  const contextValue =
  {
    products,
    currency: '$',
    shoppingCartItems: {},
    addToCart: vi.fn(),
  }

  return render(
    <StoreContext.Provider value={contextValue}>
      <MemoryRouter initialEntries={[`/item/${itemId}`]}>
        <Routes>
          <Route path="/item/:itemId" element={<Item />} />
        </Routes>
      </MemoryRouter>
    </StoreContext.Provider>
  )
}

describe('Item', () =>
{
  test('shows ADD TO CART when the item is available', () =>
  {
    renderItem(1)

    expect(screen.getByRole('button', { name: 'ADD TO CART' })).toBeInTheDocument()
  })

  test('shows Currently unavailable when the item is unavailable', () =>
  {
    renderItem(2)

    expect(screen.getByText('Currently unavailable')).toBeInTheDocument()
  })

  test('does not render an item when the id is invalid', () =>
  {
    renderItem(999)

    expect(screen.queryByRole('button', { name: 'ADD TO CART' })).not.toBeInTheDocument()
    expect(screen.queryByText('Currently unavailable')).not.toBeInTheDocument()
  })

  test.each([
    ['12.50', 'You entered 12.50. Please enter a whole number.'],
    ['0', 'You entered 0. Please enter a quantity of at least 1.'],
    ['-3', 'You entered -3. Please enter a quantity of at least 1.'],
    ['', 'Please enter a quantity of at least 1.'],
  ])('explains the quantity "%s"', (typed, message) =>
  {
    renderItem(1)

    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: typed } })
    fireEvent.click(screen.getByRole('button', { name: 'ADD TO CART' }))

    expect(screen.getByText(message)).toBeInTheDocument()
  })

  test('shows the product number', () =>
  {
    renderItem(2)

    expect(screen.getByText('Product number: 2')).toBeInTheDocument()
  })
})
