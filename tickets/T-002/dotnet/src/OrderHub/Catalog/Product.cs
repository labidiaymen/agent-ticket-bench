using OrderHub.Common;

namespace OrderHub.Catalog;

public sealed record Product(string Sku, string Name, Money UnitPrice);
