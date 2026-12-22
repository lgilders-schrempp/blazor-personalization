using ConfiguratorChecks.Components;

var builder = WebApplication.CreateBuilder(args);
// Each case gets a fresh page. The suite never reconnects a discarded circuit.
builder.Services.AddRazorComponents().AddInteractiveServerComponents(options =>
    options.DisconnectedCircuitRetentionPeriod = TimeSpan.Zero);
builder.Services.AddSingleton(new Datasets());
var app = builder.Build();
app.UseAntiforgery();
app.MapStaticAssets();
app.MapRazorComponents<App>().AddInteractiveServerRenderMode();
app.Run();
