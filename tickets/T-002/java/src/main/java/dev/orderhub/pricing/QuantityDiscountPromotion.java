package dev.orderhub.pricing;

import dev.orderhub.common.Money;

/** "Buy 3, get 10% off the line": a percentage off the whole line once its quantity reaches a threshold. */
public record QuantityDiscountPromotion(String sku, int minimumQuantity, int discountBasisPoints) implements Promotion {

    @Override
    public String description() {
        return "Buy " + minimumQuantity + " " + sku + ", get " + (discountBasisPoints / 100.0) + "% off the line";
    }

    @Override
    public Money discountFor(String lineSku, int quantity, Money lineGross) {
        if (!sku.equals(lineSku) || quantity < minimumQuantity) {
            return Money.ZERO;
        }
        return lineGross.applyRate(discountBasisPoints);
    }
}
