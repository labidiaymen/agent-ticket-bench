using OrderHub.Catalog;
using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Inventory;
using OrderHub.Payments;
using OrderHub.Pricing;

namespace OrderHub.Orders;

/// <summary>
/// The order lifecycle.
/// Every operation validates first, then calls the payment gateway (the only step that can fail
/// for reasons outside this service), then changes state. A refused operation leaves orders,
/// stock, payments and the event stream untouched.
/// </summary>
public sealed class OrderService
{
    private readonly OrderRepository _orders;
    private readonly ProductCatalog _catalog;
    private readonly InventoryService _inventory;
    private readonly PricingService _pricing;
    private readonly PaymentService _payments;
    private readonly EventBus _eventBus;
    private readonly IdGenerator _ids;

    public OrderService(OrderRepository orders, ProductCatalog catalog, InventoryService inventory,
        PricingService pricing, PaymentService payments, EventBus eventBus, IdGenerator ids)
    {
        _orders = orders;
        _catalog = catalog;
        _inventory = inventory;
        _pricing = pricing;
        _payments = payments;
        _eventBus = eventBus;
        _ids = ids;
    }

    public Order CreateDraft(string customerId, string region)
    {
        _pricing.EnsureRegion(region);
        var order = new Order(_ids.Next("ORD"), customerId, region);
        _orders.Save(order);
        _eventBus.Publish(new OrderCreated(order.Id, customerId, region));
        return order;
    }

    /// <summary>Adds units of a product to a draft. Adding a SKU already on the order increases its line.</summary>
    public Order AddLine(string orderId, string sku, int quantity)
    {
        var order = _orders.Get(orderId);
        RequireStatus(order, OrderStatus.Draft);
        if (quantity <= 0)
        {
            throw new DomainException(ErrorCode.InvalidQuantity, $"quantity must be positive, got {quantity}");
        }
        var product = _catalog.Get(sku);
        order.AddOrIncrease(sku, quantity, product.UnitPrice);
        return order;
    }

    /// <summary>The price the order would have if confirmed now. Changes nothing.</summary>
    public PriceBreakdown Quote(string orderId)
    {
        var order = _orders.Get(orderId);
        return _pricing.Price(PricingItems(order), order.Region);
    }

    public Order Confirm(string orderId)
    {
        var order = _orders.Get(orderId);
        RequireStatus(order, OrderStatus.Draft);
        if (order.Lines.Count == 0)
        {
            throw new DomainException(ErrorCode.EmptyOrder, $"order {orderId} has no lines");
        }
        var quantities = order.Lines.Select(line => (line.Sku, line.Quantity)).ToList();
        _inventory.EnsureAvailable(quantities);
        var breakdown = _pricing.Price(PricingItems(order), order.Region);

        _payments.Capture(orderId, breakdown.Total);
        _inventory.Reserve(orderId, quantities);
        order.SetPricing(breakdown);
        order.MoveTo(OrderStatus.Confirmed);
        _eventBus.Publish(new OrderConfirmed(orderId, breakdown.Total));
        return order;
    }

    public Order Ship(string orderId, string sku, int quantity)
    {
        var order = _orders.Get(orderId);
        RequireStatus(order, OrderStatus.Confirmed, OrderStatus.PartiallyShipped);
        if (quantity <= 0)
        {
            throw new DomainException(ErrorCode.InvalidQuantity, $"quantity must be positive, got {quantity}");
        }
        var line = order.Line(sku);
        if (quantity > line.UnshippedQuantity)
        {
            throw new DomainException(ErrorCode.ShipmentExceedsRemaining,
                $"line {sku} has {line.UnshippedQuantity} left to ship, {quantity} requested");
        }

        _inventory.CommitShipment(orderId, sku, quantity);
        line.RecordShipment(quantity);
        _eventBus.Publish(new OrderLineShipped(orderId, sku, quantity));
        if (order.IsFullyShipped)
        {
            order.MoveTo(OrderStatus.Shipped);
            _eventBus.Publish(new OrderShipped(orderId));
        }
        else
        {
            order.MoveTo(OrderStatus.PartiallyShipped);
        }
        return order;
    }

    /// <summary>
    /// Cancels a whole order. A draft is simply closed. A confirmed order gets back everything it
    /// paid and its stock is released. Orders that have started shipping cannot be cancelled.
    /// </summary>
    public Order Cancel(string orderId)
    {
        var order = _orders.Get(orderId);
        RequireStatus(order, OrderStatus.Draft, OrderStatus.Confirmed);
        var refund = Money.Zero;
        if (order.Status == OrderStatus.Confirmed)
        {
            refund = _payments.PaymentFor(orderId).Net;
            if (refund.IsPositive)
            {
                _payments.Refund(orderId, refund);
            }
            _inventory.ReleaseAll(orderId);
        }
        order.MoveTo(OrderStatus.Cancelled);
        _eventBus.Publish(new OrderCancelled(orderId, refund));
        return order;
    }

    public Order Get(string orderId) => _orders.Get(orderId);

    private static void RequireStatus(Order order, params OrderStatus[] allowed)
    {
        if (!allowed.Contains(order.Status))
        {
            throw new DomainException(ErrorCode.InvalidOrderState,
                $"order {order.Id} is {order.Status}, expected one of {string.Join(", ", allowed)}");
        }
    }

    private static IReadOnlyList<PricingItem> PricingItems(Order order) =>
        order.Lines.Select(line => new PricingItem(line.Sku, line.Quantity, line.UnitPrice)).ToList();
}
