using OrderHub.Catalog;
using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Inventory;
using OrderHub.Orders;
using OrderHub.Payments;
using OrderHub.Pricing;

namespace OrderHub.Tests.Support;

/// <summary>
/// A fully wired service with a small, known catalog.
/// MUG 12.50 buy 3, get 10% off the line (WH-NORTH 2, WH-SOUTH 10);
/// TEE 19.99 buy 3, get 15% off the line (WH-NORTH 10);
/// CAP 8.99 no promotion (WH-NORTH 5, WH-SOUTH 5). Tax: FR 20%, DE 19%.
/// </summary>
public sealed class TestShop
{
    public const string North = "WH-NORTH";
    public const string South = "WH-SOUTH";

    public TestShop()
    {
        Events = EventRecorder.AttachedTo(EventBus);
        Inventory = new InventoryService(EventBus);
        Pricing = new PricingService(TaxTable);
        Payments = new PaymentService(Gateway, EventBus);
        Orders = new OrderService(OrderRepository, Catalog, Inventory, Pricing, Payments, EventBus, new IdGenerator());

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
    public TaxTable TaxTable { get; } = new TaxTable().WithRate("FR", 2000).WithRate("DE", 1900);
    public PricingService Pricing { get; }
    public FakePaymentGateway Gateway { get; } = new();
    public PaymentService Payments { get; }
    public OrderRepository OrderRepository { get; } = new();
    public OrderService Orders { get; }

    /// <summary>Creates a draft in FR with the given lines.</summary>
    public Order Draft(params (string Sku, int Quantity)[] lines)
    {
        var order = Orders.CreateDraft("CUST-1", "FR");
        foreach (var (sku, quantity) in lines)
        {
            Orders.AddLine(order.Id, sku, quantity);
        }
        return order;
    }

    public Order Confirmed(params (string Sku, int Quantity)[] lines) => Orders.Confirm(Draft(lines).Id);
}
