package dev.orderhub.orders;

import static dev.orderhub.support.TestShop.NORTH;
import static dev.orderhub.support.TestShop.SOUTH;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import dev.orderhub.inventory.StockReleased;
import dev.orderhub.inventory.StockReserved;
import dev.orderhub.payments.PaymentCaptured;
import dev.orderhub.payments.PaymentRefunded;
import dev.orderhub.pricing.PriceBreakdown;
import dev.orderhub.support.TestShop;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

class OrderLifecycleTest {

    private final TestShop shop = new TestShop();

    private static ErrorCode codeOf(Executable action) {
        return assertThrows(DomainException.class, action).getCode();
    }

    @Test
    void createsADraftAndEmitsOrderCreated() {
        Order order = shop.orders.createDraft("CUST-1", "FR");
        assertEquals("ORD-0001", order.id());
        assertEquals(OrderStatus.DRAFT, order.status());
        assertEquals(Money.ZERO, order.total());
        assertNull(order.pricing());
        assertEquals(List.of(new OrderCreated("ORD-0001", "CUST-1", "FR")), shop.events.ofType(OrderCreated.class));
    }

    @Test
    void refusesADraftForAnUnknownRegion() {
        assertEquals(ErrorCode.UNKNOWN_TAX_REGION, codeOf(() -> shop.orders.createDraft("CUST-1", "XX")));
    }

    @Test
    void addingTheSameSkuTwiceIncreasesTheLine() {
        Order order = shop.draft("MUG", 1, "MUG", 2);
        assertEquals(1, order.lines().size());
        assertEquals(3, order.line("MUG").quantity());
    }

    @Test
    void refusesInvalidLines() {
        Order order = shop.draft();
        assertEquals(ErrorCode.INVALID_QUANTITY, codeOf(() -> shop.orders.addLine(order.id(), "MUG", 0)));
        assertEquals(ErrorCode.PRODUCT_NOT_FOUND, codeOf(() -> shop.orders.addLine(order.id(), "BOWL", 1)));
        assertEquals(ErrorCode.ORDER_NOT_FOUND, codeOf(() -> shop.orders.addLine("ORD-9999", "MUG", 1)));
    }

    @Test
    void keepsTheUnitPriceFromWhenTheLineWasAdded() {
        Order order = shop.draft("MUG", 1);
        shop.catalog.changePrice("MUG", Money.ofCents(2000));
        assertEquals(Money.ofCents(1250), order.line("MUG").unitPrice());
        assertEquals(Money.ofCents(1500), shop.orders.quote(order.id()).total());
    }

    @Test
    void quotesWithoutChangingAnything() {
        Order order = shop.draft("MUG", 4, "TEE", 3, "CAP", 1);
        PriceBreakdown quote = shop.orders.quote(order.id());
        assertEquals(Money.ofCents(10496), quote.subtotal());
        assertEquals(Money.ofCents(2099), quote.tax());
        assertEquals(Money.ofCents(12595), quote.total());
        assertEquals(OrderStatus.DRAFT, order.status());
        assertEquals(12, shop.inventory.available("MUG"));
    }

    @Test
    void confirmReservesStockCapturesPaymentAndFixesThePrice() {
        Order order = shop.confirmed("MUG", 4, "TEE", 3, "CAP", 1);
        assertEquals(OrderStatus.CONFIRMED, order.status());
        assertEquals(Money.ofCents(12595), order.total());
        assertEquals(Money.ofCents(12595), shop.payments.paymentFor(order.id()).captured());
        assertEquals(0, shop.inventory.availableIn(NORTH, "MUG"));
        assertEquals(8, shop.inventory.availableIn(SOUTH, "MUG"));
        assertEquals(7, shop.inventory.availableIn(NORTH, "TEE"));
    }

    @Test
    void confirmEmitsReservationPaymentAndConfirmationEvents() {
        Order order = shop.draft("MUG", 4);
        shop.events.clear();
        shop.orders.confirm(order.id());
        assertEquals(List.of("PaymentCaptured", "StockReserved", "StockReserved", "OrderConfirmed"), shop.events.types());
        assertEquals(List.of(
                new StockReserved(order.id(), "MUG", NORTH, 2),
                new StockReserved(order.id(), "MUG", SOUTH, 2)), shop.events.ofType(StockReserved.class));
        assertEquals(Money.ofCents(5400), shop.events.ofType(PaymentCaptured.class).get(0).amount());
        assertEquals(List.of(new OrderConfirmed(order.id(), Money.ofCents(5400))), shop.events.ofType(OrderConfirmed.class));
    }

    @Test
    void refusesToConfirmAnEmptyOrder() {
        Order order = shop.draft();
        assertEquals(ErrorCode.EMPTY_ORDER, codeOf(() -> shop.orders.confirm(order.id())));
    }

    @Test
    void refusesToConfirmWithoutStockAndChangesNothing() {
        Order order = shop.draft("MUG", 13);
        shop.events.clear();
        assertEquals(ErrorCode.INSUFFICIENT_STOCK, codeOf(() -> shop.orders.confirm(order.id())));
        assertEquals(OrderStatus.DRAFT, order.status());
        assertEquals(12, shop.inventory.available("MUG"));
        assertTrue(shop.events.all().isEmpty());
    }

    @Test
    void aDeclinedPaymentLeavesTheOrderAsADraft() {
        Order order = shop.draft("MUG", 2);
        shop.events.clear();
        shop.gateway.declineNextCapture();
        assertEquals(ErrorCode.PAYMENT_DECLINED, codeOf(() -> shop.orders.confirm(order.id())));
        assertEquals(OrderStatus.DRAFT, order.status());
        assertEquals(12, shop.inventory.available("MUG"));
        assertTrue(shop.events.all().isEmpty());
    }

    @Test
    void refusesToEditAConfirmedOrder() {
        Order order = shop.confirmed("MUG", 1);
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.addLine(order.id(), "MUG", 1)));
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.confirm(order.id())));
    }

    @Test
    void shippingPartOfAnOrderMakesItPartiallyShipped() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 3);
        assertEquals(OrderStatus.PARTIALLY_SHIPPED, order.status());
        assertEquals(3, order.line("MUG").shippedQuantity());
        assertEquals(1, order.line("MUG").unshippedQuantity());
        assertEquals(0, shop.inventory.onHandIn(NORTH, "MUG"));
        assertEquals(9, shop.inventory.onHandIn(SOUTH, "MUG"));
        assertEquals(List.of(new OrderLineShipped(order.id(), "MUG", 3)), shop.events.ofType(OrderLineShipped.class));
    }

    @Test
    void shippingEverythingMakesItShipped() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 4);
        shop.orders.ship(order.id(), "CAP", 1);
        assertEquals(OrderStatus.SHIPPED, order.status());
        assertEquals(List.of(new OrderShipped(order.id())), shop.events.ofType(OrderShipped.class));
        assertTrue(shop.inventory.reservationsFor(order.id()).isEmpty());
    }

    @Test
    void refusesToShipMoreThanIsLeftOnTheLine() {
        Order order = shop.confirmed("MUG", 4);
        shop.orders.ship(order.id(), "MUG", 3);
        assertEquals(ErrorCode.SHIPMENT_EXCEEDS_REMAINING, codeOf(() -> shop.orders.ship(order.id(), "MUG", 2)));
        assertEquals(ErrorCode.INVALID_QUANTITY, codeOf(() -> shop.orders.ship(order.id(), "MUG", 0)));
        assertEquals(ErrorCode.ORDER_LINE_NOT_FOUND, codeOf(() -> shop.orders.ship(order.id(), "TEE", 1)));
    }

    @Test
    void refusesToShipADraft() {
        Order order = shop.draft("MUG", 1);
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.ship(order.id(), "MUG", 1)));
    }

    @Test
    void cancellingADraftClosesItWithoutRefund() {
        Order order = shop.draft("MUG", 1);
        shop.orders.cancel(order.id());
        assertEquals(OrderStatus.CANCELLED, order.status());
        assertEquals(List.of(new OrderCancelled(order.id(), Money.ZERO)), shop.events.ofType(OrderCancelled.class));
        assertTrue(shop.gateway.refunds().isEmpty());
    }

    @Test
    void cancellingAConfirmedOrderRefundsEverythingAndReleasesStock() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.events.clear();
        shop.orders.cancel(order.id());
        Money total = order.total();
        assertEquals(OrderStatus.CANCELLED, order.status());
        assertEquals(12, shop.inventory.available("MUG"));
        assertEquals(10, shop.inventory.available("CAP"));
        assertEquals(total, shop.gateway.refundedAmount(shop.payments.paymentFor(order.id()).paymentId()));
        assertEquals(List.of("PaymentRefunded", "StockReleased", "StockReleased", "StockReleased", "OrderCancelled"),
                shop.events.types());
        assertEquals(total, shop.events.ofType(PaymentRefunded.class).get(0).amount());
        assertEquals(3, shop.events.ofType(StockReleased.class).size());
        assertEquals(List.of(new OrderCancelled(order.id(), total)), shop.events.ofType(OrderCancelled.class));
    }

    @Test
    void aDeclinedRefundLeavesTheOrderConfirmed() {
        Order order = shop.confirmed("MUG", 2);
        shop.events.clear();
        shop.gateway.declineNextRefund();
        assertEquals(ErrorCode.PAYMENT_DECLINED, codeOf(() -> shop.orders.cancel(order.id())));
        assertEquals(OrderStatus.CONFIRMED, order.status());
        assertEquals(10, shop.inventory.available("MUG"));
        assertTrue(shop.events.all().isEmpty());
    }

    @Test
    void refusesToCancelAnOrderThatHasStartedShipping() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 1);
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.cancel(order.id())));
        shop.orders.ship(order.id(), "MUG", 3);
        shop.orders.ship(order.id(), "CAP", 1);
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.cancel(order.id())));
    }

    @Test
    void refusesToCancelTwice() {
        Order order = shop.draft("MUG", 1);
        shop.orders.cancel(order.id());
        assertEquals(ErrorCode.INVALID_ORDER_STATE, codeOf(() -> shop.orders.cancel(order.id())));
    }
}
