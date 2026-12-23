namespace OrderHub.Orders;

/// <summary>A request to cancel some units of one order line.</summary>
public sealed record LineCancellation(string Sku, int Quantity);
