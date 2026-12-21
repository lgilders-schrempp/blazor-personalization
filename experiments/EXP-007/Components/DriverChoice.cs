using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.WebUtilities;

namespace Experiment.Components;

internal static class DriverChoice
{
    internal static readonly string[] All = ["baseline", "a", "b", "native", "zones", "virtual"];

    internal static string Read(NavigationManager navigation, IConfiguration configuration)
    {
        var query = QueryHelpers.ParseQuery(new Uri(navigation.Uri).Query);
        string name = (query.GetValueOrDefault("variant").FirstOrDefault() ??
            configuration["Variant"] ?? "baseline").ToLowerInvariant();
        return All.Contains(name) ? name : throw new InvalidOperationException("Unknown EXP-007 driver.");
    }
}
