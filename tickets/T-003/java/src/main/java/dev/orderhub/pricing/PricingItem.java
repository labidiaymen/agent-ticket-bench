package dev.orderhub.pricing;

import dev.orderhub.common.Money;

/** One line to price: what, how many, at which unit price. */
public record PricingItem(String sku, int quantity, Money unitPrice) {
}
