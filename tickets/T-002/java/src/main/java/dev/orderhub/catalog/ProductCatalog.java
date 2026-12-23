package dev.orderhub.catalog;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** In-memory product repository keyed by SKU. */
public final class ProductCatalog {

    private final Map<String, Product> productsBySku = new LinkedHashMap<>();

    public Product add(String sku, String name, Money unitPrice) {
        if (productsBySku.containsKey(sku)) {
            throw new DomainException(ErrorCode.DUPLICATE_PRODUCT, "product " + sku + " already exists");
        }
        requirePositive(sku, unitPrice);
        Product product = new Product(sku, name, unitPrice);
        productsBySku.put(sku, product);
        return product;
    }

    /** Changes the list price. Orders keep the unit price they were created with. */
    public Product changePrice(String sku, Money newUnitPrice) {
        requirePositive(sku, newUnitPrice);
        Product updated = get(sku).withUnitPrice(newUnitPrice);
        productsBySku.put(sku, updated);
        return updated;
    }

    public Product get(String sku) {
        Product product = productsBySku.get(sku);
        if (product == null) {
            throw new DomainException(ErrorCode.PRODUCT_NOT_FOUND, "no product " + sku);
        }
        return product;
    }

    public List<Product> all() {
        return List.copyOf(productsBySku.values());
    }

    private static void requirePositive(String sku, Money unitPrice) {
        if (!unitPrice.isPositive()) {
            throw new DomainException(ErrorCode.INVALID_PRICE, "price of " + sku + " must be positive");
        }
    }
}
