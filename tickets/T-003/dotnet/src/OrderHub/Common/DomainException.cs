namespace OrderHub.Common;

/// <summary>
/// The single exception type for business rule violations. Every instance carries an
/// <see cref="ErrorCode"/>; the message is for humans and logs only.
/// </summary>
public class DomainException : Exception
{
    public DomainException(ErrorCode code, string message)
        : base($"{code}: {message}")
    {
        Code = code;
    }

    public ErrorCode Code { get; }
}
