package bench;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import org.junit.jupiter.api.Test;

class HiddenDiscountsTest {
    @Test
    void example1TwoPercentCodes() {
        assertEquals(7000, Discounts.applyDiscount(10000, List.of("SAVE10", "SAVE20")));
    }

    @Test
    void example2FixedAndPercent() {
        assertEquals(4000, Discounts.applyDiscount(5000, List.of("FLAT500", "SAVE10")));
    }

    @Test
    void example3RoundingWithStack() {
        assertEquals(703, Discounts.applyDiscount(1005, List.of("SAVE10", "SAVE20")));
    }

    @Test
    void threePercentCodes() {
        assertEquals(1100, Discounts.applyDiscount(2000, List.of("SAVE10", "SAVE15", "SAVE20")));
    }

    @Test
    void stackedCodesNeverBelowZero() {
        assertEquals(0, Discounts.applyDiscount(1000, List.of("SAVE20", "FLAT1000")));
    }

    @Test
    void orderOfCodesDoesNotMatter() {
        assertEquals(7000, Discounts.applyDiscount(10000, List.of("SAVE20", "SAVE10")));
        assertEquals(4000, Discounts.applyDiscount(5000, List.of("SAVE10", "FLAT500")));
    }

    @Test
    void eachPercentAmountRoundsHalfUp() {
        assertEquals(749, Discounts.applyDiscount(999, List.of("SAVE15", "SAVE10")));
    }

    @Test
    void unknownCodesAreIgnoredInAStack() {
        assertEquals(7000, Discounts.applyDiscount(10000, List.of("BOGUS", "SAVE10", "SAVE20")));
    }
}
