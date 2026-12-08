export const MAX_ORDER_WEIGHT_LB = 200

// The backend supplies the limit and message; the fallback also protects direct
// checkout navigation while using an older cached cart response.
export const orderWeightProblem = (cart) => {
  if (cart.checkout_problem) return cart.checkout_problem
  const weight = Math.round(Number(cart.total_weight_lb ?? 0) * 100)
  const limit = Math.round(Number(cart.max_order_weight_lb ?? MAX_ORDER_WEIGHT_LB) * 100)
  if (weight <= limit) return ''
  return `Your order weighs ${(weight / 100).toFixed(2)} lb. The delivery limit is ${limit / 100} lb per order. Remove at least ${((weight - limit) / 100).toFixed(2)} lb to continue.`
}
