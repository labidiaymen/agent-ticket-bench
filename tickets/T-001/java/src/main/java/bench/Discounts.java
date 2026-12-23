package bench;

import java.util.List;
import java.util.Map;

/** Applies discount codes to an order total. All amounts are integer cents. */
public final class Discounts {
    private static final Map<String, Integer> PERCENT = Map.of("SAVE10", 10, "SAVE15", 15, "SAVE20", 20);
    private static final Map<String, Long> FIXED = Map.of("FLAT500", 500L, "FLAT1000", 1000L);

    private Discounts() {
    }

    /** Returns the amount to pay in cents after applying the codes. */
    public static long applyDiscount(long totalCents, List<String> codes) {
        long total = totalCents;
        for (String code : codes) {
            Integer pct = PERCENT.get(code);
            if (pct != null) {
                total -= (total * pct + 50) / 100;
            } else if (FIXED.containsKey(code)) {
                total -= FIXED.get(code);
            }
            total = Math.max(0, total);
        }
        return total;
    }
}
