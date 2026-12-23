package dev.orderhub.pricing;

import dev.orderhub.common.Money;

/** A rule that may discount one order line. When several apply to a line, the largest discount wins. */
public interface Promotion {

    String description();

    /** The discount for a line, or {@link Money#ZERO} when the promotion does not apply. */
    Money discountFor(String sku, int quantity, Money lineGross);
}
