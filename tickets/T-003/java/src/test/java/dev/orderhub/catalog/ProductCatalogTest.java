package dev.orderhub.catalog;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import org.junit.jupiter.api.Test;

class ProductCatalogTest {

    @Test
    void findsProductsBySku() {
        ProductCatalog catalog = new ProductCatalog();
        catalog.add("MUG", "Enamel mug", Money.ofCents(1250));
        assertEquals("Enamel mug", catalog.get("MUG").name());
    }

    @Test
    void refusesUnknownAndDuplicateSkus() {
        ProductCatalog catalog = new ProductCatalog();
        catalog.add("MUG", "Enamel mug", Money.ofCents(1250));
        assertEquals(ErrorCode.PRODUCT_NOT_FOUND, assertThrows(DomainException.class, () -> catalog.get("BOWL")).getCode());
        assertEquals(ErrorCode.DUPLICATE_PRODUCT,
                assertThrows(DomainException.class, () -> catalog.add("MUG", "Again", Money.ofCents(1))).getCode());
    }

    @Test
    void refusesPricesThatAreNotPositive() {
        ProductCatalog catalog = new ProductCatalog();
        assertEquals(ErrorCode.INVALID_PRICE,
                assertThrows(DomainException.class, () -> catalog.add("MUG", "Enamel mug", Money.ZERO)).getCode());
    }

    @Test
    void changesTheListPrice() {
        ProductCatalog catalog = new ProductCatalog();
        catalog.add("MUG", "Enamel mug", Money.ofCents(1250));
        catalog.changePrice("MUG", Money.ofCents(1400));
        assertEquals(Money.ofCents(1400), catalog.get("MUG").unitPrice());
    }
}
