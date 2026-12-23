using OrderHub.Common;

namespace OrderHub.Catalog;

/// <summary>In-memory product repository keyed by SKU.</summary>
public sealed class ProductCatalog
{
    private readonly Dictionary<string, Product> _productsBySku = new();

    public Product Add(string sku, string name, Money unitPrice)
    {
        if (_productsBySku.ContainsKey(sku))
        {
            throw new DomainException(ErrorCode.DuplicateProduct, $"product {sku} already exists");
        }
        RequirePositive(sku, unitPrice);
        var product = new Product(sku, name, unitPrice);
        _productsBySku[sku] = product;
        return product;
    }

    /// <summary>Changes the list price. Orders keep the unit price they were created with.</summary>
    public Product ChangePrice(string sku, Money newUnitPrice)
    {
        RequirePositive(sku, newUnitPrice);
        var updated = Get(sku) with { UnitPrice = newUnitPrice };
        _productsBySku[sku] = updated;
        return updated;
    }

    public Product Get(string sku) =>
        _productsBySku.TryGetValue(sku, out var product)
            ? product
            : throw new DomainException(ErrorCode.ProductNotFound, $"no product {sku}");

    public IReadOnlyList<Product> All => _productsBySku.Values.ToList();

    private static void RequirePositive(string sku, Money unitPrice)
    {
        if (!unitPrice.IsPositive)
        {
            throw new DomainException(ErrorCode.InvalidPrice, $"price of {sku} must be positive");
        }
    }
}
