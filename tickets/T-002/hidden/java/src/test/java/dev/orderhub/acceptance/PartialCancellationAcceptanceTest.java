package dev.orderhub.acceptance;

import static dev.orderhub.acceptance.AcceptanceShop.NORTH;
import static dev.orderhub.acceptance.AcceptanceShop.SOUTH;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.Money;
import dev.orderhub.inventory.StockReleased;
import dev.orderhub.orders.LineCancellation;
import dev.orderhub.orders.Order;
import dev.orderhub.orders.OrderCancelled;
import dev.orderhub.orders.OrderLinesCancelled;
import dev.orderhub.orders.OrderShipped;
import dev.orderhub.orders.OrderStatus;
import dev.orderhub.payments.GatewayRefund;
import dev.orderhub.payments.PaymentRefunded;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.function.Executable;

class PartialCancellationAcceptanceTest {

    private final AcceptanceShop shop = new AcceptanceShop();

    private static List<LineCancellation> cancel(Object... skuAndQuantity) {
        List<LineCancellation> request = new ArrayList<>();
        for (int index = 0; index < skuAndQuantity.length; index += 2) {
            request.add(new LineCancellation((String) skuAndQuantity[index], (Integer) skuAndQuantity[index + 1]));
        }
        return request;
    }

    private static String codeOf(Executable action) {
        return assertThrows(DomainException.class, action).getCode().name();
    }

    private static List<String> released(List<StockReleased> events) {
        return events.stream().map(event -> event.sku() + "@" + event.warehouseId() + "x" + event.quantity()).toList();
    }

    private void assertRefusedWithoutChange(Order order, String expectedCode, List<LineCancellation> request) {
        String before = shop.snapshot(order);
        shop.events.clear();
        assertEquals(expectedCode, codeOf(() -> shop.orders.cancelLines(order.id(), request)));
        assertEquals(before, shop.snapshot(order));
        assertEquals(List.of(), shop.events.types());
    }

    @Test
    void h01_releasesCancelledUnitsToTheWarehouseTheyWereReservedFrom() {
        Order order = shop.confirmed("MUG", 4);
        shop.events.clear();
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(0, shop.inventory.availableIn(NORTH, "MUG"));
        assertEquals(2, shop.inventory.reservedIn(NORTH, "MUG"));
        assertEquals(9, shop.inventory.availableIn(SOUTH, "MUG"));
        assertEquals(1, shop.inventory.reservedIn(SOUTH, "MUG"));
        assertEquals(List.of("MUG@WH-SOUTHx1"), released(shop.events.ofType(StockReleased.class)));
    }

    @Test
    void h02_releasesAcrossWarehousesInReverseAllocationOrder() {
        Order order = shop.confirmed("MUG", 4);
        shop.events.clear();
        shop.orders.cancelLines(order.id(), cancel("MUG", 3));
        assertEquals(1, shop.inventory.availableIn(NORTH, "MUG"));
        assertEquals(10, shop.inventory.availableIn(SOUTH, "MUG"));
        assertEquals(List.of("MUG@WH-SOUTHx2", "MUG@WH-NORTHx1"), released(shop.events.ofType(StockReleased.class)));
    }

    @Test
    void h03_neverReleasesUnitsThatHaveShipped() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 1);
        shop.events.clear();
        shop.orders.cancelLines(order.id(), cancel("MUG", 3));
        assertEquals(1, shop.inventory.onHandIn(NORTH, "MUG"));
        assertEquals(0, shop.inventory.reservedIn(NORTH, "MUG"));
        assertEquals(10, shop.inventory.onHandIn(SOUTH, "MUG"));
        assertEquals(0, shop.inventory.reservedIn(SOUTH, "MUG"));
        assertEquals(List.of("MUG@WH-SOUTHx2", "MUG@WH-NORTHx1"), released(shop.events.ofType(StockReleased.class)));
        assertEquals(1, shop.inventory.reservedIn(NORTH, "CAP"));
    }

    @Test
    void h04_aLineThatStaysAtTheThresholdKeepsItsDiscount() {
        Order order = shop.confirmed("MUG", 5);
        assertEquals(Money.ofCents(6750), order.total());
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(Money.ofCents(1350), refund);
        assertEquals(Money.ofCents(5400), order.total());
        assertEquals(Money.ofCents(500), order.pricing().line("MUG").discount());
    }

    @Test
    void h05_aLineThatDropsBelowTheThresholdLosesItsDiscount() {
        Order order = shop.confirmed("MUG", 3);
        assertEquals(Money.ofCents(4050), order.total());
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(Money.ofCents(1050), refund);
        assertEquals(Money.ofCents(3000), order.total());
        assertEquals(Money.ZERO, order.pricing().line("MUG").discount());
    }

    @Test
    void h06_refundIsTheCurrentTotalMinusTheNewTotalWithTaxAndRounding() {
        Order order = shop.confirmed("MUG", 4, "TEE", 3, "CAP", 1);
        assertEquals(Money.ofCents(12595), order.total());
        Money refund = shop.orders.cancelLines(order.id(), cancel("TEE", 1, "CAP", 1));
        assertEquals(Money.ofCents(2397), refund);
        assertEquals(Money.ofCents(10198), order.total());
        assertEquals(Money.ofCents(1700), order.pricing().tax());
    }

    @Test
    void h07_theRefundGoesThroughThePaymentGateway() {
        Order order = shop.confirmed("MUG", 3);
        String paymentId = shop.payments.paymentFor(order.id()).paymentId();
        shop.events.clear();
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(List.of(new GatewayRefund("REF-0001", paymentId, Money.ofCents(1050))), shop.gateway.refunds());
        assertEquals(Money.ofCents(1050), shop.payments.paymentFor(order.id()).refunded());
        assertEquals(Money.ofCents(3000), shop.payments.paymentFor(order.id()).net());
        assertEquals(List.of(new PaymentRefunded(order.id(), paymentId, "REF-0001", Money.ofCents(1050))),
                shop.events.ofType(PaymentRefunded.class));
    }

    @Test
    void h08_theLineKeepsItsOrderedQuantityAndTracksTheCancelledUnits() {
        Order order = shop.confirmed("MUG", 4);
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(4, order.line("MUG").quantity());
        assertEquals(1, order.line("MUG").cancelledQuantity());
        assertEquals(3, order.line("MUG").unshippedQuantity());
        assertEquals(3, order.pricing().line("MUG").quantity());
        assertEquals(Money.ofCents(4050), order.total());
        assertEquals(OrderStatus.CONFIRMED, order.status());
    }

    @Test
    void h09_publishesOneOrderLinesCancelledWithTheLinesTheRefundAndTheNewTotal() {
        Order order = shop.confirmed("MUG", 4, "TEE", 3, "CAP", 1);
        shop.orders.cancelLines(order.id(), cancel("TEE", 1, "CAP", 1));
        List<OrderLinesCancelled> published = shop.events.ofType(OrderLinesCancelled.class);
        assertEquals(1, published.size());
        OrderLinesCancelled event = published.get(0);
        assertEquals(order.id(), event.orderId());
        assertEquals(List.of("TEE:1", "CAP:1"),
                event.lines().stream().map(line -> line.sku() + ":" + line.quantity()).toList());
        assertEquals(Money.ofCents(2397), event.refund());
        assertEquals(Money.ofCents(10198), event.newTotal());
    }

    @Test
    void h10_emitsTheExistingStockAndPaymentEventsAndNothingElse() {
        Order order = shop.confirmed("MUG", 4);
        shop.events.clear();
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(List.of("OrderLinesCancelled", "PaymentRefunded", "StockReleased"),
                shop.events.types().stream().sorted().toList());
        assertEquals(Money.ofCents(1350), shop.events.ofType(PaymentRefunded.class).get(0).amount());
        assertEquals(order.id(), shop.events.ofType(StockReleased.class).get(0).orderId());
    }

    @Test
    void h11_aPartiallyShippedOrderStaysPartiallyShippedWhileUnitsRemain() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 2);
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(OrderStatus.PARTIALLY_SHIPPED, order.status());
        assertEquals(Money.ofCents(1350), refund);
        assertEquals(Money.ofCents(5129), order.total());
    }

    @Test
    void h12_cancellingEveryUnitOfAConfirmedOrderCancelsIt() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.events.clear();
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 4, "CAP", 1));
        assertEquals(Money.ofCents(6479), refund);
        assertEquals(OrderStatus.CANCELLED, order.status());
        assertEquals(Money.ZERO, order.total());
        assertEquals(12, shop.inventory.available("MUG"));
        assertEquals(10, shop.inventory.available("CAP"));
        assertEquals(List.of(new OrderCancelled(order.id(), Money.ofCents(6479))), shop.events.ofType(OrderCancelled.class));
        List<String> types = shop.events.types();
        assertTrue(types.indexOf("OrderLinesCancelled") < types.indexOf("OrderCancelled"));
        assertEquals(Money.ofCents(6479), shop.events.ofType(OrderLinesCancelled.class).get(0).refund());
    }

    @Test
    void h13_cancellingEveryUnshippedUnitOfAPartiallyShippedOrderShipsIt() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.ship(order.id(), "MUG", 2);
        shop.events.clear();
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 2, "CAP", 1));
        assertEquals(Money.ofCents(3479), refund);
        assertEquals(Money.ofCents(3000), order.total());
        assertEquals(OrderStatus.SHIPPED, order.status());
        assertEquals(List.of(new OrderShipped(order.id())), shop.events.ofType(OrderShipped.class));
        assertEquals(List.of(), shop.events.ofType(OrderCancelled.class));
        List<String> types = shop.events.types();
        assertTrue(types.indexOf("OrderLinesCancelled") < types.indexOf("OrderShipped"));
        assertEquals(10, shop.inventory.availableIn(SOUTH, "MUG"));
        assertEquals(5, shop.inventory.availableIn(NORTH, "CAP"));
    }

    @Test
    void h14_refusesToCancelShippedUnitsAndChangesNothing() {
        Order order = shop.confirmed("MUG", 4);
        shop.orders.ship(order.id(), "MUG", 2);
        assertRefusedWithoutChange(order, "CANCEL_SHIPPED_UNITS", cancel("MUG", 3));
    }

    @Test
    void h15_refusesToCancelMoreUnitsThanRemainAndChangesNothing() {
        Order order = shop.confirmed("MUG", 4);
        assertRefusedWithoutChange(order, "CANCEL_EXCEEDS_REMAINING", cancel("MUG", 5));
    }

    @Test
    void h16_refusesADraftOrder() {
        Order order = shop.draft("MUG", 2);
        assertRefusedWithoutChange(order, "INVALID_ORDER_STATE", cancel("MUG", 1));
    }

    @Test
    void h17_refusesACancelledOrder() {
        Order order = shop.confirmed("MUG", 2);
        shop.orders.cancel(order.id());
        assertRefusedWithoutChange(order, "INVALID_ORDER_STATE", cancel("MUG", 1));
    }

    @Test
    void h18_refusesAShippedOrder() {
        Order order = shop.confirmed("MUG", 2);
        shop.orders.ship(order.id(), "MUG", 2);
        assertRefusedWithoutChange(order, "INVALID_ORDER_STATE", cancel("MUG", 1));
    }

    @Test
    void h19_oneInvalidLineRefusesTheWholeRequest() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        assertRefusedWithoutChange(order, "ORDER_LINE_NOT_FOUND", cancel("MUG", 1, "TEE", 1));
        assertRefusedWithoutChange(order, "CANCEL_EXCEEDS_REMAINING", cancel("MUG", 1, "CAP", 2));
        assertEquals(0, order.line("MUG").cancelledQuantity());
    }

    @Test
    void h20_refusesQuantitiesThatAreNotPositive() {
        Order order = shop.confirmed("MUG", 4);
        assertRefusedWithoutChange(order, "INVALID_QUANTITY", cancel("MUG", 0));
        assertRefusedWithoutChange(order, "INVALID_QUANTITY", cancel("MUG", -1));
    }

    @Test
    void h21_aDeclinedRefundChangesNothing() {
        Order order = shop.confirmed("MUG", 4);
        shop.gateway.declineNextRefund();
        assertRefusedWithoutChange(order, "PAYMENT_DECLINED", cancel("MUG", 1));
    }

    @Test
    void h22_aSecondCancellationRefundsAgainstTheTotalLeftByTheFirst() {
        Order order = shop.confirmed("MUG", 4);
        assertEquals(Money.ofCents(1350), shop.orders.cancelLines(order.id(), cancel("MUG", 1)));
        assertEquals(Money.ofCents(1050), shop.orders.cancelLines(order.id(), cancel("MUG", 1)));
        assertEquals(Money.ofCents(3000), order.total());
        assertEquals(2, order.line("MUG").cancelledQuantity());
        assertEquals(Money.ofCents(2400), shop.payments.paymentFor(order.id()).refunded());
        assertRefusedWithoutChange(order, "CANCEL_EXCEEDS_REMAINING", cancel("MUG", 3));
    }

    @Test
    void h23_usesTheUnitPriceTheOrderWasConfirmedWith() {
        Order order = shop.confirmed("MUG", 3);
        shop.catalog.changePrice("MUG", Money.ofCents(2000));
        Money refund = shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals(Money.ofCents(1050), refund);
        assertEquals(Money.ofCents(3000), order.total());
    }

    @Test
    void h24_shippingAfterACancellationOnlyAllowsTheUnitsThatAreLeft() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        assertEquals("SHIPMENT_EXCEEDS_REMAINING", codeOf(() -> shop.orders.ship(order.id(), "MUG", 4)));
        shop.orders.ship(order.id(), "MUG", 3);
        assertEquals(OrderStatus.PARTIALLY_SHIPPED, order.status());
        shop.orders.ship(order.id(), "CAP", 1);
        assertEquals(OrderStatus.SHIPPED, order.status());
        assertEquals(1, shop.events.ofType(OrderShipped.class).size());
        assertEquals(List.of(), shop.inventory.reservationsFor(order.id()));
    }

    @Test
    void h25_cancellingTheWholeOrderAfterwardsRefundsOnlyWhatIsLeft() {
        Order order = shop.confirmed("MUG", 4, "CAP", 1);
        String paymentId = shop.payments.paymentFor(order.id()).paymentId();
        shop.orders.cancelLines(order.id(), cancel("MUG", 1));
        shop.orders.cancel(order.id());
        assertEquals(OrderStatus.CANCELLED, order.status());
        assertEquals(List.of(new OrderCancelled(order.id(), Money.ofCents(5129))), shop.events.ofType(OrderCancelled.class));
        assertEquals(Money.ofCents(6479), shop.gateway.refundedAmount(paymentId));
        assertEquals(12, shop.inventory.available("MUG"));
        assertEquals(10, shop.inventory.available("CAP"));
    }
}
