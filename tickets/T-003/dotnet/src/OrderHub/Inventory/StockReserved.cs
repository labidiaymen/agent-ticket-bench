using OrderHub.Events;

namespace OrderHub.Inventory;

public sealed record StockReserved(string OrderId, string Sku, string WarehouseId, int Quantity) : IDomainEvent;
