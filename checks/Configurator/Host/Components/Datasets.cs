using Sivas.Personalization.Core;

namespace ConfiguratorChecks.Components;

// Read the exact same documents as the Core checks, once at host startup.
public sealed class Datasets
{
    public IReadOnlyList<string> Names { get; } =
        ["Default", "Resized", "Reordered", "Relocated", "Combined", "Invalid", "Outdated"];

    private readonly Dictionary<string, Personalization> _documents = [];

    public Datasets()
    {
        foreach (var name in Names)
            _documents[name] = PersonalizationJson.Read(File.ReadAllText(
                Path.Combine(AppContext.BaseDirectory, "Datasets", name + ".json")));
    }

    public Personalization this[string name] => _documents[name];
}
