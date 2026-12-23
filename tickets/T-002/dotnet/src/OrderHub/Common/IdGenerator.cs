namespace OrderHub.Common;

/// <summary>Produces readable, sequential identifiers such as ORD-0001, one sequence per prefix.</summary>
public sealed class IdGenerator
{
    private readonly Dictionary<string, int> _sequences = new();

    public string Next(string prefix)
    {
        _sequences.TryGetValue(prefix, out int current);
        _sequences[prefix] = current + 1;
        return $"{prefix}-{current + 1:D4}";
    }
}
