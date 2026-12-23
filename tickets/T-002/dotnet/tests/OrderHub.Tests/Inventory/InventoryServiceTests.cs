using OrderHub.Common;
using OrderHub.Events;
using OrderHub.Inventory;

namespace OrderHub.Tests.Inventory;

public class InventoryServiceTests
{
    private readonly EventRecorder _events;
    private readonly InventoryService _inventory;

    public InventoryServiceTests()
    {
        var bus = new EventBus();
        _events = EventRecorder.AttachedTo(bus);
        _inventory = new InventoryService(bus);
        _inventory.AddWarehouse("WH-NORTH");
        _inventory.AddWarehouse("WH-SOUTH");
        _inventory.Receive("WH-NORTH", "MUG", 2);
        _inventory.Receive("WH-SOUTH", "MUG", 10);
    }

    private static IReadOnlyList<(string Sku, int Quantity)> Request(string sku, int quantity) => new[] { (sku, quantity) };

    [Fact]
    public void SumsAvailabilityAcrossWarehouses()
    {
        Assert.Equal(12, _inventory.Available("MUG"));
        Assert.Equal(2, _inventory.AvailableIn("WH-NORTH", "MUG"));
        Assert.Equal(0, _inventory.Available("TEE"));
    }

    [Fact]
    public void ReservesFromWarehousesInTheOrderTheyWereAdded()
    {
        var reservations = _inventory.Reserve("ORD-1", Request("MUG", 5));
        Assert.Equal(new[]
        {
            new Reservation("ORD-1", "MUG", "WH-NORTH", 2),
            new Reservation("ORD-1", "MUG", "WH-SOUTH", 3),
        }, reservations);
        Assert.Equal(0, _inventory.AvailableIn("WH-NORTH", "MUG"));
        Assert.Equal(7, _inventory.AvailableIn("WH-SOUTH", "MUG"));
        Assert.Equal(new[]
        {
            new StockReserved("ORD-1", "MUG", "WH-NORTH", 2),
            new StockReserved("ORD-1", "MUG", "WH-SOUTH", 3),
        }, _events.OfType<StockReserved>());
    }

    [Fact]
    public void RefusesToReserveMoreThanIsAvailableAndChangesNothing()
    {
        var error = Assert.Throws<DomainException>(() => _inventory.Reserve("ORD-1", Request("MUG", 13)));
        Assert.Equal(ErrorCode.InsufficientStock, error.Code);
        Assert.Equal(12, _inventory.Available("MUG"));
        Assert.Empty(_inventory.ReservationsFor("ORD-1"));
        Assert.Empty(_events.All);
    }

    [Fact]
    public void ShipmentConsumesReservationsInAllocationOrder()
    {
        _inventory.Reserve("ORD-1", Request("MUG", 5));
        _inventory.CommitShipment("ORD-1", "MUG", 3);
        Assert.Equal(0, _inventory.OnHandIn("WH-NORTH", "MUG"));
        Assert.Equal(9, _inventory.OnHandIn("WH-SOUTH", "MUG"));
        Assert.Equal(2, _inventory.ReservedIn("WH-SOUTH", "MUG"));
        Assert.Equal(new[] { new Reservation("ORD-1", "MUG", "WH-SOUTH", 2) }, _inventory.ReservationsFor("ORD-1"));
        Assert.Equal(new[]
        {
            new StockShipped("ORD-1", "MUG", "WH-NORTH", 2),
            new StockShipped("ORD-1", "MUG", "WH-SOUTH", 1),
        }, _events.OfType<StockShipped>());
    }

    [Fact]
    public void RefusesToShipMoreThanIsReserved()
    {
        _inventory.Reserve("ORD-1", Request("MUG", 2));
        var error = Assert.Throws<DomainException>(() => _inventory.CommitShipment("ORD-1", "MUG", 3));
        Assert.Equal(ErrorCode.ReservationNotFound, error.Code);
    }

    [Fact]
    public void ReleaseAllReturnsEveryReservedUnitToItsWarehouse()
    {
        _inventory.Reserve("ORD-1", Request("MUG", 5));
        _events.Clear();
        _inventory.ReleaseAll("ORD-1");
        Assert.Equal(2, _inventory.AvailableIn("WH-NORTH", "MUG"));
        Assert.Equal(10, _inventory.AvailableIn("WH-SOUTH", "MUG"));
        Assert.Empty(_inventory.ReservationsFor("ORD-1"));
        Assert.Equal(new[]
        {
            new StockReleased("ORD-1", "MUG", "WH-NORTH", 2),
            new StockReleased("ORD-1", "MUG", "WH-SOUTH", 3),
        }, _events.OfType<StockReleased>());
    }

    [Fact]
    public void RefusesUnknownWarehousesAndNonPositiveQuantities()
    {
        Assert.Equal(ErrorCode.UnknownWarehouse,
            Assert.Throws<DomainException>(() => _inventory.Receive("WH-EAST", "MUG", 1)).Code);
        Assert.Equal(ErrorCode.InvalidQuantity,
            Assert.Throws<DomainException>(() => _inventory.Receive("WH-NORTH", "MUG", 0)).Code);
    }
}
