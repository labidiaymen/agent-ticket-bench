package dev.orderhub.pricing;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class PricingServiceTest {

    private PricingService pricing;

    @BeforeEach
    void setUp() {
        pricing = new PricingService(new TaxTable().withRate("FR", 2000).withRate("DE", 1900));
        pricing.addPromotion(new QuantityDiscountPromotion("MUG", 3, 1000));
        pricing.addPromotion(new QuantityDiscountPromotion("TEE", 3, 1500));
    }

    private static PricingItem item(String sku, int quantity, long unitCents) {
        return new PricingItem(sku, quantity, Money.ofCents(unitCents));
    }

    @Test
    void pricesLinesWithoutPromotionAndAddsTax() {
        PriceBreakdown breakdown = pricing.price(List.of(item("CAP", 2, 899)), "FR");
        assertEquals(Money.ofCents(1798), breakdown.subtotal());
        assertEquals(Money.ofCents(360), breakdown.tax());
        assertEquals(Money.ofCents(2158), breakdown.total());
    }

    @Test
    void appliesQuantityDiscountFromTheThreshold() {
        PriceBreakdown breakdown = pricing.price(List.of(item("MUG", 3, 1250)), "FR");
        assertEquals(Money.ofCents(375), breakdown.line("MUG").discount());
        assertEquals(Money.ofCents(3375), breakdown.line("MUG").net());
        assertEquals(Money.ofCents(4050), breakdown.total());
    }

    @Test
    void noDiscountBelowTheThreshold() {
        PriceBreakdown breakdown = pricing.price(List.of(item("MUG", 2, 1250)), "FR");
        assertEquals(Money.ZERO, breakdown.line("MUG").discount());
        assertEquals(Money.ofCents(3000), breakdown.total());
    }

    @Test
    void roundsDiscountPerLineAndTaxOncePerOrder() {
        PriceBreakdown breakdown = pricing.price(List.of(item("TEE", 3, 1999), item("CAP", 1, 899)), "DE");
        assertEquals(Money.ofCents(900), breakdown.line("TEE").discount());
        assertEquals(Money.ofCents(5996), breakdown.subtotal());
        assertEquals(Money.ofCents(1139), breakdown.tax());
        assertEquals(Money.ofCents(7135), breakdown.total());
    }

    @Test
    void theLargestApplicableDiscountWins() {
        pricing.addPromotion(new QuantityDiscountPromotion("MUG", 2, 500));
        pricing.addPromotion(new QuantityDiscountPromotion("MUG", 4, 2000));
        assertEquals(Money.ofCents(125), pricing.price(List.of(item("MUG", 2, 1250)), "FR").line("MUG").discount());
        assertEquals(Money.ofCents(1000), pricing.price(List.of(item("MUG", 4, 1250)), "FR").line("MUG").discount());
    }

    @Test
    void leavesOutLinesWithNoQuantityAndPricesNothingAsZero() {
        PriceBreakdown breakdown = pricing.price(List.of(item("MUG", 0, 1250)), "FR");
        assertEquals(List.of(), breakdown.lines());
        assertEquals(Money.ZERO, breakdown.total());
    }

    @Test
    void refusesUnknownRegions() {
        DomainException error = assertThrows(DomainException.class, () -> pricing.price(List.of(item("CAP", 1, 899)), "XX"));
        assertEquals(ErrorCode.UNKNOWN_TAX_REGION, error.getCode());
    }
}
