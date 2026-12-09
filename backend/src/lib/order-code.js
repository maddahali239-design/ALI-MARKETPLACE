// Customer-facing order number: ALV-10001, ALV-10002...
export const orderCode = (number) => `ALV-${10000 + number}`;

// "ALV-10042", "alv10042" or "10042" -> 42. Returns null when the text is not an order number.
export function parseOrderCode(text) {
  const m = /^(?:alv-?)?(\d{5,9})$/i.exec(String(text).trim());
  if (!m) return null;
  const n = Number(m[1]) - 10000;
  return n > 0 ? n : null;
}

