namespace OrderHub.Common;

/// <summary>Stable error codes carried by <see cref="DomainException"/>. Callers match on these, not on messages.</summary>
public enum ErrorCode
{
    ProductNotFound,
    DuplicateProduct,
    InvalidPrice,
    InvalidQuantity,
    InvalidAmount,
    UnknownWarehouse,
    InsufficientStock,
    ReservationNotFound,
    UnknownTaxRegion,
    OrderNotFound,
    OrderLineNotFound,
    InvalidOrderState,
    EmptyOrder,
    ShipmentExceedsRemaining,
    CancelExceedsRemaining,
    CancelShippedUnits,
    PaymentNotFound,
    PaymentDeclined,
    RefundExceedsCaptured,
}
