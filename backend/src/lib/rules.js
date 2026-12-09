// Business rules (pure).

const TERMINAL = new Set(['CANCELLED', 'REFUNDED']);
const VENDOR_FLOW = ['PENDING', 'PROCESSING', 'SHIPPED'];

// Who may move an order from one status to another.
export function canTransition(role, from, to) {
  if (from === to || TERMINAL.has(from)) return false;
  if (to === 'REFUNDED' && from !== 'DELIVERED') return false;
  if (role === 'ADMIN') return true;
  if (role === 'VENDOR') {
    const a = VENDOR_FLOW.indexOf(from);
    const b = VENDOR_FLOW.indexOf(to);
    return a !== -1 && b !== -1 && b > a;
  }
  return false;
}

// Cancelling an order that has not been delivered puts the stock back.
export function shouldRestock(from, to) {
  return to === 'CANCELLED' && ['PENDING', 'PROCESSING', 'SHIPPED'].includes(from);
}

// Sellers can control whether their own listings are live, pending, or drafts.
export function resolveProductStatus(role, requested) {
  if (role === 'ADMIN') return requested;
  if (['DRAFT', 'PENDING', 'LIVE'].includes(requested)) return requested;
  throw new Error('Vendors cannot set this status');
}

