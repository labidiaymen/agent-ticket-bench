package dev.orderhub.acceptance;

import static org.junit.jupiter.api.Assertions.assertEquals;

import dev.orderhub.common.Money;
import dev.orderhub.orders.Order;
import dev.orderhub.orders.OrderCancelled;
import dev.orderhub.orders.OrderConfirmed;
import dev.orderhub.payments.Payment;
import dev.orderhub.pricing.PriceBreakdown;
import dev.orderhub.pricing.PricingItem;
import dev.orderhub.pricing.QuantityDiscountPromotion;
import java.util.List;
import org.junit.jupiter.api.Test;

class OrderAmountsAcceptanceTest {

    private final AcceptanceShop shop = new AcceptanceShop();

    private static PricingItem item(String sku, int quantity, long unitCents) {
        return new PricingItem(sku, quantity, Money.ofCents(unitCents));
    }

    private static long rate(long amountCents, int basisPoints) {
        return Money.ofCents(amountCents).applyRate(basisPoints).cents();
    }

    @Test
    void a01_oneMugToDeHasVat238AndTotalAndCapture1488() {
        Order order = shop.confirmed("DE", "MUG", 1);
        assertEquals(1250, order.pricing().subtotal().cents());
        assertEquals(238, order.pricing().tax().cents());
        assertEquals(1488, order.total().cents());
        assertEquals(1488, shop.captured(order));
        assertEquals(1488, shop.events.ofType(OrderConfirmed.class).get(0).total().cents());
    }

    @Test
    void a02_sixMugsToDeHaveVat1283AndTotalAndCapture8033() {
        Order order = shop.confirmed("DE", "MUG", 6);
        assertEquals(750, order.pricing().line("MUG").discount().cents());
        assertEquals(6750, order.pricing().subtotal().cents());
        assertEquals(1283, order.pricing().tax().cents());
        assertEquals(8033, order.total().cents());
        assertEquals(8033, shop.captured(order));
    }

    @Test
    void a03_oneMugAndTwoCapsToDeStayAt3627() {
        Order order = shop.confirmed("DE", "MUG", 1, "CAP", 2);
        assertEquals(3048, order.pricing().subtotal().cents());
        assertEquals(579, order.pricing().tax().cents());
        assertEquals(3627, order.total().cents());
        assertEquals(3627, shop.captured(order));
    }

    @Test
    void a04_theQuoteShowsTheCorrectedFigures() {
        PriceBreakdown one = shop.orders.quote(shop.draft("DE", "MUG", 1).id());
        assertEquals(238, one.tax().cents());
        assertEquals(1488, one.total().cents());
        PriceBreakdown six = shop.orders.quote(shop.draft("DE", "MUG", 6).id());
        assertEquals(1283, six.tax().cents());
        assertEquals(8033, six.total().cents());
    }

    @Test
    void a05_cancellingTheOrderRefundsTheCorrectedTotal() {
        Order order = shop.confirmed("DE", "MUG", 1);
        shop.events.clear();
        shop.orders.cancel(order.id());
        Payment payment = shop.payments.paymentFor(order.id());
        assertEquals(1488, shop.gateway.refundedAmount(payment.paymentId()).cents());
        assertEquals(0, payment.net().cents());
        assertEquals(1488, shop.events.ofType(OrderCancelled.class).get(0).refund().cents());
    }

    @Test
    void a06_aLineDiscountOfExactlyHalfACentRoundsUp() {
        PriceBreakdown breakdown = shop.pricing.price(List.of(item("TEE", 10, 1999)), "FR");
        assertEquals(19990, breakdown.line("TEE").gross().cents());
        assertEquals(2999, breakdown.line("TEE").discount().cents());
        assertEquals(16991, breakdown.line("TEE").net().cents());
        assertEquals(3398, breakdown.tax().cents());
        assertEquals(20389, breakdown.total().cents());
    }

    @Test
    void a07_tenTeesToFrAreCharged20389() {
        Order order = shop.confirmed("FR", "TEE", 10);
        assertEquals(2999, order.pricing().line("TEE").discount().cents());
        assertEquals(20389, order.total().cents());
        assertEquals(20389, shop.captured(order));
    }

    @Test
    void a08_aHalfCentDiscountAndAHalfCentTaxInOneOrder() {
        PriceBreakdown breakdown = shop.pricing.price(List.of(item("TEE", 10, 1999), item("PIN", 1, 59)), "DE");
        assertEquals(2999, breakdown.line("TEE").discount().cents());
        assertEquals(17050, breakdown.subtotal().cents());
        assertEquals(3240, breakdown.tax().cents());
        assertEquals(20290, breakdown.total().cents());
    }

    @Test
    void a09_promotionsRoundAHalfCentDiscountUp() {
        assertEquals(2999, new QuantityDiscountPromotion("TEE", 3, 1500).discountFor("TEE", 10, Money.ofCents(19990)).cents());
        assertEquals(126, new QuantityDiscountPromotion("MUG", 1, 1000).discountFor("MUG", 1, Money.ofCents(1255)).cents());
    }

    @Test
    void a10_applyRateRoundsPositiveHalvesAwayFromZero() {
        assertEquals(1, rate(5, 1000));
        assertEquals(2, rate(15, 1000));
        assertEquals(238, rate(1250, 1900));
        assertEquals(1283, rate(6750, 1900));
        assertEquals(2999, rate(19990, 1500));
    }

    @Test
    void a11_applyRateRoundsNegativeHalvesAwayFromZero() {
        assertEquals(-1, rate(-5, 1000));
        assertEquals(-238, rate(-1250, 1900));
        assertEquals(-2999, rate(-19990, 1500));
    }

    @Test
    void a12_amountsThatAreNotHalvesKeepTheirRounding() {
        assertEquals(0, rate(4, 1000));
        assertEquals(1, rate(6, 1000));
        assertEquals(900, rate(5997, 1500));
        assertEquals(360, rate(1798, 2000));
        assertEquals(579, rate(3048, 1900));
        assertEquals(0, rate(0, 1900));
        assertEquals(0, rate(-4, 1000));
        assertEquals(-1, rate(-6, 1000));
        assertEquals(-900, rate(-5997, 1500));
    }
}
