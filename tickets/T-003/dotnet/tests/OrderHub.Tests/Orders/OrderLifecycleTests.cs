using OrderHub.Common;
using OrderHub.Inventory;
using OrderHub.Orders;
using OrderHub.Payments;
using OrderHub.Tests.Support;
using static OrderHub.Tests.Support.TestShop;

namespace OrderHub.Tests.Orders;

public class OrderLifecycleTests
{
    private readonly TestShop _shop = new();

    private static ErrorCode CodeOf(Action action) => Assert.Throws<DomainException>(action).Code;

    [Fact]
    public void CreatesADraftAndEmitsOrderCreated()
    {
        var order = _shop.Orders.CreateDraft("CUST-1", "FR");
        Assert.Equal("ORD-0001", order.Id);
        Assert.Equal(OrderStatus.Draft, order.Status);
        Assert.Equal(Money.Zero, order.Total);
        Assert.Null(order.Pricing);
        Assert.Equal(new[] { new OrderCreated("ORD-0001", "CUST-1", "FR") }, _shop.Events.OfType<OrderCreated>());
    }

    [Fact]
    public void RefusesADraftForAnUnknownRegion()
    {
        Assert.Equal(ErrorCode.UnknownTaxRegion, CodeOf(() => _shop.Orders.CreateDraft("CUST-1", "XX")));
    }

    [Fact]
    public void AddingTheSameSkuTwiceIncreasesTheLine()
    {
        var order = _shop.Draft(("MUG", 1), ("MUG", 2));
        Assert.Single(order.Lines);
        Assert.Equal(3, order.Line("MUG").Quantity);
    }

    [Fact]
    public void RefusesInvalidLines()
    {
        var order = _shop.Draft();
        Assert.Equal(ErrorCode.InvalidQuantity, CodeOf(() => _shop.Orders.AddLine(order.Id, "MUG", 0)));
        Assert.Equal(ErrorCode.ProductNotFound, CodeOf(() => _shop.Orders.AddLine(order.Id, "BOWL", 1)));
        Assert.Equal(ErrorCode.OrderNotFound, CodeOf(() => _shop.Orders.AddLine("ORD-9999", "MUG", 1)));
    }

    [Fact]
    public void KeepsTheUnitPriceFromWhenTheLineWasAdded()
    {
        var order = _shop.Draft(("MUG", 1));
        _shop.Catalog.ChangePrice("MUG", Money.OfCents(2000));
        Assert.Equal(Money.OfCents(1250), order.Line("MUG").UnitPrice);
        Assert.Equal(Money.OfCents(1500), _shop.Orders.Quote(order.Id).Total);
    }

    [Fact]
    public void QuotesWithoutChangingAnything()
    {
        var order = _shop.Draft(("MUG", 4), ("TEE", 3), ("CAP", 1));
        var quote = _shop.Orders.Quote(order.Id);
        Assert.Equal(Money.OfCents(10496), quote.Subtotal);
        Assert.Equal(Money.OfCents(2099), quote.Tax);
        Assert.Equal(Money.OfCents(12595), quote.Total);
        Assert.Equal(OrderStatus.Draft, order.Status);
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
    }

    [Fact]
    public void ConfirmReservesStockCapturesPaymentAndFixesThePrice()
    {
        var order = _shop.Confirmed(("MUG", 4), ("TEE", 3), ("CAP", 1));
        Assert.Equal(OrderStatus.Confirmed, order.Status);
        Assert.Equal(Money.OfCents(12595), order.Total);
        Assert.Equal(Money.OfCents(12595), _shop.Payments.PaymentFor(order.Id).Captured);
        Assert.Equal(0, _shop.Inventory.AvailableIn(North, "MUG"));
        Assert.Equal(8, _shop.Inventory.AvailableIn(South, "MUG"));
        Assert.Equal(7, _shop.Inventory.AvailableIn(North, "TEE"));
    }

    [Fact]
    public void ConfirmEmitsReservationPaymentAndConfirmationEvents()
    {
        var order = _shop.Draft(("MUG", 4));
        _shop.Events.Clear();
        _shop.Orders.Confirm(order.Id);
        Assert.Equal(new[] { "PaymentCaptured", "StockReserved", "StockReserved", "OrderConfirmed" }, _shop.Events.Types);
        Assert.Equal(new[]
        {
            new StockReserved(order.Id, "MUG", North, 2),
            new StockReserved(order.Id, "MUG", South, 2),
        }, _shop.Events.OfType<StockReserved>());
        Assert.Equal(Money.OfCents(5400), _shop.Events.OfType<PaymentCaptured>()[0].Amount);
        Assert.Equal(new[] { new OrderConfirmed(order.Id, Money.OfCents(5400)) }, _shop.Events.OfType<OrderConfirmed>());
    }

    [Fact]
    public void RefusesToConfirmAnEmptyOrder()
    {
        var order = _shop.Draft();
        Assert.Equal(ErrorCode.EmptyOrder, CodeOf(() => _shop.Orders.Confirm(order.Id)));
    }

    [Fact]
    public void RefusesToConfirmWithoutStockAndChangesNothing()
    {
        var order = _shop.Draft(("MUG", 13));
        _shop.Events.Clear();
        Assert.Equal(ErrorCode.InsufficientStock, CodeOf(() => _shop.Orders.Confirm(order.Id)));
        Assert.Equal(OrderStatus.Draft, order.Status);
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
        Assert.Empty(_shop.Events.All);
    }

    [Fact]
    public void ADeclinedPaymentLeavesTheOrderAsADraft()
    {
        var order = _shop.Draft(("MUG", 2));
        _shop.Events.Clear();
        _shop.Gateway.DeclineNextCapture();
        Assert.Equal(ErrorCode.PaymentDeclined, CodeOf(() => _shop.Orders.Confirm(order.Id)));
        Assert.Equal(OrderStatus.Draft, order.Status);
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
        Assert.Empty(_shop.Events.All);
    }

    [Fact]
    public void RefusesToEditAConfirmedOrder()
    {
        var order = _shop.Confirmed(("MUG", 1));
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.AddLine(order.Id, "MUG", 1)));
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.Confirm(order.Id)));
    }

    [Fact]
    public void ShippingPartOfAnOrderMakesItPartiallyShipped()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 3);
        Assert.Equal(OrderStatus.PartiallyShipped, order.Status);
        Assert.Equal(3, order.Line("MUG").ShippedQuantity);
        Assert.Equal(1, order.Line("MUG").UnshippedQuantity);
        Assert.Equal(0, _shop.Inventory.OnHandIn(North, "MUG"));
        Assert.Equal(9, _shop.Inventory.OnHandIn(South, "MUG"));
        Assert.Equal(new[] { new OrderLineShipped(order.Id, "MUG", 3) }, _shop.Events.OfType<OrderLineShipped>());
    }

    [Fact]
    public void ShippingEverythingMakesItShipped()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 4);
        _shop.Orders.Ship(order.Id, "CAP", 1);
        Assert.Equal(OrderStatus.Shipped, order.Status);
        Assert.Equal(new[] { new OrderShipped(order.Id) }, _shop.Events.OfType<OrderShipped>());
        Assert.Empty(_shop.Inventory.ReservationsFor(order.Id));
    }

    [Fact]
    public void RefusesToShipMoreThanIsLeftOnTheLine()
    {
        var order = _shop.Confirmed(("MUG", 4));
        _shop.Orders.Ship(order.Id, "MUG", 3);
        Assert.Equal(ErrorCode.ShipmentExceedsRemaining, CodeOf(() => _shop.Orders.Ship(order.Id, "MUG", 2)));
        Assert.Equal(ErrorCode.InvalidQuantity, CodeOf(() => _shop.Orders.Ship(order.Id, "MUG", 0)));
        Assert.Equal(ErrorCode.OrderLineNotFound, CodeOf(() => _shop.Orders.Ship(order.Id, "TEE", 1)));
    }

    [Fact]
    public void RefusesToShipADraft()
    {
        var order = _shop.Draft(("MUG", 1));
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.Ship(order.Id, "MUG", 1)));
    }

    [Fact]
    public void CancellingADraftClosesItWithoutRefund()
    {
        var order = _shop.Draft(("MUG", 1));
        _shop.Orders.Cancel(order.Id);
        Assert.Equal(OrderStatus.Cancelled, order.Status);
        Assert.Equal(new[] { new OrderCancelled(order.Id, Money.Zero) }, _shop.Events.OfType<OrderCancelled>());
        Assert.Empty(_shop.Gateway.Refunds);
    }

    [Fact]
    public void CancellingAConfirmedOrderRefundsEverythingAndReleasesStock()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Events.Clear();
        _shop.Orders.Cancel(order.Id);
        var total = order.Total;
        Assert.Equal(OrderStatus.Cancelled, order.Status);
        Assert.Equal(12, _shop.Inventory.Available("MUG"));
        Assert.Equal(10, _shop.Inventory.Available("CAP"));
        Assert.Equal(total, _shop.Gateway.RefundedAmount(_shop.Payments.PaymentFor(order.Id).PaymentId));
        Assert.Equal(new[] { "PaymentRefunded", "StockReleased", "StockReleased", "StockReleased", "OrderCancelled" },
            _shop.Events.Types);
        Assert.Equal(total, _shop.Events.OfType<PaymentRefunded>()[0].Amount);
        Assert.Equal(3, _shop.Events.OfType<StockReleased>().Count);
        Assert.Equal(new[] { new OrderCancelled(order.Id, total) }, _shop.Events.OfType<OrderCancelled>());
    }

    [Fact]
    public void ADeclinedRefundLeavesTheOrderConfirmed()
    {
        var order = _shop.Confirmed(("MUG", 2));
        _shop.Events.Clear();
        _shop.Gateway.DeclineNextRefund();
        Assert.Equal(ErrorCode.PaymentDeclined, CodeOf(() => _shop.Orders.Cancel(order.Id)));
        Assert.Equal(OrderStatus.Confirmed, order.Status);
        Assert.Equal(10, _shop.Inventory.Available("MUG"));
        Assert.Empty(_shop.Events.All);
    }

    [Fact]
    public void RefusesToCancelAnOrderThatHasStartedShipping()
    {
        var order = _shop.Confirmed(("MUG", 4), ("CAP", 1));
        _shop.Orders.Ship(order.Id, "MUG", 1);
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.Cancel(order.Id)));
        _shop.Orders.Ship(order.Id, "MUG", 3);
        _shop.Orders.Ship(order.Id, "CAP", 1);
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.Cancel(order.Id)));
    }

    [Fact]
    public void RefusesToCancelTwice()
    {
        var order = _shop.Draft(("MUG", 1));
        _shop.Orders.Cancel(order.Id);
        Assert.Equal(ErrorCode.InvalidOrderState, CodeOf(() => _shop.Orders.Cancel(order.Id)));
    }
}
