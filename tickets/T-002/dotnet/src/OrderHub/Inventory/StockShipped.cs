using OrderHub.Events;

namespace OrderHub.Inventory;

public sealed record StockShipped(string OrderId, string Sku, string WarehouseId, int Quantity) : IDomainEvent;
