using Demo;
using Personalization;

// Dependency-free acceptance checks for the resolver, using the demo's actual declarations and files.
var passed = 0;
var failed = 0;
var baseline = Read("default");
Check("Default", baseline.Diagnostics.Count == 0 && baseline.Items.Count == 6 &&
    Order(baseline) == "Company Contact Email Phone TaxId City" &&
    baseline.Items.All(item => item.Visible && item.Span == 6));

var reordered = Read("reordered");
Check("Reordered", Order(reordered) == "Company City Phone Contact Email TaxId" &&
    reordered.Diagnostics.Count == 0);
var resized = Read("resized");
Check("Resized", resized.Items.Select(item => item.Span).SequenceEqual([12, 4, 8, 4, 4, 4])
    && resized.Diagnostics.Count == 0);
var hidden = Read("hidden");
Check("Hidden", hidden.Items.Where(item => !item.Visible).Select(item => item.Id)
    .SequenceEqual(["Contact", "Phone"]) && Order(hidden) == Order(baseline));

var invalid = Read("invalid");
Check("Invalid", invalid.Diagnostics.Count == 4 && Order(invalid) == Order(baseline) &&
    invalid.Items[0].Visible && invalid.Items.Select(item => item.Span).SequenceEqual([6, 6, 6, 6, 6, 12]));
var outdated = Read("outdated");
Check("Outdated", outdated.Diagnostics.Count == 2 && Order(outdated) == Order(baseline) &&
    outdated.Items[2].Span == 12 && outdated.Items[1] == baseline.Items[1]);
var required = Read("conflicting");
var optional = Read("conflicting", false);
Check("Conflicting", required.Items.Single(item => item.Id == "TaxId").Visible &&
    !optional.Items.Single(item => item.Id == "TaxId").Visible && required.Diagnostics.Count == 1 &&
    optional.Diagnostics.Count == 0 && Order(required) == "Company City Contact Email Phone TaxId" &&
    required.Items.SequenceEqual(Read("conflicting").Items));
Check("Malformed", FallsBack(Read("malformed")));

Check("WrongScope", FallsBack(Resolve("""{"schemaVersion":1,"scope":"Other","items":{"City":{"visible":false}}}""")));
Check("WrongSchema", FallsBack(Resolve("""{"schemaVersion":2,"scope":"Customer.Details","items":{}}""")));
Check("InvalidShape", FallsBack(Resolve("""{"schemaVersion":1,"scope":17,"items":null}""")));
Check("AmbiguousId", FallsBack(Resolve("""{"schemaVersion":1,"scope":"Customer.Details","items":{"City":{},"City":{"span":12}}}""")));
var collision = Resolve("""
    {"schemaVersion":1,"scope":"Customer.Details","items":{
        "Phone":{"order":2},"Email":{"order":2},"Contact":{"order":99},"Company":{"order":3}}}
    """);
Check("PositionConflicts", Order(collision) == "Company Email Contact Phone TaxId City" &&
    collision.Diagnostics.Count == 3);
var extreme = Resolve("""
    {"schemaVersion":1,"scope":"Customer.Details","items":{
        "City":{"span":2147483647},"Phone":{"span":-1},"TaxId":{"order":-1},"Email":null}}
    """);
Check("SpanLimits", extreme.Items[5].Span == 12 && extreme.Items[3].Span == 4 && extreme.Diagnostics.Count == 4);
Console.WriteLine($"Passed: {passed}, Failed: {failed}, Skipped: 0");
return failed == 0 ? 0 : 1;

void Check(string name, bool result)
{
    if (result)
        passed++;
    else
        failed++;
    Console.WriteLine($"{(result ? "PASS" : "FAIL")} {name}");
}

static Layout Read(string file, bool requireTaxId = true) =>
    Resolve(File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Datasets", file + ".json")), requireTaxId);

static Layout Resolve(string json, bool requireTaxId = true) =>
    LayoutResolver.Resolve(CustomerLayout.Scope, CustomerLayout.Fields(requireTaxId), json);

static string Order(Layout layout) => string.Join(" ", layout.Items.Select(item => item.Id));

bool FallsBack(Layout result) => result.Diagnostics.Count == 1 && result.Items.SequenceEqual(baseline.Items);
