package dev.orderhub.pricing;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import java.util.HashMap;
import java.util.Map;

/** Sales tax rate per region, in basis points (2000 = 20%). */
public final class TaxTable {

    private final Map<String, Integer> ratesByRegion = new HashMap<>();

    public TaxTable withRate(String region, int basisPoints) {
        ratesByRegion.put(region, basisPoints);
        return this;
    }

    public boolean knows(String region) {
        return ratesByRegion.containsKey(region);
    }

    public int rateFor(String region) {
        Integer rate = ratesByRegion.get(region);
        if (rate == null) {
            throw new DomainException(ErrorCode.UNKNOWN_TAX_REGION, "no tax rate for region " + region);
        }
        return rate;
    }
}
