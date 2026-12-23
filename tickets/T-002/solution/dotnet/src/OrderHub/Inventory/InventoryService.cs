using OrderHub.Common;
using OrderHub.Events;

namespace OrderHub.Inventory;

/// <summary>
/// Stock per warehouse and reservations per order.
/// Warehouses are used in the order they were added: a reservation takes what it can from
/// the first warehouse, then the next. An order's reservations are kept in allocation order.
/// </summary>
public sealed class InventoryService
{
    private readonly EventBus _eventBus;
    private readonly List<string> _warehouseIds = new();
    private readonly Dictionary<string, StockLevel> _levels = new();
    private readonly Dictionary<string, List<Reservation>> _reservationsByOrder = new();

    public InventoryService(EventBus eventBus)
    {
        _eventBus = eventBus;
    }

    public void AddWarehouse(string warehouseId)
    {
        if (!_warehouseIds.Contains(warehouseId))
        {
            _warehouseIds.Add(warehouseId);
        }
    }

    public IReadOnlyList<string> Warehouses => _warehouseIds.ToList();

    /// <summary>Goods arriving at a warehouse. Not tied to an order, so no event.</summary>
    public void Receive(string warehouseId, string sku, int quantity)
    {
        RequireWarehouse(warehouseId);
        RequirePositive(quantity);
        Level(warehouseId, sku).Receive(quantity);
    }

    public int Available(string sku) => _warehouseIds.Sum(warehouseId => Level(warehouseId, sku).Available);

    public int AvailableIn(string warehouseId, string sku)
    {
        RequireWarehouse(warehouseId);
        return Level(warehouseId, sku).Available;
    }

    public int OnHandIn(string warehouseId, string sku)
    {
        RequireWarehouse(warehouseId);
        return Level(warehouseId, sku).OnHand;
    }

    public int ReservedIn(string warehouseId, string sku)
    {
        RequireWarehouse(warehouseId);
        return Level(warehouseId, sku).Reserved;
    }

    /// <summary>Throws InsufficientStock unless every requested quantity can be reserved. Changes nothing.</summary>
    public void EnsureAvailable(IReadOnlyList<(string Sku, int Quantity)> requests)
    {
        foreach (var (sku, quantity) in requests)
        {
            RequirePositive(quantity);
            int available = Available(sku);
            if (available < quantity)
            {
                throw new DomainException(ErrorCode.InsufficientStock, $"need {quantity} of {sku}, {available} available");
            }
        }
    }

    /// <summary>Reserves every requested quantity or nothing. Emits one StockReserved per warehouse used.</summary>
    public IReadOnlyList<Reservation> Reserve(string orderId, IReadOnlyList<(string Sku, int Quantity)> requests)
    {
        EnsureAvailable(requests);
        var created = new List<Reservation>();
        foreach (var (sku, quantity) in requests)
        {
            int outstanding = quantity;
            foreach (string warehouseId in _warehouseIds)
            {
                if (outstanding == 0)
                {
                    break;
                }
                var stockLevel = Level(warehouseId, sku);
                int taken = Math.Min(outstanding, stockLevel.Available);
                if (taken == 0)
                {
                    continue;
                }
                stockLevel.Reserve(taken);
                outstanding -= taken;
                created.Add(new Reservation(orderId, sku, warehouseId, taken));
            }
        }
        ReservationList(orderId).AddRange(created);
        foreach (var reservation in created)
        {
            _eventBus.Publish(new StockReserved(orderId, reservation.Sku, reservation.WarehouseId, reservation.Quantity));
        }
        return created;
    }

    public IReadOnlyList<Reservation> ReservationsFor(string orderId) =>
        _reservationsByOrder.TryGetValue(orderId, out var reservations) ? reservations.ToList() : new List<Reservation>();

    /// <summary>
    /// Turns reserved units into shipped units, consuming the order's reservations for the SKU in
    /// allocation order (first warehouse first). Emits one StockShipped per warehouse used.
    /// </summary>
    public void CommitShipment(string orderId, string sku, int quantity)
    {
        RequirePositive(quantity);
        var reservations = ReservationList(orderId);
        int reservedForSku = reservations.Where(reservation => reservation.Sku == sku).Sum(reservation => reservation.Quantity);
        if (reservedForSku < quantity)
        {
            throw new DomainException(ErrorCode.ReservationNotFound,
                $"order {orderId} has {reservedForSku} of {sku} reserved, {quantity} requested");
        }
        var shipped = new List<StockShipped>();
        int outstanding = quantity;
        for (int index = 0; index < reservations.Count && outstanding > 0; index++)
        {
            var reservation = reservations[index];
            if (reservation.Sku != sku)
            {
                continue;
            }
            int taken = Math.Min(outstanding, reservation.Quantity);
            Level(reservation.WarehouseId, sku).Ship(taken);
            outstanding -= taken;
            shipped.Add(new StockShipped(orderId, sku, reservation.WarehouseId, taken));
            if (ReplaceOrRemove(reservations, index, reservation.Quantity - taken))
            {
                index--;
            }
        }
        shipped.ForEach(_eventBus.Publish);
    }

    /// <summary>
    /// Releases part of an order's reservation for one SKU, newest allocation first. Emits one
    /// StockReleased per warehouse that gets units back.
    /// </summary>
    public void Release(string orderId, string sku, int quantity)
    {
        RequirePositive(quantity);
        var reservations = ReservationList(orderId);
        int reservedForSku = reservations.Where(reservation => reservation.Sku == sku).Sum(reservation => reservation.Quantity);
        if (reservedForSku < quantity)
        {
            throw new DomainException(ErrorCode.ReservationNotFound,
                $"order {orderId} has {reservedForSku} of {sku} reserved, {quantity} to release");
        }
        var released = new List<StockReleased>();
        int outstanding = quantity;
        for (int index = reservations.Count - 1; index >= 0 && outstanding > 0; index--)
        {
            var reservation = reservations[index];
            if (reservation.Sku != sku)
            {
                continue;
            }
            int given = Math.Min(outstanding, reservation.Quantity);
            Level(reservation.WarehouseId, sku).Release(given);
            outstanding -= given;
            released.Add(new StockReleased(orderId, sku, reservation.WarehouseId, given));
            ReplaceOrRemove(reservations, index, reservation.Quantity - given);
        }
        released.ForEach(_eventBus.Publish);
    }

    /// <summary>Releases everything still reserved for the order. Emits one StockReleased per reservation.</summary>
    public void ReleaseAll(string orderId)
    {
        if (!_reservationsByOrder.Remove(orderId, out var reservations))
        {
            return;
        }
        foreach (var reservation in reservations)
        {
            Level(reservation.WarehouseId, reservation.Sku).Release(reservation.Quantity);
        }
        foreach (var reservation in reservations)
        {
            _eventBus.Publish(new StockReleased(orderId, reservation.Sku, reservation.WarehouseId, reservation.Quantity));
        }
    }

    /// <summary>Returns true when the reservation was removed.</summary>
    private static bool ReplaceOrRemove(List<Reservation> reservations, int index, int remaining)
    {
        if (remaining == 0)
        {
            reservations.RemoveAt(index);
            return true;
        }
        reservations[index] = reservations[index] with { Quantity = remaining };
        return false;
    }

    private List<Reservation> ReservationList(string orderId)
    {
        if (!_reservationsByOrder.TryGetValue(orderId, out var reservations))
        {
            reservations = new List<Reservation>();
            _reservationsByOrder[orderId] = reservations;
        }
        return reservations;
    }

    private StockLevel Level(string warehouseId, string sku)
    {
        string key = $"{warehouseId}/{sku}";
        if (!_levels.TryGetValue(key, out var level))
        {
            level = new StockLevel(warehouseId, sku);
            _levels[key] = level;
        }
        return level;
    }

    private void RequireWarehouse(string warehouseId)
    {
        if (!_warehouseIds.Contains(warehouseId))
        {
            throw new DomainException(ErrorCode.UnknownWarehouse, $"no warehouse {warehouseId}");
        }
    }

    private static void RequirePositive(int quantity)
    {
        if (quantity <= 0)
        {
            throw new DomainException(ErrorCode.InvalidQuantity, $"quantity must be positive, got {quantity}");
        }
    }
}
