using System.Text;
using OrderHub.Catalog;
using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Inventory;
using OrderHub.Orders;
using OrderHub.Payments;
using OrderHub.Pricing;

namespace OrderHub.Tests.Acceptance;

/// <summary>
/// Acceptance fixture for T-002. Self-contained: it depends only on production code.
/// MUG 12.50 buy 3 get 10% (NORTH 2, SOUTH 10); TEE 19.99 buy 3 get 15% (NORTH 10);
/// CAP 8.99 (NORTH 5, SOUTH 5). Orders are in FR, 20% tax.
/// </summary>
internal sealed class AcceptanceShop
{
    public const string North = "WH-NORTH";
    public const string South = "WH-SOUTH";
    private static readonly string[] Skus = { "MUG", "TEE", "CAP" };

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

    /// <summary>Everything a refused request must leave untouched, as one comparable string.</summary>
    public string Snapshot(Order order)
    {
        var state = new StringBuilder();
        state.Append($"status={order.Status} total={order.Total.Cents}");
        foreach (var line in order.Lines)
        {
            state.Append($" line={line.Sku}/{line.Quantity}/{line.ShippedQuantity}/{line.CancelledQuantity}/{line.UnshippedQuantity}");
        }
        foreach (var warehouse in new[] { North, South })
        {
            foreach (var sku in Skus)
            {
                state.Append($" stock={warehouse}/{sku}/{Inventory.OnHandIn(warehouse, sku)}/{Inventory.ReservedIn(warehouse, sku)}");
            }
        }
        state.Append(" reservations=").Append(string.Join(",", Inventory.ReservationsFor(order.Id)));
        state.Append($" refunds={Gateway.Refunds.Count}");
        if (Payments.HasPayment(order.Id))
        {
            state.Append($" paid={Payments.PaymentFor(order.Id).Net.Cents}");
        }
        return state.ToString();
    }
}
