using OrderHub.Common;
using OrderHub.Pricing;

namespace OrderHub.Orders;

/// <summary>An order and its lines. State changes go through <see cref="OrderService"/>.</summary>
public sealed class Order
{
    private readonly List<OrderLine> _lines = new();

    internal Order(string id, string customerId, string region)
    {
        Id = id;
        CustomerId = customerId;
        Region = region;
    }

    public string Id { get; }

    public string CustomerId { get; }

    public string Region { get; }

    public OrderStatus Status { get; private set; } = OrderStatus.Draft;

    public IReadOnlyList<OrderLine> Lines => _lines.ToList();

    /// <summary>The price agreed at confirmation, or null for a draft.</summary>
    public PriceBreakdown? Pricing { get; private set; }

    /// <summary>The amount the customer owes for this order: zero until it is confirmed.</summary>
    public Money Total => Pricing?.Total ?? Money.Zero;

    public bool HasLine(string sku) => _lines.Any(line => line.Sku == sku);

    public OrderLine Line(string sku) =>
        _lines.FirstOrDefault(line => line.Sku == sku)
        ?? throw new DomainException(ErrorCode.OrderLineNotFound, $"order {Id} has no line {sku}");

    public bool HasShippedUnits => _lines.Any(line => line.ShippedQuantity > 0);

    public bool IsFullyShipped => _lines.All(line => line.UnshippedQuantity == 0);

    internal void AddOrIncrease(string sku, int quantity, Money unitPrice)
    {
        var existing = _lines.FirstOrDefault(line => line.Sku == sku);
        if (existing is null)
        {
            _lines.Add(new OrderLine(sku, quantity, unitPrice));
        }
        else
        {
            existing.IncreaseQuantity(quantity);
        }
    }

    internal void SetPricing(PriceBreakdown pricing) => Pricing = pricing;

    internal void MoveTo(OrderStatus status) => Status = status;
}
