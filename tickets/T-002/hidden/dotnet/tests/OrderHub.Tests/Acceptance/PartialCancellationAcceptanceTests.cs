using OrderHub.Common;
using OrderHub.Inventory;
using OrderHub.Orders;
using OrderHub.Payments;
using static OrderHub.Tests.Acceptance.AcceptanceShop;

namespace OrderHub.Tests.Acceptance;

public class PartialCancellationAcceptanceTests
{
    private readonly AcceptanceShop _shop = new();

    private static IReadOnlyList<LineCancellation> Cancel(params (string Sku, int Quantity)[] lines) =>
        lines.Select(line => new LineCancellation(line.Sku, line.Quantity)).ToList();

    private static string CodeOf(Action action) => Assert.Throws<DomainException>(action).Code.ToString();

    private static IReadOnlyList<string> Released(IEnumerable<StockReleased> events) =>
        events.Select(released => $"{released.Sku}@{released.WarehouseId}x{released.Quantity}").ToList();

    private void AssertRefusedWithoutChange(Order order, string expectedCode, IReadOnlyList<LineCancellation> request)
    {
        string before = _shop.Snapshot(order);
        _shop.Events.Clear();
        Assert.Equal(expectedCode, CodeOf(() => _shop.Orders.CancelLines(order.Id, request)));
        Assert.Equal(before, _shop.Snapshot(order));
        Assert.Empty(_shop.Events.Types);
    }

    [Fact]
    public void H01_ReleasesCancelledUnitsToTheWarehouseTheyWereReservedFrom()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Events.Clear();
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(0, _shop.Inventory.AvailableIn(North, "MUG"));
        Assert.Equal(2, _shop.Inventory.ReservedIn(North, "MUG"));
        Assert.Equal(9, _shop.Inventory.AvailableIn(South, "MUG"));
        Assert.Equal(1, _shop.Inventory.ReservedIn(South, "MUG"));
        Assert.Equal(new[] { "MUG@WH-SOUTHx1" }, Released(_shop.Events.OfType<StockReleased>()));
    }

    [Fact]
    public void H02_ReleasesAcrossWarehousesInReverseAllocationOrder()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Events.Clear();
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 3)));
        Assert.Equal(1, _shop.Inventory.AvailableIn(North, "MUG"));
        Assert.Equal(10, _shop.Inventory.AvailableIn(South, "MUG"));
        Assert.Equal(new[] { "MUG@WH-SOUTHx2", "MUG@WH-NORTHx1" }, Released(_shop.Events.OfType<StockReleased>()));
    }

    [Fact]
    public void H03_NeverReleasesUnitsThatHaveShipped()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 1);
        _shop.Events.Clear();
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 3)));
        Assert.Equal(1, _shop.Inventory.OnHandIn(North, "MUG"));
        Assert.Equal(0, _shop.Inventory.ReservedIn(North, "MUG"));
        Assert.Equal(10, _shop.Inventory.OnHandIn(South, "MUG"));
        Assert.Equal(0, _shop.Inventory.ReservedIn(South, "MUG"));
        Assert.Equal(new[] { "MUG@WH-SOUTHx2", "MUG@WH-NORTHx1" }, Released(_shop.Events.OfType<StockReleased>()));
        Assert.Equal(1, _shop.Inventory.ReservedIn(North, "CAP"));
    }

    [Fact]
    public void H04_ALineThatStaysAtTheThresholdKeepsItsDiscount()
    {
        var order = _shop.Confirmed(("MUG", 5));
        Assert.Equal(Money.OfCents(6750), order.Total);
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(Money.OfCents(1350), refund);
        Assert.Equal(Money.OfCents(5400), order.Total);
        Assert.Equal(Money.OfCents(500), order.Pricing!.Line("MUG").Discount);
    }

    [Fact]
    public void H05_ALineThatDropsBelowTheThresholdLosesItsDiscount()
    {
        var order = _shop.Confirmed(("MUG", 3));
        Assert.Equal(Money.OfCents(4050), order.Total);
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(Money.OfCents(1050), refund);
        Assert.Equal(Money.OfCents(3000), order.Total);
        Assert.Equal(Money.Zero, order.Pricing!.Line("MUG").Discount);
    }

    [Fact]
    public void H06_RefundIsTheCurrentTotalMinusTheNewTotalWithTaxAndRounding()
    {
        var order = _shop.Confirmed(("MUG", 4), ("TEE", 3), ("CAP", 1));
        Assert.Equal(Money.OfCents(12595), order.Total);
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("TEE", 1), ("CAP", 1)));
        Assert.Equal(Money.OfCents(2397), refund);
        Assert.Equal(Money.OfCents(10198), order.Total);
        Assert.Equal(Money.OfCents(1700), order.Pricing!.Tax);
    }

    [Fact]
    public void H07_TheRefundGoesThroughThePaymentGateway()
    {
        var order = _shop.Confirmed(("MUG", 3));
        string paymentId = _shop.Payments.PaymentFor(order.Id).PaymentId;
        _shop.Events.Clear();
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(new[] { new GatewayRefund("REF-0001", paymentId, Money.OfCents(1050)) }, _shop.Gateway.Refunds);
        Assert.Equal(Money.OfCents(1050), _shop.Payments.PaymentFor(order.Id).Refunded);
        Assert.Equal(Money.OfCents(3000), _shop.Payments.PaymentFor(order.Id).Net);
        Assert.Equal(new[] { new PaymentRefunded(order.Id, paymentId, "REF-0001", Money.OfCents(1050)) },
            _shop.Events.OfType<PaymentRefunded>());
    }

    [Fact]
    public void H08_TheLineKeepsItsOrderedQuantityAndTracksTheCancelledUnits()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(4, order.Line("MUG").Quantity);
        Assert.Equal(1, order.Line("MUG").CancelledQuantity);
        Assert.Equal(3, order.Line("MUG").UnshippedQuantity);
        Assert.Equal(3, order.Pricing!.Line("MUG").Quantity);
        Assert.Equal(Money.OfCents(4050), order.Total);
        Assert.Equal(OrderStatus.Confirmed, order.Status);
    }

    [Fact]
    public void H09_PublishesOneOrderLinesCancelledWithTheLinesTheRefundAndTheNewTotal()
    {
        var order = _shop.Confirmed(("MUG", 4), ("TEE", 3), ("CAP", 1));
        _shop.Orders.CancelLines(order.Id, Cancel(("TEE", 1), ("CAP", 1)));
        var published = _shop.Events.OfType<OrderLinesCancelled>();
        Assert.Single(published);
        var cancelled = published[0];
        Assert.Equal(order.Id, cancelled.OrderId);
        Assert.Equal(new[] { "TEE:1", "CAP:1" }, cancelled.Lines.Select(line => $"{line.Sku}:{line.Quantity}"));
        Assert.Equal(Money.OfCents(2397), cancelled.Refund);
        Assert.Equal(Money.OfCents(10198), cancelled.NewTotal);
    }

    [Fact]
    public void H10_EmitsTheExistingStockAndPaymentEventsAndNothingElse()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Events.Clear();
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(new[] { "OrderLinesCancelled", "PaymentRefunded", "StockReleased" },
            _shop.Events.Types.OrderBy(type => type, StringComparer.Ordinal));
        Assert.Equal(Money.OfCents(1350), _shop.Events.OfType<PaymentRefunded>()[0].Amount);
        Assert.Equal(order.Id, _shop.Events.OfType<StockReleased>()[0].OrderId);
    }

    [Fact]
    public void H11_APartiallyShippedOrderStaysPartiallyShippedWhileUnitsRemain()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 2);
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(OrderStatus.PartiallyShipped, order.Status);
        Assert.Equal(Money.OfCents(1350), refund);
        Assert.Equal(Money.OfCents(5129), order.Total);
    }

    [Fact]
    public void H12_CancellingEveryUnitOfAConfirmedOrderCancelsIt()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Events.Clear();
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 4), ("CAP", 1)));
        Assert.Equal(Money.OfCents(6479), refund);
        Assert.Equal(OrderStatus.Cancelled, order.Status);
        Assert.Equal(Money.Zero, order.Total);
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
        Assert.Equal(10, _shop.Inventory.Available("CAP"));
        Assert.Equal(new[] { new OrderCancelled(order.Id, Money.OfCents(6479)) }, _shop.Events.OfType<OrderCancelled>());
        var types = _shop.Events.Types.ToList();
        Assert.True(types.IndexOf("OrderLinesCancelled") < types.IndexOf("OrderCancelled"));
        Assert.Equal(Money.OfCents(6479), _shop.Events.OfType<OrderLinesCancelled>()[0].Refund);
    }

    [Fact]
    public void H13_CancellingEveryUnshippedUnitOfAPartiallyShippedOrderShipsIt()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 2);
        _shop.Events.Clear();
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 2), ("CAP", 1)));
        Assert.Equal(Money.OfCents(3479), refund);
        Assert.Equal(Money.OfCents(3000), order.Total);
        Assert.Equal(OrderStatus.Shipped, order.Status);
        Assert.Equal(new[] { new OrderShipped(order.Id) }, _shop.Events.OfType<OrderShipped>());
        Assert.Empty(_shop.Events.OfType<OrderCancelled>());
        var types = _shop.Events.Types.ToList();
        Assert.True(types.IndexOf("OrderLinesCancelled") < types.IndexOf("OrderShipped"));
        Assert.Equal(10, _shop.Inventory.AvailableIn(South, "MUG"));
        Assert.Equal(5, _shop.Inventory.AvailableIn(North, "CAP"));
    }

    [Fact]
    public void H14_RefusesToCancelShippedUnitsAndChangesNothing()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Orders.Ship(order.Id, "MUG", 2);
        AssertRefusedWithoutChange(order, "CancelShippedUnits", Cancel(("MUG", 3)));
    }

    [Fact]
    public void H15_RefusesToCancelMoreUnitsThanRemainAndChangesNothing()
    {
        var order = _shop.Confirmed(("MUG", 4));
        AssertRefusedWithoutChange(order, "CancelExceedsRemaining", Cancel(("MUG", 5)));
    }

    [Fact]
    public void H16_RefusesADraftOrder()
    {
        var order = _shop.Draft(("MUG", 2));
        AssertRefusedWithoutChange(order, "InvalidOrderState", Cancel(("MUG", 1)));
    }

    [Fact]
    public void H17_RefusesACancelledOrder()
    {
        var order = _shop.Confirmed(("MUG", 2));
        _shop.Orders.Cancel(order.Id);
        AssertRefusedWithoutChange(order, "InvalidOrderState", Cancel(("MUG", 1)));
    }

    [Fact]
    public void H18_RefusesAShippedOrder()
    {
        var order = _shop.Confirmed(("MUG", 2));
        _shop.Orders.Ship(order.Id, "MUG", 2);
        AssertRefusedWithoutChange(order, "InvalidOrderState", Cancel(("MUG", 1)));
    }

    [Fact]
    public void H19_OneInvalidLineRefusesTheWholeRequest()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        AssertRefusedWithoutChange(order, "OrderLineNotFound", Cancel(("MUG", 1), ("TEE", 1)));
        AssertRefusedWithoutChange(order, "CancelExceedsRemaining", Cancel(("MUG", 1), ("CAP", 2)));
        Assert.Equal(0, order.Line("MUG").CancelledQuantity);
    }

    [Fact]
    public void H20_RefusesQuantitiesThatAreNotPositive()
    {
        var order = _shop.Confirmed(("MUG", 4));
        AssertRefusedWithoutChange(order, "InvalidQuantity", Cancel(("MUG", 0)));
        AssertRefusedWithoutChange(order, "InvalidQuantity", Cancel(("MUG", -1)));
    }

    [Fact]
    public void H21_ADeclinedRefundChangesNothing()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Gateway.DeclineNextRefund();
        AssertRefusedWithoutChange(order, "PaymentDeclined", Cancel(("MUG", 1)));
    }

    [Fact]
    public void H22_ASecondCancellationRefundsAgainstTheTotalLeftByTheFirst()
    {
        var order = _shop.Confirmed(("MUG", 4));
        Assert.Equal(Money.OfCents(1350), _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1))));
        Assert.Equal(Money.OfCents(1050), _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1))));
        Assert.Equal(Money.OfCents(3000), order.Total);
        Assert.Equal(2, order.Line("MUG").CancelledQuantity);
        Assert.Equal(Money.OfCents(2400), _shop.Payments.PaymentFor(order.Id).Refunded);
        AssertRefusedWithoutChange(order, "CancelExceedsRemaining", Cancel(("MUG", 3)));
    }

    [Fact]
    public void H23_UsesTheUnitPriceTheOrderWasConfirmedWith()
    {
        var order = _shop.Confirmed(("MUG", 3));
        _shop.Catalog.ChangePrice("MUG", Money.OfCents(2000));
        var refund = _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal(Money.OfCents(1050), refund);
        Assert.Equal(Money.OfCents(3000), order.Total);
    }

    [Fact]
    public void H24_ShippingAfterACancellationOnlyAllowsTheUnitsThatAreLeft()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        Assert.Equal("ShipmentExceedsRemaining", CodeOf(() => _shop.Orders.Ship(order.Id, "MUG", 4)));
        _shop.Orders.Ship(order.Id, "MUG", 3);
        Assert.Equal(OrderStatus.PartiallyShipped, order.Status);
        _shop.Orders.Ship(order.Id, "CAP", 1);
        Assert.Equal(OrderStatus.Shipped, order.Status);
        Assert.Single(_shop.Events.OfType<OrderShipped>());
        Assert.Empty(_shop.Inventory.ReservationsFor(order.Id));
    }

    [Fact]
    public void H25_CancellingTheWholeOrderAfterwardsRefundsOnlyWhatIsLeft()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        string paymentId = _shop.Payments.PaymentFor(order.Id).PaymentId;
        _shop.Orders.CancelLines(order.Id, Cancel(("MUG", 1)));
        _shop.Orders.Cancel(order.Id);
        Assert.Equal(OrderStatus.Cancelled, order.Status);
        Assert.Equal(new[] { new OrderCancelled(order.Id, Money.OfCents(5129)) }, _shop.Events.OfType<OrderCancelled>());
        Assert.Equal(Money.OfCents(6479), _shop.Gateway.RefundedAmount(paymentId));
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
        Assert.Equal(10, _shop.Inventory.Available("CAP"));
    }
}
