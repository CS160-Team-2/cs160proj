import React, { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { StoreContext } from '../context/StoreContext'
import { api } from '../api'
import { imageFor } from '../productImage'
import TextContent from '../components/TextContent'
import ManifestUpload from '../components/ManifestUpload'
import ManagerLayout from '../components/ManagerLayout'
import { StockChange, LowStockLevel } from '../components/StockControls'
import StockHistory from '../components/StockHistory'
import { loginUrl } from '../redirects'
import { MAX_ORDER_WEIGHT_LB } from '../orderWeight'

// Uploads a product picture as form data.
const uploadImage = (productId, file) => {
  const data = new FormData()
  data.append('image', file)
  return api(`/api/admin/products/${productId}/image`, { method: 'POST', body: data })
}

const isStaff = (user) => user && (user.role === 'employee' || user.role === 'manager')

const InventoryLayout = ({ isManager, children }) => isManager ? (
  <ManagerLayout title="INVENTORY">{children}</ManagerLayout>
) : (
  <div className="border-t-2 pt-14">
    <div className="text-2xl mb-6">
      <TextContent text1="INVENTORY" text2="CONSOLE" />
    </div>
    <div className="flex flex-wrap gap-4 mb-6 text-sm">
      <Link to="/staff/orders" className="text-green-700 underline">View customer orders</Link>
      <Link to="/delivery" className="text-green-700 underline">View delivery tracking</Link>
    </div>
    {children}
  </div>
)

// One form for both adding a product and editing one. Weight is always
// required, because delivery cost and vehicle capacity depend on it.
// onSubmit gets the cleaned-up values; if it throws, the message is shown
// under the form.
const maxImageBytes = 5 * 1024 * 1024
const imageTypes = ['image/jpeg', 'image/png', 'image/webp']

const ProductForm = ({ initial, categories, withStock, submitLabel, onSubmit, onCancel }) => {

  const [form, setForm] = useState(initial)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [imageFile, setImageFile] = useState(null)
  const [preview, setPreview] = useState('')
  const [removeImage, setRemoveImage] = useState(false)

  useEffect(() => {
    if (!imageFile) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(imageFile)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [imageFile])

  // Checks the chosen picture's type and size before using it.
  const chooseImage = (e) => {
    const file = e.target.files[0]
    if (!file) {
      setImageFile(null)
      return
    }
    if (!imageTypes.includes(file.type)) {
      setError('The picture must be a JPEG, PNG or WebP file.')
      e.target.value = ''
      return
    }
    if (file.size > maxImageBytes) {
      setError('The picture must be 5 MB or smaller.')
      e.target.value = ''
      return
    }
    setError('')
    setImageFile(file)
    setRemoveImage(false)
  }

  const change = (field) => (e) => setForm({ ...form, [field]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    const values = {
      name: form.name.trim(),
      category: form.category.trim(),
      price: form.price.trim(),
      weight: form.weight.trim(),
      description: form.description.trim(),
      stock: form.stock.trim(),
      imageFile,
      removeImage,
    }
    if (!values.name) {
      setError('Enter a product name.')
      return
    }
    if (values.price === '' || !(Number(values.price) > 0)) {
      setError('Enter a price greater than 0.')
      return
    }
    if (!(Number(values.weight) > 0)) {
      setError('Weight is required and must be greater than 0.')
      return
    }
    if (Number(values.weight) > MAX_ORDER_WEIGHT_LB) {
      setError(`Product weight cannot exceed ${MAX_ORDER_WEIGHT_LB} lb, the delivery limit.`)
      return
    }
    if (!values.category) {
      setError('Choose a category.')
      return
    }
    if (withStock && values.stock !== '' && !/^\d+$/.test(values.stock)) {
      setError('Starting stock must be a whole number.')
      return
    }
    setBusy(true)
    try {
      await onSubmit(values)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <input
        className="border px-3 py-2"
        type="text"
        placeholder="Product name"
        aria-label="Product name"
        value={form.name}
        onChange={change('name')}
      />
      <select
        className="border px-3 py-2 bg-white cursor-pointer"
        aria-label="Category"
        value={form.category}
        onChange={change('category')}
      >
        <option value="">Category (required)</option>
        {(categories.includes(form.category) || !form.category ? categories : [...categories, form.category]).map((category) => (
          <option key={category} value={category}>{category}</option>
        ))}
      </select>
      <input
        className="border px-3 py-2"
        type="number"
        step="0.01"
        min="0"
        placeholder="Price (required)"
        aria-label="Price"
        value={form.price}
        onChange={change('price')}
      />
      <input
        className="border px-3 py-2"
        type="number"
        step="0.01"
        min="0"
        max={MAX_ORDER_WEIGHT_LB}
        placeholder="Weight in lb (required)"
        aria-label="Weight in lb"
        value={form.weight}
        onChange={change('weight')}
      />
      {withStock && (
        <input
          className="border px-3 py-2"
          type="number"
          step="1"
          min="0"
          placeholder="Starting stock"
          aria-label="Starting stock"
          value={form.stock}
          onChange={change('stock')}
        />
      )}
      <div className="sm:col-span-2 flex items-center gap-4">
        <img
          src={preview || (removeImage ? imageFor(null) : imageFor(initial.imageKey))}
          alt=""
          className="w-20 h-20 object-cover border"
        />
        <div className="flex flex-col gap-1 text-sm">
          <label className="text-gray-700">
            Product picture (JPEG, PNG or WebP, up to 5 MB)
            <input
              className="block mt-1 file:mr-3 file:cursor-pointer file:border file:border-gray-400 file:bg-gray-100 file:px-4 file:py-1.5 file:text-sm file:text-gray-700 hover:file:bg-gray-200"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              aria-label="Product picture"
              onChange={chooseImage}
            />
          </label>
          {initial.imageKey && !imageFile && (
            <label className="flex items-center gap-2 text-gray-600">
              <input type="checkbox" checked={removeImage} onChange={(e) => setRemoveImage(e.target.checked)} />
              Remove the current picture
            </label>
          )}
        </div>
      </div>
      <textarea
        className="border px-3 py-2 sm:col-span-2"
        rows={2}
        placeholder="Description"
        aria-label="Description"
        value={form.description}
        onChange={change('description')}
      />
      {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
      <div className="flex gap-2 sm:col-span-2">
        <button type="submit" disabled={busy} className="bg-green-600 text-white text-sm px-6 py-2 active:bg-green-400">{submitLabel}</button>
        <button type="button" onClick={onCancel} className="border text-sm px-6 py-2">CANCEL</button>
      </div>
    </form>
  )
}

// One product in the list: change its stock, edit it, or take it off sale.
const InventoryRow = ({ item, currency, categories, onChanged }) => {

  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  // Unlisting hides the product from the shop but keeps it (and every past
  // order that includes it). Listing it again puts it back on sale.
  const toggleListed = async () => {
    const url = `/api/admin/products/${item.product_id}`
    try {
      if (item.is_listed) {
        await api(url, { method: 'DELETE' })
      } else {
        await api(url, { method: 'PATCH', body: { is_listed: true } })
      }
      setMessage('')
      onChanged()
    } catch (err) {
      setMessage(err.message)
    }
  }

  const saveEdit = async (values) => {
    if (!values.category) throw new Error('Enter a category.')
    await api(`/api/admin/products/${item.product_id}`, {
      method: 'PATCH',
      body: {
        name: values.name,
        category: values.category,
        price: values.price,
        unit_weight_lb: values.weight,
        description: values.description || null,
      },
    })
    // The details are saved now, so refresh the list even if the picture fails below.
    onChanged()
    try {
      if (values.imageFile) {
        await uploadImage(item.product_id, values.imageFile)
      } else if (values.removeImage) {
        await api(`/api/admin/products/${item.product_id}/image`, { method: 'DELETE' })
      }
    } catch (err) {
      throw new Error(`Saved, but the picture was not saved: ${err.message} The form stays open so you can try the picture again.`)
    }
    setEditing(false)
    onChanged()
  }

  // The stock count and the stock change box stay on screen while editing,
  // so opening EDIT never hides the stock a manager was about to change.
  if (editing) {
    return (
      <div className="py-4 border-t border-b text-gray-700">
        <p className="font-medium mb-3">Edit product</p>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-6">
          <p className="text-sm">In stock: <span className="font-medium">{item.stock}</span></p>
          <StockChange item={item} onChanged={onChanged} />
        </div>
        <ProductForm
          categories={categories}
          initial={{
            name: item.name,
            category: item.category,
            price: String(item.price),
            weight: String(item.unit_weight_lb),
            description: item.description || '',
            stock: '',
            imageKey: item.image_key,
          }}
          submitLabel="SAVE"
          onSubmit={saveEdit}
          onCancel={() => setEditing(false)}
        />
      </div>
    )
  }

  return (
    <div className="py-4 border-t border-b text-gray-700 flex flex-col gap-3">
      <div className="flex flex-col gap-3 sm:grid sm:grid-cols-[minmax(0,1fr)_9rem_16rem] sm:items-center sm:gap-4">
        <div className="flex items-center gap-3 min-w-0 [overflow-wrap:anywhere]">
          <img src={imageFor(item.image_key)} alt="" className="w-14 h-14 object-cover border shrink-0" />
          <div className="min-w-0">
            <p className="font-medium">{item.name}</p>
            <p className="text-sm text-gray-500">{item.category} · {currency}{item.price} · {item.unit_weight_lb} lb</p>
            {item.description && <p className="text-xs text-gray-500 truncate" title={item.description}>{item.description}</p>}
          </div>
        </div>
        <div className="text-sm">
          <p>In stock: <span className="font-medium">{item.stock}</span></p>
          {(item.low_stock || !item.is_listed) && (
            <p className="flex gap-2 mt-0.5 text-xs">
              {item.low_stock && <span className="text-red-600">LOW</span>}
              {!item.is_listed && <span className="text-gray-500">UNLISTED</span>}
            </p>
          )}
          <LowStockLevel item={item} onChanged={onChanged} />
        </div>
        <div>
          <StockChange item={item} onChanged={onChanged} />
          <div className="flex gap-2 mt-2">
            <button onClick={() => setEditing(true)} className="border text-sm px-4 py-1">EDIT</button>
            <button onClick={toggleListed} className="border text-sm px-4 py-1">{item.is_listed ? 'UNLIST' : 'LIST AGAIN'}</button>
            <button onClick={() => setShowHistory(!showHistory)} aria-expanded={showHistory} aria-label={`History of ${item.name}`} className="border text-sm px-4 py-1">HISTORY</button>
          </div>
          {message && <p className="mt-1 text-sm text-red-600">{message}</p>}
        </div>
      </div>
      {showHistory && <div className="bg-gray-50 border px-3 py-2 overflow-x-auto"><StockHistory item={item} /></div>}
    </div>
  )
}

// /inventory: staff see every product and can add, edit, restock and unlist
const Inventory = () => {

  const { user, currency, reloadProducts } = useContext(StoreContext)
  const [items, setItems] = useState(null)
  const [search, setSearch] = useState('')
  const [availability, setAvailability] = useState('')
  const [category, setCategory] = useState('')
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)
  const [notice, setNotice] = useState('')
  const [knownCategories, setKnownCategories] = useState([])
  // Goes up by one after every stock change, so an open manifest preview can redo its numbers.
  const [stockVersion, setStockVersion] = useState(0)
  const latestLoad = useRef(0)

  const categories = [...new Set([...knownCategories, ...(items || []).map((item) => item.category), 'Other'])].sort()

  const load = useCallback(async () => {
    const requestId = ++latestLoad.current
    const params = new URLSearchParams()
    if (search.trim()) params.set('search', search.trim())
    if (availability) params.set('availability', availability)
    if (category) params.set('category', category)

    try {
      const data = await api(`/api/admin/inventory?${params}`)
      if (requestId !== latestLoad.current) return
      setItems(data.inventory)
      setError('')
    } catch (err) {
      if (requestId === latestLoad.current) setError(err.message)
    }
  }, [search, availability, category])

  // Reloads this list and the shop's own product list, so every staff change shows in the shop straight away.
  const refreshAll = () => {
    setStockVersion((version) => version + 1)
    if (reloadProducts) reloadProducts()
  }

  useEffect(() => {
    if (!isStaff(user)) return

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') load()
    }

    load()
    const timer = setInterval(refreshWhenVisible, 30_000)
    window.addEventListener('focus', refreshWhenVisible)
    document.addEventListener('visibilitychange', refreshWhenVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refreshWhenVisible)
      document.removeEventListener('visibilitychange', refreshWhenVisible)
      latestLoad.current += 1
    }
  }, [user, load, stockVersion])

  useEffect(() => {
    if (isStaff(user)) api('/api/admin/categories').then((data) => setKnownCategories(data.categories)).catch(() => {})
  }, [user])

  const addProduct = async (values) => {
    const body = {
      name: values.name,
      price: values.price,
      unit_weight_lb: values.weight,
      initial_stock: values.stock ? parseInt(values.stock, 10) : 0,
    }
    if (values.category) body.category = values.category
    if (values.description) body.description = values.description
    const created = await api('/api/admin/products', { method: 'POST', body })
    setAdding(false)
    if (values.imageFile) {
      try {
        await uploadImage(created.product.product_id, values.imageFile)
        setNotice(`Added ${values.name}.`)
      } catch (err) {
        setNotice(`Added ${values.name}, but its picture was not saved: ${err.message} Edit the product to try again.`)
      }
    } else {
      setNotice(`Added ${values.name}.`)
    }
    refreshAll()
  }

  if (user === undefined) return null
  if (!isStaff(user)) return <Navigate to={loginUrl('/inventory')} replace />

  return (
    <InventoryLayout isManager={user.role === 'manager'}>
      <div className="flex flex-wrap gap-3 mb-6">
        <input
          className="border px-3 py-2"
          type="text"
          placeholder="Search products"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="border px-3 py-2" value={availability} onChange={(e) => setAvailability(e.target.value)}>
          <option value="">All products</option>
          <option value="available">Available</option>
          <option value="low_stock">Low stock</option>
          <option value="out_of_stock">Out of stock</option>
          <option value="unlisted">Unlisted</option>
        </select>
        <select className="border px-3 py-2" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button
          onClick={() => {
            setNotice('')
            setAdding(true)
          }}
          className="bg-green-600 text-white text-sm px-6 py-2 active:bg-green-400"
        >
          ADD PRODUCT
        </button>
      </div>

      {adding && (
        <div className="mb-6 border p-4 text-gray-700">
          <p className="font-medium mb-3">New product</p>
          <ProductForm
            categories={categories}
            initial={{ name: '', category: '', price: '', weight: '', description: '', stock: '' }}
            withStock
            submitLabel="ADD"
            onSubmit={addProduct}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {user.role === 'manager' && <ManifestUpload onApplied={refreshAll} stockVersion={stockVersion} />}

      {notice && <p className="mb-4 text-sm text-green-600">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      {items && items.length === 0 && <p className="text-gray-600">No products match.</p>}
      {items && items.map((item) => (
        <InventoryRow key={item.product_id} item={item} currency={currency} categories={categories} onChanged={refreshAll} />
      ))}
    </InventoryLayout>
  )
}

export default Inventory
