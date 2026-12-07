import React from 'react'
import { beforeEach, describe, expect, test } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import Products from '../../src/pages/Products'
import { StoreContext } from '../../src/context/StoreContext'
import { clearProductView } from '../../src/productView'

const product = (product_id, name, category, price) => ({
  product_id,
  name,
  category,
  price,
  image: `/${product_id}.jpeg`,
  unit_weight_lb: '1.00',
  description: '',
  stock: 5,
  available: true,
})

const products = [
  product(1, 'Fuji Apple', 'Fruits', '2.50'),
  product(2, 'Green Apple', 'Fruits', '6.00'),
  product(3, 'Broccoli Crown', 'Vegetables', '2.99'),
]

const renderProducts = () =>
  render(
    <MemoryRouter>
      <StoreContext.Provider value={{ products, productsLoading: false, currency: '$', user: null }}>
        <Products />
      </StoreContext.Provider>
    </MemoryRouter>
  )

beforeEach(() => clearProductView())

describe('Products filters', () => {
  test('ticking a box filters at once and unticking brings everything back, with no buttons', async () => {
    const user = userEvent.setup()
    renderProducts()

    await user.click(screen.getByLabelText('Vegetables'))
    expect(screen.queryByText('Fuji Apple')).not.toBeInTheDocument()

    await user.click(screen.getByLabelText('Vegetables'))
    expect(screen.getByText('Fuji Apple')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /apply filters|clear filters/i })).not.toBeInTheDocument()
  })

  test('the choices are still there when the page is shown again, until they are cleared', async () => {
    const user = userEvent.setup()
    const first = renderProducts()
    await user.click(screen.getByLabelText('Vegetables'))
    first.unmount()

    const second = renderProducts()
    expect(screen.getByLabelText('Vegetables')).toBeChecked()
    expect(screen.queryByText('Fuji Apple')).not.toBeInTheDocument()
    second.unmount()

    clearProductView()
    renderProducts()
    expect(screen.getByLabelText('Vegetables')).not.toBeChecked()
  })
})

describe('Products search', () => {
  test('narrows the list as the shopper types, ignoring capitals', async () => {
    const user = userEvent.setup()
    renderProducts()

    await user.type(screen.getByLabelText('Search products'), 'APPLE')

    expect(screen.getByText('Fuji Apple')).toBeInTheDocument()
    expect(screen.getByText('Green Apple')).toBeInTheDocument()
    expect(screen.queryByText('Broccoli Crown')).not.toBeInTheDocument()
  })

  test('works together with the category filter', async () => {
    const user = userEvent.setup()
    renderProducts()

    await user.type(screen.getByLabelText('Search products'), 'c')
    await user.click(screen.getByLabelText('Vegetables'))

    expect(screen.getByText('Broccoli Crown')).toBeInTheDocument()
    expect(screen.queryByText('Fuji Apple')).not.toBeInTheDocument()
  })

  test('says so when nothing matches, and clearing brings everything back', async () => {
    const user = userEvent.setup()
    renderProducts()

    await user.type(screen.getByLabelText('Search products'), 'mango')
    expect(screen.getByText('No products match "mango".')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Clear search' }))

    expect(screen.getByLabelText('Search products')).toHaveValue('')
    expect(screen.getAllByText(/Apple|Broccoli/)).toHaveLength(3)
  })

  test('a product number finds that product, with or without the # sign', async () => {
    const user = userEvent.setup()
    renderProducts()

    await user.type(screen.getByLabelText('Search products'), '3')
    expect(screen.getByText('Broccoli Crown')).toBeInTheDocument()
    expect(screen.queryByText('Fuji Apple')).not.toBeInTheDocument()

    await user.clear(screen.getByLabelText('Search products'))
    await user.type(screen.getByLabelText('Search products'), '#2')
    expect(screen.getByText('Green Apple')).toBeInTheDocument()
    expect(screen.queryByText('Broccoli Crown')).not.toBeInTheDocument()
  })

  test('the search box says numbers work too', () => {
    renderProducts()
    expect(screen.getByPlaceholderText('Search by name or product number')).toBeInTheDocument()
  })
})
