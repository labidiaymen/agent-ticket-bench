package bench;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class DiscountsTest {
    @Test
    void noCodesKeepsTotal() {
        assertEquals(10000, Discounts.applyDiscount(10000, List.of()));
    }

    @Test
    void singlePercentCode() {
        assertEquals(9000, Discounts.applyDiscount(10000, List.of("SAVE10")));
    }

    @Test
    void singleFixedCode() {
        assertEquals(1500, Discounts.applyDiscount(2000, List.of("FLAT500")));
    }

    @Test
    void fixedCodeNeverGoesBelowZero() {
        assertEquals(0, Discounts.applyDiscount(300, List.of("FLAT1000")));
    }

    @Test
    void unknownCodeIsIgnored() {
        assertEquals(10000, Discounts.applyDiscount(10000, List.of("NOPE")));
    }

    @Test
    void percentRoundsHalfUp() {
        assertEquals(849, Discounts.applyDiscount(999, List.of("SAVE15")));
    }
}
