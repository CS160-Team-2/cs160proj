const empty = { categories: [], ranges: [], search: '', sortType: 'random' }
let saved = empty

// The Products page's filters, search and sort, kept only while the shopper is looking at products.
export const savedProductView = () => saved
export const saveProductView = (view) => { saved = view }
export const clearProductView = () => { saved = empty }
