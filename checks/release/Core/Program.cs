using System.Text.Json;
using Sivas.Personalization.Core.Checks;

// The ordinary suite uses reflection for unrelated snapshots. Publish just
// the numeric assertions here with the platform's default JSON settings.
Console.WriteLine($"JSON reflection={JsonSerializer.IsReflectionEnabledByDefault}");
var checks = new List<Action>();
NumericJsonChecks.Register(checks);
foreach (var check in checks)
{
    check();
    Console.WriteLine($"PASS {check.Method.Name}");
}

// An unreachable type lets the runner verify that linking actually happened.
sealed class NumericUnusedMarker;
