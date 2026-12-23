using OrderHub.Events;
using OrderHub.Inventory;
using OrderHub.Orders;

namespace OrderHub.Tests.Events;

public class EventRecorderTests
{
    [Fact]
    public void RecordsEventsInPublicationOrder()
    {
        var bus = new EventBus();
        var recorder = EventRecorder.AttachedTo(bus);
        bus.Publish(new StockReserved("ORD-1", "MUG", "WH-NORTH", 1));
        bus.Publish(new OrderShipped("ORD-1"));
        Assert.Equal(new[] { "StockReserved", "OrderShipped" }, recorder.Types);
    }

    [Fact]
    public void FiltersByType()
    {
        var bus = new EventBus();
        var recorder = EventRecorder.AttachedTo(bus);
        bus.Publish(new StockReserved("ORD-1", "MUG", "WH-NORTH", 1));
        bus.Publish(new OrderShipped("ORD-1"));
        Assert.Equal(new[] { new OrderShipped("ORD-1") }, recorder.OfType<OrderShipped>());
    }

    [Fact]
    public void DeliversToEverySubscriber()
    {
        var bus = new EventBus();
        var first = new List<string>();
        var second = new List<string>();
        bus.Subscribe(published => first.Add(published.OrderId));
        bus.Subscribe(published => second.Add(published.OrderId));
        bus.Publish(new OrderShipped("ORD-7"));
        Assert.Equal(new[] { "ORD-7" }, first);
        Assert.Equal(new[] { "ORD-7" }, second);
    }
}
