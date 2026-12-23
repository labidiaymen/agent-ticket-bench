package dev.orderhub.pricing;

import dev.orderhub.common.Money;
import java.util.ArrayList;
import java.util.List;

/**
 * Prices lines for a region.
 *
 * <p>Per line: gross = unit price x quantity; discount = the best applicable promotion, rounded
 * to the cent by {@link Money#applyRate(int)}; net = gross - discount. Lines with a quantity of
 * zero are left out. Tax is computed once, on the sum of the line nets, with the same rounding.
 * total = subtotal + tax.
 */
public final class PricingService {

    private final TaxTable taxTable;
    private final List<Promotion> promotions = new ArrayList<>();

    public PricingService(TaxTable taxTable) {
        this.taxTable = taxTable;
    }

    public void addPromotion(Promotion promotion) {
        promotions.add(promotion);
    }

    public List<Promotion> promotions() {
        return List.copyOf(promotions);
    }

    public void ensureRegion(String region) {
        taxTable.rateFor(region);
    }

    public PriceBreakdown price(List<PricingItem> items, String region) {
        int taxRate = taxTable.rateFor(region);
        List<PriceBreakdown.Line> lines = new ArrayList<>();
        Money subtotal = Money.ZERO;
        for (PricingItem item : items) {
            if (item.quantity() == 0) {
                continue;
            }
            Money gross = item.unitPrice().times(item.quantity());
            Money discount = bestDiscount(item.sku(), item.quantity(), gross);
            Money net = gross.minus(discount);
            lines.add(new PriceBreakdown.Line(item.sku(), item.quantity(), item.unitPrice(), gross, discount, net));
            subtotal = subtotal.plus(net);
        }
        Money tax = subtotal.applyRate(taxRate);
        return new PriceBreakdown(lines, subtotal, taxRate, tax, subtotal.plus(tax));
    }

    private Money bestDiscount(String sku, int quantity, Money gross) {
        Money best = Money.ZERO;
        for (Promotion promotion : promotions) {
            Money candidate = promotion.discountFor(sku, quantity, gross);
            if (candidate.isGreaterThan(best)) {
                best = candidate;
            }
        }
        return best;
    }
}
