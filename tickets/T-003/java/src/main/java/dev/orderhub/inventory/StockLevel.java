package dev.orderhub.inventory;

/** Stock of one SKU in one warehouse. Reserved units are on hand but promised to an order. */
public final class StockLevel {

    private final String warehouseId;
    private final String sku;
    private int onHand;
    private int reserved;

    StockLevel(String warehouseId, String sku) {
        this.warehouseId = warehouseId;
        this.sku = sku;
    }

    public String warehouseId() {
        return warehouseId;
    }

    public String sku() {
        return sku;
    }

    public int onHand() {
        return onHand;
    }

    public int reserved() {
        return reserved;
    }

    public int available() {
        return onHand - reserved;
    }

    void receive(int quantity) {
        onHand += quantity;
    }

    void reserve(int quantity) {
        reserved += quantity;
    }

    void release(int quantity) {
        reserved -= quantity;
    }

    void ship(int quantity) {
        reserved -= quantity;
        onHand -= quantity;
    }
}
