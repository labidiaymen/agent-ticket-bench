package dev.orderhub.common;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class MoneyTest {

    @Test
    void addsSubtractsAndMultipliesInCents() {
        Money price = Money.ofCents(1999);
        assertEquals(Money.ofCents(3998), price.plus(price));
        assertEquals(Money.ofCents(1000), price.minus(Money.ofCents(999)));
        assertEquals(Money.ofCents(5997), price.times(3));
    }

    @Test
    void applyRateRoundsToTheNearestCent() {
        assertEquals(Money.ofCents(900), Money.ofCents(5997).applyRate(1500));
        assertEquals(Money.ofCents(1), Money.ofCents(6).applyRate(1000));
        assertEquals(Money.ofCents(0), Money.ofCents(4).applyRate(1000));
    }

    @Test
    void applyRateRoundsNegativeAmountsToTheNearestCent() {
        assertEquals(Money.ofCents(-1), Money.ofCents(-6).applyRate(1000));
        assertEquals(Money.ofCents(-900), Money.ofCents(-5997).applyRate(1500));
    }

    @Test
    void comparesByAmount() {
        assertTrue(Money.ofCents(2).isGreaterThan(Money.ofCents(1)));
        assertTrue(Money.ZERO.isZero());
        assertEquals(Money.ofCents(42), Money.ofCents(42));
    }

    @Test
    void formatsAsUnitsAndCents() {
        assertEquals("12.50", Money.ofCents(1250).toString());
        assertEquals("-0.05", Money.ofCents(-5).toString());
    }
}
