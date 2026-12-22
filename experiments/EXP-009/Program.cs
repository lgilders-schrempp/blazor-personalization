using Experiment.Components;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents();
var app = builder.Build();
app.UseAntiforgery();
app.MapStaticAssets();
app.MapGet("/mvp01/documentGuard.js", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "documentGuard.js"), "text/javascript"));
app.MapGet("/order.css", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "app.css"), "text/css"));
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
