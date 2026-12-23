# T-003: Some German orders are one cent short

**Type:** bug
**Priority:** medium
**Reporter:** customer support, on behalf of finance

## What we see

At the end of each month finance checks the VAT of every order against its own
calculation. Since the German shop opened, a few orders a week come out one cent low:
the VAT on the order is one cent below finance's figure, and so are the order total and
the amount taken from the customer's card. The difference is never more than one cent.

So far it has only been seen on orders to Germany (region `DE`, 19% VAT). Orders to
France (20%) have always matched. Most German orders match too.

## How to reproduce

The standard catalog: Enamel mug 12.50 (buy 3, get 10% off the line), Logo tee 19.99
(buy 3, get 15% off the line), Cotton cap 8.99.

1. Create a draft for `DE` with one Enamel mug and confirm it. The order shows subtotal
   12.50, VAT 2.37 and total 14.87, and 14.87 is captured. Finance expects VAT 2.38 and a
   total of 14.88.
2. Create a draft for `DE` with six Enamel mugs and confirm it. The offer applies, so the
   subtotal is 67.50. The order shows VAT 12.82 and total 80.32. Finance expects VAT 12.83
   and a total of 80.33.
3. For comparison: a draft for `DE` with one Enamel mug and two Cotton caps shows subtotal
   30.48, VAT 5.79 and total 36.27. Finance agrees with these.

The quote before confirmation shows the same figures as the confirmed order.

## Expected

Finance's figures are the right ones. The total, the amount captured and the refund when
the order is cancelled follow from them. Amounts that are right today stay as they are.
