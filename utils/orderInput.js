import { text, integer } from './siteValidation.js';
export function cartItems(value) {
  if (!Array.isArray(value) || !value.length || value.length > 50)
    throw Object.assign(new Error('Cart must contain 1–50 products'), { status: 422 });
  const grouped = new Map();
  for (const item of value) {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      !/^\d+$/.test(String(item.qty)) ||
      typeof item.qty === 'boolean'
    )
      throw Object.assign(new Error('Invalid cart quantity'), { status: 422 });
    const match = /^([pc])-(\d+)$/.exec(String(item.id));
    if (!match) throw Object.assign(new Error('Invalid cart product'), { status: 422 });
    const id = integer(match[2], 'product ID', 1, 2147483647);
    const quantity = integer(item.qty, 'quantity', 1, 1000);
    const key = match[1] + '-' + id;
    const combined = (grouped.get(key)?.quantity || 0) + quantity;
    if (combined > 1000)
      throw Object.assign(new Error('Maximum quantity is 1000'), { status: 422 });
    grouped.set(key, {
      id,
      type: match[1] === 'p' ? 'painting' : 'craft',
      key,
      quantity: combined,
    });
  }
  return [...grouped.values()].sort((a, b) => a.key.localeCompare(b.key));
}
export function shippingAddress(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Object.assign(new Error('Enter a valid delivery address'), { status: 422 });
  const address = {
    full_name: text(value.full_name, 'name', 2, 100),
    mobile: text(value.mobile, 'mobile', 10, 15),
    address_line1: text(value.address_line1, 'address', 5, 191),
    address_line2: text(value.address_line2 || '', 'address line 2', 0, 191),
    city: text(value.city, 'city', 2, 100),
    state: text(value.state, 'state', 2, 100),
    pincode: text(value.pincode, 'pincode', 6, 6),
    country: 'India',
  };
  if (!/^\+?\d{10,14}$/.test(address.mobile) || !/^[1-9]\d{5}$/.test(address.pincode))
    throw Object.assign(new Error('Invalid mobile or pincode'), { status: 422 });
  return address;
}
