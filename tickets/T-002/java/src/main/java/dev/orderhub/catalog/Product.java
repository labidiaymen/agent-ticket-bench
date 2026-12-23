package dev.orderhub.catalog;

import dev.orderhub.common.Money;

public record Product(String sku, String name, Money unitPrice) {

    public Product withUnitPrice(Money newUnitPrice) {
        return new Product(sku, name, newUnitPrice);
    }
}
