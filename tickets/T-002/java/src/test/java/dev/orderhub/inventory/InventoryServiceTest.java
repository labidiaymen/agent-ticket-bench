package dev.orderhub.inventory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import dev.orderhub.common.DomainException;
import dev.orderhub.common.ErrorCode;
import dev.orderhub.events.EventBus;
import dev.orderhub.events.EventRecorder;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class InventoryServiceTest {

    private EventRecorder events;
    private InventoryService inventory;

    @BeforeEach
    void setUp() {
        EventBus bus = new EventBus();
        events = EventRecorder.attachedTo(bus);
        inventory = new InventoryService(bus);
        inventory.addWarehouse("WH-NORTH");
        inventory.addWarehouse("WH-SOUTH");
        inventory.receive("WH-NORTH", "MUG", 2);
        inventory.receive("WH-SOUTH", "MUG", 10);
    }

    private static Map<String, Integer> request(String sku, int quantity) {
        Map<String, Integer> quantities = new LinkedHashMap<>();
        quantities.put(sku, quantity);
        return quantities;
    }

    @Test
    void sumsAvailabilityAcrossWarehouses() {
        assertEquals(12, inventory.available("MUG"));
        assertEquals(2, inventory.availableIn("WH-NORTH", "MUG"));
        assertEquals(0, inventory.available("TEE"));
    }

    @Test
    void reservesFromWarehousesInTheOrderTheyWereAdded() {
        List<Reservation> reservations = inventory.reserve("ORD-1", request("MUG", 5));
        assertEquals(List.of(
                new Reservation("ORD-1", "MUG", "WH-NORTH", 2),
                new Reservation("ORD-1", "MUG", "WH-SOUTH", 3)), reservations);
        assertEquals(0, inventory.availableIn("WH-NORTH", "MUG"));
        assertEquals(7, inventory.availableIn("WH-SOUTH", "MUG"));
        assertEquals(List.of(
                new StockReserved("ORD-1", "MUG", "WH-NORTH", 2),
                new StockReserved("ORD-1", "MUG", "WH-SOUTH", 3)), events.ofType(StockReserved.class));
    }

    @Test
    void refusesToReserveMoreThanIsAvailableAndChangesNothing() {
        DomainException error = assertThrows(DomainException.class, () -> inventory.reserve("ORD-1", request("MUG", 13)));
        assertEquals(ErrorCode.INSUFFICIENT_STOCK, error.getCode());
        assertEquals(12, inventory.available("MUG"));
        assertTrue(inventory.reservationsFor("ORD-1").isEmpty());
        assertTrue(events.all().isEmpty());
    }

    @Test
    void shipmentConsumesReservationsInAllocationOrder() {
        inventory.reserve("ORD-1", request("MUG", 5));
        inventory.commitShipment("ORD-1", "MUG", 3);
        assertEquals(0, inventory.onHandIn("WH-NORTH", "MUG"));
        assertEquals(9, inventory.onHandIn("WH-SOUTH", "MUG"));
        assertEquals(2, inventory.reservedIn("WH-SOUTH", "MUG"));
        assertEquals(List.of(new Reservation("ORD-1", "MUG", "WH-SOUTH", 2)), inventory.reservationsFor("ORD-1"));
        assertEquals(List.of(
                new StockShipped("ORD-1", "MUG", "WH-NORTH", 2),
                new StockShipped("ORD-1", "MUG", "WH-SOUTH", 1)), events.ofType(StockShipped.class));
    }

    @Test
    void refusesToShipMoreThanIsReserved() {
        inventory.reserve("ORD-1", request("MUG", 2));
        DomainException error = assertThrows(DomainException.class, () -> inventory.commitShipment("ORD-1", "MUG", 3));
        assertEquals(ErrorCode.RESERVATION_NOT_FOUND, error.getCode());
    }

    @Test
    void releaseAllReturnsEveryReservedUnitToItsWarehouse() {
        inventory.reserve("ORD-1", request("MUG", 5));
        events.clear();
        inventory.releaseAll("ORD-1");
        assertEquals(2, inventory.availableIn("WH-NORTH", "MUG"));
        assertEquals(10, inventory.availableIn("WH-SOUTH", "MUG"));
        assertTrue(inventory.reservationsFor("ORD-1").isEmpty());
        assertEquals(List.of(
                new StockReleased("ORD-1", "MUG", "WH-NORTH", 2),
                new StockReleased("ORD-1", "MUG", "WH-SOUTH", 3)), events.ofType(StockReleased.class));
    }

    @Test
    void refusesUnknownWarehousesAndNonPositiveQuantities() {
        assertEquals(ErrorCode.UNKNOWN_WAREHOUSE,
                assertThrows(DomainException.class, () -> inventory.receive("WH-EAST", "MUG", 1)).getCode());
        assertEquals(ErrorCode.INVALID_QUANTITY,
                assertThrows(DomainException.class, () -> inventory.receive("WH-NORTH", "MUG", 0)).getCode());
    }
}
