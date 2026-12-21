using Experiment.Components;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddRazorComponents().AddInteractiveServerComponents(options =>
{
    // Only the isolated recovery checks request a shorter interop timeout.
    if (builder.Configuration.GetValue<bool>("CheckInterruptedInterop"))
        options.JSInteropDefaultCallTimeout = TimeSpan.FromSeconds(2);
});
var app = builder.Build();
app.UseAntiforgery();
app.MapStaticAssets();
app.MapGet("/order.css", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "app.css"), "text/css"));
app.MapGet("/lab.css", () => Results.File(
    Path.Combine(AppContext.BaseDirectory, "Fixtures", "lab.css"), "text/css"));
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
