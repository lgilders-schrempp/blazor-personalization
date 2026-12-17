namespace Sivas.Personalization.Blazor;

// Applications acknowledge successful persistence or restoration explicitly.
// Returning from a callback (for example after staging a batch) is insufficient.
public sealed class RecordOperation
{
    internal RecordOperation() { }

    internal bool Accepted { get; private set; }

    public void Accept() => Accepted = true;
}
