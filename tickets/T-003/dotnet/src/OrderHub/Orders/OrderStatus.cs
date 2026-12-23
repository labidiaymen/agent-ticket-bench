namespace OrderHub.Orders;

/// <summary>Draft -> Confirmed -> PartiallyShipped -> Shipped, and Draft or Confirmed -> Cancelled.</summary>
public enum OrderStatus
{
    Draft,
    Confirmed,
    PartiallyShipped,
    Shipped,
    Cancelled,
}
