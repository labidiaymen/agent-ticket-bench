// Applies discount codes to an order total. All amounts are integer cents.
const PERCENT = { SAVE10: 10, SAVE15: 15, SAVE20: 20 };
const FIXED = { FLAT500: 500, FLAT1000: 1000 };

/** Returns the amount to pay in cents after applying the codes. */
export function applyDiscount(totalCents, codes = []) {
  let discount = 0;
  for (const code of codes) {
    if (Object.hasOwn(PERCENT, code)) {
      discount += Math.floor((totalCents * PERCENT[code] + 50) / 100);
    } else if (Object.hasOwn(FIXED, code)) {
      discount += FIXED[code];
    }
  }
  return Math.max(0, totalCents - discount);
}
