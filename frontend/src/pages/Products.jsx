import React, { useContext, useEffect, useMemo, useState } from 'react'
import { StoreContext } from '../context/StoreContext'
import TextContent from '../components/TextContent'
import StoreItem from '../components/StoreItem'
import { orderForShop, shopOrderSeed } from '../productOrder'
import { savedProductView, saveProductView } from '../productView'

const priceRanges = [
  { label: 'Under $3', min: 0, max: 3 },
  { label: '$3 - $5', min: 3, max: 5 },
  { label: '$5 - $7', min: 5, max: 7 },
  { label: '$7 & above', min: 7, max: Infinity },
]

// The Products page: search, filters, sorting and the product grid.
const Products = () => {

  const { products, productsLoading, user, accountError } = useContext(StoreContext)

  const [showFilter, setShowFilter] = useState(false)
  const [categories, setCategories] = useState(() => savedProductView().categories)
  const [ranges, setRanges] = useState(() => savedProductView().ranges)
  const [sortType, setSortType] = useState(() => savedProductView().sortType)
  const [search, setSearch] = useState(() => savedProductView().search)

  useEffect(() => {
    saveProductView({ categories, ranges, sortType, search })
  }, [categories, ranges, sortType, search])

  // Wait to learn who is shopping, so the list does not rearrange itself a moment after appearing.
  const waitingForUser = user === undefined && !accountError
  const ordered = useMemo(() => orderForShop(products, shopOrderSeed(user)), [products, user?.user_id, user?.is_guest])

  // A ticked category stays listed even if its last product is gone, so it can still be unticked.
  const categoryList = [...new Set([...products.map((item) => item.category), ...categories])].sort()

  // Adds or removes a value in a list of ticked filters; the list below changes at once.
  const toggle = (value, list, setList) => {
    setList(list.includes(value) ? list.filter((entry) => entry !== value) : [...list, value])
  }

  // Same rule as the backend's ?search=: the name contains it (ignoring capitals), or the product number matches.
  const query = search.trim().toLowerCase()
  // A plain number (12 or #12) also finds the product with that number.
  const productNumber = /^#?\d{1,9}$/.test(query) ? String(Number(query.replace('#', ''))) : null

  let visible = ordered.filter((item) => {
    if (query && !item.name.toLowerCase().includes(query) && String(item.product_id) !== productNumber) return false
    if (categories.length > 0 && !categories.includes(item.category)) return false
    if (ranges.length > 0) {
      const price = Number(item.price)
      const inRange = ranges.some((label) => {
        const range = priceRanges.find((entry) => entry.label === label)
        return price >= range.min && price < range.max
      })
      if (!inRange) return false
    }
    return true
  })

  if (sortType === 'name-asc') {
    visible = [...visible].sort((a, b) => a.name.localeCompare(b.name))
  } else if (sortType === 'name-desc') {
    visible = [...visible].sort((a, b) => b.name.localeCompare(a.name))
  } else if (sortType === 'price-low-high') {
    visible = [...visible].sort((a, b) => Number(a.price) - Number(b.price))
  } else if (sortType === 'price-high-low') {
    visible = [...visible].sort((a, b) => Number(b.price) - Number(a.price))
  }

  return (
    <div className="flex flex-col sm:flex-row gap-1 sm:gap-10 pt-10 border-t-2">
      <div className="min-w-60">
        <p onClick={() => setShowFilter(!showFilter)} className="my-2 text-xl flex items-center cursor-pointer gap-2 sm:cursor-default">
          FILTERS
          <span className={`sm:hidden text-sm transition-transform ${showFilter ? 'rotate-90' : ''}`}>&gt;</span>
        </p>

        <div className={`border border-gray-300 pl-5 py-3 mt-6 ${showFilter ? '' : 'hidden'} sm:block`}>
          <p className="mb-3 text-sm font-medium">CATEGORIES</p>
          <div className="flex flex-col gap-2 text-sm font-light text-gray-700">
            {categoryList.map((category) => (
              <label key={category} className="flex gap-2 cursor-pointer">
                <input className="w-3 accent-green-600" type="checkbox" checked={categories.includes(category)} onChange={() => toggle(category, categories, setCategories)} />
                {category}
              </label>
            ))}
          </div>
        </div>

        <div className={`border border-gray-300 pl-5 py-3 my-5 ${showFilter ? '' : 'hidden'} sm:block`}>
          <p className="mb-3 text-sm font-medium">PRICE</p>
          <div className="flex flex-col gap-2 text-sm font-light text-gray-700">
            {priceRanges.map((range) => (
              <label key={range.label} className="flex gap-2 cursor-pointer">
                <input className="w-3 accent-green-600" type="checkbox" checked={ranges.includes(range.label)} onChange={() => toggle(range.label, ranges, setRanges)} />
                {range.label}
              </label>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1">
        <div className="flex flex-wrap justify-between items-center gap-3 text-base sm:text-2xl mb-4">
          <TextContent text1={"ALL"} text2={"PRODUCTS"} />
          <div className="flex flex-wrap gap-3 w-full sm:w-auto sm:ml-auto">
            <div className="flex items-center border-2 border-gray-300 text-sm w-full sm:w-auto">
              <input
                type="search"
                placeholder="Search by name or product number"
                aria-label="Search products"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="px-2 py-1 outline-none flex-1 sm:w-56 [&::-webkit-search-cancel-button]:hidden"
              />
              {search && (
                <button onClick={() => setSearch('')} aria-label="Clear search" className="px-2 text-gray-500 cursor-pointer">×</button>
              )}
            </div>
            <select value={sortType} onChange={(e) => setSortType(e.target.value)} className="border-2 border-gray-300 text-sm px-2 py-1">
              <option value="random">Sort by: Default</option>
              <option value="name-asc">Sort by: Name A-Z</option>
              <option value="name-desc">Sort by: Name Z-A</option>
              <option value="price-low-high">Sort by: Price Low to High</option>
              <option value="price-high-low">Sort by: Price High to Low</option>
            </select>
          </div>
        </div>

        {productsLoading || waitingForUser ? (
          <p className="py-16 text-center text-gray-500">Loading products...</p>
        ) : visible.length === 0 ? (
          <p className="py-16 text-center text-gray-500">
            {query ? `No products match "${search.trim()}".` : 'No products match your filters.'}
          </p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 gap-y-6">
            {visible.map((item) => (
              <StoreItem
                key={item.product_id}
                id={item.product_id}
                name={item.name}
                image={item.image}
                price={item.price}
                weight={item.unit_weight_lb}
                stock={item.stock}
                available={item.available}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default Products
