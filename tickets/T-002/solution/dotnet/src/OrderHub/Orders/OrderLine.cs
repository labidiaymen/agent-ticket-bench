using OrderHub.Common;

namespace OrderHub.Orders;

/// <summary>One SKU on an order. The unit price is fixed when the line is first added.</summary>
public sealed class OrderLine
{
    internal OrderLine(string sku, int quantity, Money unitPrice)
    {
        Sku = sku;
        Quantity = quantity;
        UnitPrice = unitPrice;
    }

    public string Sku { get; }

    /// <summary>The quantity ordered.</summary>
    public int Quantity { get; private set; }

    public Money UnitPrice { get; }

    public int ShippedQuantity { get; private set; }

    public int CancelledQuantity { get; private set; }

    /// <summary>Units the customer keeps: shipped plus still to ship.</summary>
    public int KeptQuantity => Quantity - CancelledQuantity;

    /// <summary>Units still to ship.</summary>
    public int UnshippedQuantity => Quantity - ShippedQuantity - CancelledQuantity;

    internal void IncreaseQuantity(int additional) => Quantity += additional;

    internal void RecordShipment(int shipped) => ShippedQuantity += shipped;

    internal void RecordCancellation(int cancelled) => CancelledQuantity += cancelled;
}
