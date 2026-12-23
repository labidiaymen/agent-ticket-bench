package dev.orderhub.inventory;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.events.EventBus;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.ListIterator;
import java.util.Map;

/**
 * Stock per warehouse and reservations per order.
 *
 * <p>Warehouses are used in the order they were added: a reservation takes what it can from
 * the first warehouse, then the next. An order's reservations are kept in allocation order.
 */
public final class InventoryService {

    private final EventBus eventBus;
    private final List<String> warehouseIds = new ArrayList<>();
    private final Map<String, StockLevel> levels = new HashMap<>();
    private final Map<String, List<Reservation>> reservationsByOrder = new LinkedHashMap<>();

    public InventoryService(EventBus eventBus) {
        this.eventBus = eventBus;
    }

    public void addWarehouse(String warehouseId) {
        if (!warehouseIds.contains(warehouseId)) {
            warehouseIds.add(warehouseId);
        }
    }

    public List<String> warehouses() {
        return List.copyOf(warehouseIds);
    }

    /** Goods arriving at a warehouse. Not tied to an order, so no event. */
    public void receive(String warehouseId, String sku, int quantity) {
        requireWarehouse(warehouseId);
        requirePositive(quantity);
        level(warehouseId, sku).receive(quantity);
    }

    public int available(String sku) {
        int total = 0;
        for (String warehouseId : warehouseIds) {
            total += level(warehouseId, sku).available();
        }
        return total;
    }

    public int availableIn(String warehouseId, String sku) {
        requireWarehouse(warehouseId);
        return level(warehouseId, sku).available();
    }

    public int onHandIn(String warehouseId, String sku) {
        requireWarehouse(warehouseId);
        return level(warehouseId, sku).onHand();
    }

    public int reservedIn(String warehouseId, String sku) {
        requireWarehouse(warehouseId);
        return level(warehouseId, sku).reserved();
    }

    /** Throws INSUFFICIENT_STOCK unless every requested quantity can be reserved. Changes nothing. */
    public void ensureAvailable(Map<String, Integer> quantitiesBySku) {
        for (Map.Entry<String, Integer> request : quantitiesBySku.entrySet()) {
            requirePositive(request.getValue());
            int available = available(request.getKey());
            if (available < request.getValue()) {
                throw new DomainException(ErrorCode.INSUFFICIENT_STOCK,
                        "need " + request.getValue() + " of " + request.getKey() + ", " + available + " available");
            }
        }
    }

    /** Reserves every requested quantity or nothing. Emits one StockReserved per warehouse used. */
    public List<Reservation> reserve(String orderId, Map<String, Integer> quantitiesBySku) {
        ensureAvailable(quantitiesBySku);
        List<Reservation> created = new ArrayList<>();
        for (Map.Entry<String, Integer> request : quantitiesBySku.entrySet()) {
            String sku = request.getKey();
            int outstanding = request.getValue();
            for (String warehouseId : warehouseIds) {
                if (outstanding == 0) {
                    break;
                }
                StockLevel stockLevel = level(warehouseId, sku);
                int taken = Math.min(outstanding, stockLevel.available());
                if (taken == 0) {
                    continue;
                }
                stockLevel.reserve(taken);
                outstanding -= taken;
                created.add(new Reservation(orderId, sku, warehouseId, taken));
            }
        }
        reservationsByOrder.computeIfAbsent(orderId, key -> new ArrayList<>()).addAll(created);
        for (Reservation reservation : created) {
            eventBus.publish(new StockReserved(orderId, reservation.sku(), reservation.warehouseId(), reservation.quantity()));
        }
        return List.copyOf(created);
    }

    public List<Reservation> reservationsFor(String orderId) {
        return List.copyOf(reservationsByOrder.getOrDefault(orderId, List.of()));
    }

    /**
     * Turns reserved units into shipped units, consuming the order's reservations for the SKU in
     * allocation order (first warehouse first). Emits one StockShipped per warehouse used.
     */
    public void commitShipment(String orderId, String sku, int quantity) {
        requirePositive(quantity);
        List<Reservation> reservations = reservationsByOrder.getOrDefault(orderId, new ArrayList<>());
        int reservedForSku = reservations.stream().filter(reservation -> reservation.sku().equals(sku)).mapToInt(Reservation::quantity).sum();
        if (reservedForSku < quantity) {
            throw new DomainException(ErrorCode.RESERVATION_NOT_FOUND,
                    "order " + orderId + " has " + reservedForSku + " of " + sku + " reserved, " + quantity + " requested");
        }
        List<StockShipped> shipped = new ArrayList<>();
        int outstanding = quantity;
        ListIterator<Reservation> iterator = reservations.listIterator();
        while (iterator.hasNext() && outstanding > 0) {
            Reservation reservation = iterator.next();
            if (!reservation.sku().equals(sku)) {
                continue;
            }
            int taken = Math.min(outstanding, reservation.quantity());
            level(reservation.warehouseId(), sku).ship(taken);
            outstanding -= taken;
            shipped.add(new StockShipped(orderId, sku, reservation.warehouseId(), taken));
            replaceOrRemove(iterator, reservation, reservation.quantity() - taken);
        }
        shipped.forEach(eventBus::publish);
    }

    /**
     * Releases part of an order's reservation for one SKU, newest allocation first. Emits one
     * StockReleased per warehouse that gets units back.
     */
    public void release(String orderId, String sku, int quantity) {
        requirePositive(quantity);
        List<Reservation> reservations = reservationsByOrder.getOrDefault(orderId, new ArrayList<>());
        int reservedForSku = reservations.stream().filter(reservation -> reservation.sku().equals(sku)).mapToInt(Reservation::quantity).sum();
        if (reservedForSku < quantity) {
            throw new DomainException(ErrorCode.RESERVATION_NOT_FOUND,
                    "order " + orderId + " has " + reservedForSku + " of " + sku + " reserved, " + quantity + " to release");
        }
        List<StockReleased> released = new ArrayList<>();
        int outstanding = quantity;
        ListIterator<Reservation> iterator = reservations.listIterator(reservations.size());
        while (iterator.hasPrevious() && outstanding > 0) {
            Reservation reservation = iterator.previous();
            if (!reservation.sku().equals(sku)) {
                continue;
            }
            int given = Math.min(outstanding, reservation.quantity());
            level(reservation.warehouseId(), sku).release(given);
            outstanding -= given;
            released.add(new StockReleased(orderId, sku, reservation.warehouseId(), given));
            replaceOrRemove(iterator, reservation, reservation.quantity() - given);
        }
        released.forEach(eventBus::publish);
    }

    /** Releases everything still reserved for the order. Emits one StockReleased per reservation. */
    public void releaseAll(String orderId) {
        List<Reservation> reservations = reservationsByOrder.remove(orderId);
        if (reservations == null) {
            return;
        }
        for (Reservation reservation : reservations) {
            level(reservation.warehouseId(), reservation.sku()).release(reservation.quantity());
        }
        for (Reservation reservation : reservations) {
            eventBus.publish(new StockReleased(orderId, reservation.sku(), reservation.warehouseId(), reservation.quantity()));
        }
    }

    private static void replaceOrRemove(ListIterator<Reservation> iterator, Reservation reservation, int remaining) {
        if (remaining == 0) {
            iterator.remove();
        } else {
            iterator.set(reservation.withQuantity(remaining));
        }
    }

    private StockLevel level(String warehouseId, String sku) {
        return levels.computeIfAbsent(warehouseId + "/" + sku, key -> new StockLevel(warehouseId, sku));
    }

    private void requireWarehouse(String warehouseId) {
        if (!warehouseIds.contains(warehouseId)) {
            throw new DomainException(ErrorCode.UNKNOWN_WAREHOUSE, "no warehouse " + warehouseId);
        }
    }

    private static void requirePositive(int quantity) {
        if (quantity <= 0) {
            throw new DomainException(ErrorCode.INVALID_QUANTITY, "quantity must be positive, got " + quantity);
        }
    }
}
