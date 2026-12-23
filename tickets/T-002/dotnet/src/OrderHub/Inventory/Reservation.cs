namespace OrderHub.Inventory;

/// <summary>Units of one SKU held in one warehouse for one order.</summary>
public sealed record Reservation(string OrderId, string Sku, string WarehouseId, int Quantity);
