package dev.orderhub.pricing;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.common.Money;
import java.util.List;

/** The result of pricing a set of lines for a region. All amounts in cents. */
public record PriceBreakdown(List<Line> lines, Money subtotal, int taxRateBasisPoints, Money tax, Money total) {

    public record Line(String sku, int quantity, Money unitPrice, Money gross, Money discount, Money net) {
    }

    public PriceBreakdown {
        lines = List.copyOf(lines);
    }

    public Line line(String sku) {
        return lines.stream()
                .filter(line -> line.sku().equals(sku))
                .findFirst()
                .orElseThrow(() -> new DomainException(ErrorCode.ORDER_LINE_NOT_FOUND, "no priced line " + sku));
    }
}
