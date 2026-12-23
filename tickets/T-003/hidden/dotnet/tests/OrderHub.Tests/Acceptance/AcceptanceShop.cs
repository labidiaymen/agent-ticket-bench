using OrderHub.Catalog;
using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Inventory;
using OrderHub.Orders;
using OrderHub.Payments;
using OrderHub.Pricing;

namespace OrderHub.Tests.Acceptance;

/// <summary>
/// Acceptance fixture for T-003. Self-contained: it depends only on production code.
/// MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
/// CAP 8.99 (NORTH 5, SOUTH 5). Tax: FR 20%, DE 19%.
/// </summary>
internal sealed class AcceptanceShop
{
    public const string North = "WH-NORTH";
    public const string South = "WH-SOUTH";

    public AcceptanceShop()
    {
        Events = EventRecorder.AttachedTo(EventBus);
        Inventory = new InventoryService(EventBus);
        Pricing = new PricingService(new TaxTable().WithRate("FR", 2000).WithRate("DE", 1900));
        Payments = new PaymentService(Gateway, EventBus);
        Orders = new OrderService(new OrderRepository(), Catalog, Inventory, Pricing, Payments, EventBus, new IdGenerator());

        Catalog.Add("MUG", "Enamel mug", Money.OfCents(1250));
        Catalog.Add("TEE", "Logo tee", Money.OfCents(1999));
        Catalog.Add("CAP", "Cotton cap", Money.OfCents(899));
        Pricing.AddPromotion(new QuantityDiscountPromotion("MUG", 3, 1000));
        Pricing.AddPromotion(new QuantityDiscountPromotion("TEE", 3, 1500));
        Inventory.AddWarehouse(North);
        Inventory.AddWarehouse(South);
        Inventory.Receive(North, "MUG", 2);
        Inventory.Receive(South, "MUG", 10);
        Inventory.Receive(North, "TEE", 10);
        Inventory.Receive(North, "CAP", 5);
        Inventory.Receive(South, "CAP", 5);
    }

    public EventBus EventBus { get; } = new();
    public EventRecorder Events { get; }
    public ProductCatalog Catalog { get; } = new();
    public InventoryService Inventory { get; }
    public PricingService Pricing { get; }
    public FakePaymentGateway Gateway { get; } = new();
    public PaymentService Payments { get; }
    public OrderService Orders { get; }

    /// <summary>A draft in the given region with the given lines.</summary>
    public Order Draft(string region, params (string Sku, int Quantity)[] lines)
    {
        var order = Orders.CreateDraft("CUST-1", region);
        foreach (var (sku, quantity) in lines)
        {
            Orders.AddLine(order.Id, sku, quantity);
        }
        return order;
    }

    public Order Confirmed(string region, params (string Sku, int Quantity)[] lines) => Orders.Confirm(Draft(region, lines).Id);

    public long Captured(Order order) => Payments.PaymentFor(order.Id).Captured.Cents;
}
