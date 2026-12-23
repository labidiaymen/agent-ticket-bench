using OrderHub.Events;

namespace OrderHub.Inventory;

public sealed record StockReleased(string OrderId, string Sku, string WarehouseId, int Quantity) : IDomainEvent;
