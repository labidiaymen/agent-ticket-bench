package dev.orderhub.inventory;

/** Units of one SKU held in one warehouse for one order. */
public record Reservation(String orderId, String sku, String warehouseId, int quantity) {

    public Reservation withQuantity(int newQuantity) {
        return new Reservation(orderId, sku, warehouseId, newQuantity);
    }
}
