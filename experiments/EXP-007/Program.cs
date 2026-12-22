using Experiment.Components;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
builder.Services.AddSingleton(new Datasets());
var app = builder.Build();
app.UseAntiforgery();
app.MapStaticAssets();
app.MapGet("/mvp01/documentGuard.js", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "documentGuard.js"), "text/javascript"));
// Use EXP-005's exact stylesheet, including narrow-screen field sizing.
app.MapGet("/order.css", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "app.css"), "text/css"));

// Keep the standard module name so the existing delayed-interop checks can
// intercept the same boundary. Never route a user-supplied path to the disk.
foreach (var driver in DriverChoice.All.Skip(1))
{
    var file = Path.Combine(app.Environment.WebRootPath, driver, "driver.js");
    app.MapGet($"/{driver}/SelectionLayer.razor.js", () => Results.File(file, "text/javascript"));
}
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
