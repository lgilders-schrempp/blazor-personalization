using System.Text.Json;
using Sivas.Personalization.Core.Checks;

var checks = new List<Action>();
DeclarationChecks.Register(checks);
JsonChecks.Register(checks);
MovementChecks.Register(checks);
OrderingChecks.Register(checks);
DatasetChecks.Register(checks);
EditChecks.Register(checks);

int failed = 0;
foreach (var check in checks)
{
    try
    {
        check();
        Console.WriteLine($"PASS {check.Method.Name}");
    }
    catch (Exception exception)
    {
        failed++;
        Console.Error.WriteLine($"FAIL {check.Method.Name}: {exception}");
    }
}
Console.WriteLine($"Passed: {checks.Count - failed}, Failed: {failed}, Skipped: 0");
return failed == 0 && checks.Count > 0 ? 0 : 1;

internal static class Check
{
    public static void Equal<T>(T expected, T actual)
    {
        if (!EqualityComparer<T>.Default.Equals(expected, actual))
            throw new InvalidOperationException($"Expected <{expected}>, got <{actual}>.");
    }

    public static string Snapshot<T>(T value) => JsonSerializer.Serialize(value);

    public static void Invalid(Action action)
    {
        try
        {
            action();
        }
        catch (ArgumentException)
        {
            return;
        }
        throw new InvalidOperationException("Expected a declaration error.");
    }
}
