using System.Diagnostics.CodeAnalysis;

namespace Sivas.Personalization.Native;

// Keep the same trimming contract as InputDate<TValue> when forwarding the date type.
public partial class SivasInputDate<[DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.All)] TValue>;
