package dev.orderhub.common;

/**
 * The single exception type for business rule violations. Every instance carries an
 * {@link ErrorCode}; the message is for humans and logs only.
 */
public class DomainException extends RuntimeException {

    private final ErrorCode code;

    public DomainException(ErrorCode code, String message) {
        super(code + ": " + message);
        this.code = code;
    }

    public ErrorCode getCode() {
        return code;
    }
}
