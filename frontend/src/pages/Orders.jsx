import React, { useContext, useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useParams } from 'react-router-dom'
import { StoreContext } from '../context/StoreContext'
import { api } from '../api'
import DeliveryMap from '../components/DeliveryMap'
import ArrivalEstimate from '../components/ArrivalEstimate'
import TextContent from '../components/TextContent'
import ProblemPanel from '../components/ProblemPanel'
import { loginUrl } from '../redirects'

const statusLabels = {
  placed: 'Order placed',
  awaiting_delivery: 'Awaiting delivery',
  assigned_to_trip: 'Assigned to a trip',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
}

const formatTime = (iso) => (iso ? new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '')

// Customers only; anyone else is sent to sign in.
const useCustomer = () => {
  const { user } = useContext(StoreContext)
  const { pathname } = useLocation()
  if (user === undefined) return { ready: false }
  if (!user) return { ready: false, redirect: loginUrl(pathname) }
  return { ready: true }
}

// /orders: the customer's order history
export const OrderHistory = () => {

  const { user } = useContext(StoreContext)

  if (user === null) return <NoOrders />
  return <MyOrders />
}

// The orders page for a visitor who is not signed in: empty, with ways to sign in or track one order.
const NoOrders = () => (
  <div className="border-t-2 pt-14">
    <div className="text-2xl mb-6">
      <TextContent text1={'MY'} text2={'ORDERS'} />
    </div>
    <p className="text-gray-600">You have not placed any orders yet.</p>
    <p className="text-sm text-gray-500 mt-2">Sign in to see your order history, or use Track to look up a single order with its number and email.</p>
    <div className="flex flex-wrap gap-3 mt-6">
      <Link to="/login?next=%2Forders" className="bg-green-600 text-white px-8 py-3 text-sm">SIGN IN</Link>
      <Link to="/track-order" className="border border-gray-800 px-8 py-3 text-sm">TRACK AN ORDER</Link>
    </div>
  </div>
)

// The signed-in customer's list of orders with live status.
const MyOrders = () => {

  const { state } = useLocation()
  const { currency } = useContext(StoreContext)
  const { ready, redirect } = useCustomer()
  const [orders, setOrders] = useState(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!ready) return
    const load = () => api('/api/orders').then((data) => { setOrders(data.orders); setError('') }).catch((err) => setError(err.message))

    load()
    const timer = setInterval(load, 15000)
    return () => clearInterval(timer)
  }, [ready, attempt])

  if (redirect) return <Navigate to={redirect} replace />
  if (error && !orders) {
    return (
      <ProblemPanel title="We could not load your orders" message={error}>
        <button type="button" onClick={() => { setError(''); setAttempt(attempt + 1) }} className="bg-green-600 text-white px-8 py-3 text-sm">TRY AGAIN</button>
        <Link to="/products" className="border border-gray-800 px-8 py-3 text-sm">BROWSE PRODUCTS</Link>
      </ProblemPanel>
    )
  }

  return (
    <div className="border-t-2 pt-14">
      {state?.justPlaced && (
        <div className="bg-green-50 border border-green-600 px-5 py-4 mb-8">
          <p className="font-medium text-green-700">Thank you! Your payment went through and your order has been placed.</p>
          <p className="text-sm text-gray-600">
            Your order number is {state.orderNumber}. Follow its status below, or <Link to={`/orders/${state.orderNumber}`} className="text-green-600 underline">open the order</Link> for full tracking.
          </p>
        </div>
      )}
      <div className="text-2xl mb-6">
        <TextContent text1={'MY'} text2={'ORDERS'} />
      </div>
      {error && <p className="text-sm text-red-600" role="alert">Your orders could not refresh: {error}</p>}
      {orders && orders.length === 0 && <p className="text-gray-600">You have not placed any orders yet.</p>}
      {orders && orders.map((order) => (
        <Link key={order.order_number} to={`/orders/${order.order_number}`} className="py-4 border-t border-b text-gray-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-gray-50">
          <div>
            <p className="font-medium">{order.order_number}</p>
            <p className="text-sm text-gray-500">{formatTime(order.placed_at)} · {order.item_count} items</p>
          </div>
          <p className="text-sm">{statusLabels[order.status]}</p>
          <p className="font-medium">{currency}{order.grand_total}</p>
        </Link>
      ))}
    </div>
  )
}

// /orders/:orderNumber: one order, its items and live tracking
export const OrderDetail = () => {

  const { orderNumber } = useParams()
  const { state } = useLocation()
  const { ready, redirect } = useCustomer()
  const [order, setOrder] = useState(null)
  const [tracking, setTracking] = useState(null)
  const [error, setError] = useState('')
  const [errorStatus, setErrorStatus] = useState(0)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!ready) return
    let current = true
    let loading = false
    setOrder(null)
    setTracking(null)
    setError('')
    const load = async () => {
      if (loading) return
      loading = true
      try {
        const [detail, track] = await Promise.all([
          api(`/api/orders/${orderNumber}`), api(`/api/orders/${orderNumber}/tracking`),
        ])
        if (current) { setOrder(detail.order); setTracking(track); setError(''); setErrorStatus(0) }
      } catch (err) { if (current) { setError(err.message); setErrorStatus(err.status || 0) } }
      finally { loading = false }
    }

    load()
    // Delivery updates arrive on their own, so check again every 15 seconds.
    const timer = setInterval(load, 15000)
    return () => { current = false; clearInterval(timer) }
  }, [ready, orderNumber, attempt])

  if (redirect) return <Navigate to={redirect} replace />
  if ((!order || !tracking) && error) {
    const missing = errorStatus === 404
    return (
      <ProblemPanel title={missing ? 'We could not find that order' : 'We could not load your order'} message={missing ? `There is no order ${orderNumber} on your account. Check the order number, or look through your orders.` : error}>
        {!missing && <button type="button" onClick={() => { setError(''); setAttempt(attempt + 1) }} className="bg-green-600 text-white px-8 py-3 text-sm">TRY AGAIN</button>}
        <Link to="/orders" className="border border-gray-800 px-8 py-3 text-sm">SEE ALL MY ORDERS</Link>
      </ProblemPanel>
    )
  }
  if (!order || !tracking) return <p className="pt-14 text-center" role={error ? 'alert' : 'status'}>{error || 'Loading your order...'}</p>

  return <>{error && <p role="alert" className="mt-4 text-sm text-red-700">Tracking could not refresh. Showing the last successful update: {error}</p>}<OrderView order={order} tracking={tracking} justPlaced={state?.justPlaced} footer={<Link to="/orders" className="text-sm text-green-600 underline">See all my orders</Link>} /></>
}

// Shows an order's status steps, map, items and totals.
export const OrderView = ({ order, tracking, justPlaced, footer }) => {

  const { currency } = useContext(StoreContext)

  return (
    <div className="border-t-2 pt-10 flex flex-col gap-10">
      {justPlaced && (
        <div className="bg-green-50 border border-green-600 px-5 py-4">
          <p className="font-medium text-green-700">Thank you! Your order has been placed.</p>
          <p className="text-sm text-gray-600">Your order number is {order.order_number}.</p>
        </div>
      )}

      <div>
        <div className="text-2xl mb-2">
          <TextContent text1={'ORDER'} text2={order.order_number} />
        </div>
        <p className="text-sm text-gray-500">Placed {formatTime(order.placed_at)}</p>
      </div>

      {/* Tracking */}
      {tracking.notice && <p role="status" className="bg-amber-50 border border-amber-600 px-5 py-3 text-sm text-amber-800">{tracking.notice}</p>}
      <ol className="flex flex-col sm:flex-row gap-4 sm:gap-2">
        {tracking.steps.map((step) => (
          <li key={step.status} className="flex-1 flex sm:flex-col gap-3 sm:gap-2">
            <span className={`h-2 sm:w-full w-2 sm:h-2 shrink-0 mt-1.5 sm:mt-0 ${step.done ? 'bg-green-600' : 'bg-gray-200'}`} />
            <div>
              <p className={`text-sm ${step.done ? 'font-medium text-gray-800' : 'text-gray-400'}`}>{statusLabels[step.status]}</p>
              {step.reached_at && <p className="text-xs text-gray-500">{formatTime(step.reached_at)}</p>}
            </div>
          </li>
        ))}
      </ol>
      <ArrivalEstimate value={tracking.estimated_arrival} />
      <DeliveryMap trackingMap={tracking.map} status={tracking.status} />

      {/* Items and totals */}
      <div className="flex flex-col sm:flex-row gap-10 justify-between">
        <div className="flex-1 flex flex-col gap-2 text-sm text-gray-700">
          {order.items.map((item) => (
            <div key={item.product_id} className="flex justify-between border-b py-2">
              <p className="min-w-0 [overflow-wrap:anywhere]">{item.quantity} x {item.name}</p>
              <p>{currency}{Number(item.line_total).toFixed(2)}</p>
            </div>
          ))}
          <p className="text-gray-500 mt-2">
            Delivering to {order.address.street}, {order.address.city}, {order.address.state} {order.address.zip_code}
          </p>
          {order.payment && <p className="text-gray-500">{order.payment.method === 'paypal' ? 'Paid with PayPal' : `Paid with card ending ${order.payment.card_last4}`}</p>}
        </div>

        <div className="w-full sm:w-[320px] flex flex-col gap-2 text-sm">
          <Row label="Subtotal" value={`${currency}${order.subtotal}`} />
          <Row label="Total weight" value={`${order.total_weight_lb} lb`} />
          <Row label="Delivery fee" value={order.delivery_fee === '0.00' ? 'Free' : `${currency}${order.delivery_fee}`} />
          <Row label="Tax" value={`${currency}${order.tax}`} />
          <hr />
          <div className="flex justify-between text-base"><b>Total</b><b>{currency}{order.grand_total}</b></div>
        </div>
      </div>

      {footer}
    </div>
  )
}

const Row = ({ label, value }) => (
  <div className="flex justify-between">
    <p>{label}</p>
    <p>{value}</p>
  </div>
)
