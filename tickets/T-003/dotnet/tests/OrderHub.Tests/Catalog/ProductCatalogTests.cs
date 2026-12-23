using OrderHub.Catalog;
using OrderHub.Common;

namespace OrderHub.Tests.Catalog;

public class ProductCatalogTests
{
    [Fact]
    public void FindsProductsBySku()
    {
        var catalog = new ProductCatalog();
        catalog.Add("MUG", "Enamel mug", Money.OfCents(1250));
        Assert.Equal("Enamel mug", catalog.Get("MUG").Name);
    }

    [Fact]
    public void RefusesUnknownAndDuplicateSkus()
    {
        var catalog = new ProductCatalog();
        catalog.Add("MUG", "Enamel mug", Money.OfCents(1250));
        Assert.Equal(ErrorCode.ProductNotFound, Assert.Throws<DomainException>(() => catalog.Get("BOWL")).Code);
        Assert.Equal(ErrorCode.DuplicateProduct,
            Assert.Throws<DomainException>(() => catalog.Add("MUG", "Again", Money.OfCents(1))).Code);
    }

    [Fact]
    public void RefusesPricesThatAreNotPositive()
    {
        var catalog = new ProductCatalog();
        Assert.Equal(ErrorCode.InvalidPrice,
            Assert.Throws<DomainException>(() => catalog.Add("MUG", "Enamel mug", Money.Zero)).Code);
    }

    [Fact]
    public void ChangesTheListPrice()
    {
        var catalog = new ProductCatalog();
        catalog.Add("MUG", "Enamel mug", Money.OfCents(1250));
        catalog.ChangePrice("MUG", Money.OfCents(1400));
        Assert.Equal(Money.OfCents(1400), catalog.Get("MUG").UnitPrice);
    }
}
