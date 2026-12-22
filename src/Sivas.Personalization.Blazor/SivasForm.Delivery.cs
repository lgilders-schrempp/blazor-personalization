using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

public partial class SivasForm
{
    // A request owns exactly one presentation. The application decides when to retry.
    public Task<bool> TryApplyLayoutAsync(PreferencesDocument layout) =>
        ApplyAsync(() => Session.TryApplyLayoutAsync(layout));

    public Task<bool> TryUpdateStructureAsync(Action update) => ApplyAsync(async () =>
    {
        update();
        if (Screen is not { } screen) return false;
        await screen.PresentLayoutAsync();
        return Screen == screen && Presented;
    });

    private async Task<bool> ApplyAsync(Func<Task<bool>> apply)
    {
        if (Disposed || IsBusy || IsPersonalizing || Screen == null) return false;
        var context = EditContext;
        _applying = true;
        try { return await apply() && !Disposed && context == EditContext; }
        finally
        {
            _applying = false;
            if (!Disposed) StateHasChanged();
        }
    }

    // Only live preview takes a browser lease. Release after Save, Cancel or withdrawal.
    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
            await ConnectAsync("./_content/Sivas.Personalization.Blazor/SivasPersonalization.razor.js");
        if (Disposed || _releasing || IsPreviewing || _lease == 0 || Screen is not { } screen) return;

        _releasing = true;
        try
        {
            await screen.WaitForPresentationAsync();
            if (Disposed || screen != Screen || !Presented) return;
            await InvokeGuardAsync("release", _lease);
            _lease = 0;
        }
        finally
        {
            _releasing = false;
            if (!Disposed) StateHasChanged();
        }
    }
}
