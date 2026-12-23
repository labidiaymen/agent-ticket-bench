namespace OrderHub.Inventory;

/// <summary>Stock of one SKU in one warehouse. Reserved units are on hand but promised to an order.</summary>
public sealed class StockLevel
{
    internal StockLevel(string warehouseId, string sku)
    {
        WarehouseId = warehouseId;
        Sku = sku;
    }

    public string WarehouseId { get; }

    public string Sku { get; }

    public int OnHand { get; private set; }

    public int Reserved { get; private set; }

    public int Available => OnHand - Reserved;

    internal void Receive(int quantity) => OnHand += quantity;

    internal void Reserve(int quantity) => Reserved += quantity;

    internal void Release(int quantity) => Reserved -= quantity;

    internal void Ship(int quantity)
    {
        Reserved -= quantity;
        OnHand -= quantity;
    }
}
