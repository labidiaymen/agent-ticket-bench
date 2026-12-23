using OrderHub.Common;

namespace OrderHub.Orders;

public sealed class OrderRepository
{
    private readonly Dictionary<string, Order> _ordersById = new();

    public void Save(Order order) => _ordersById[order.Id] = order;

    public Order? FindById(string orderId) => _ordersById.GetValueOrDefault(orderId);

    public Order Get(string orderId) =>
        FindById(orderId) ?? throw new DomainException(ErrorCode.OrderNotFound, $"no order {orderId}");

    public IReadOnlyList<Order> All => _ordersById.Values.ToList();
}
