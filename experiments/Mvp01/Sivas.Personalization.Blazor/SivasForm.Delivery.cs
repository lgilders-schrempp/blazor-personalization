using PreferencesDocument = Sivas.Personalization.Core.Personalization;

namespace Sivas.Personalization.Blazor;

public partial class SivasForm
{
    private long _revision = -1;
    private bool _retry;

    // Revisions belong to the mounted scope. A newer snapshot supersedes
    // pending input even when it restores the currently displayed layout.
    public async Task ReceiveAsync(PreferencesDocument layout, long revision)
    {
        if (Disposed || revision <= _revision) return;
        _revision = revision;
        if (!IsPreviewing && !IsBusy && Deferred == null && Screen?.Displays(layout) == true)
            return;
        QueueLayout(layout);
        if (!IsPreviewing && !IsBusy)
            await RequestAsync(Transition.Delivery);
        else
            RetryDelivery();
    }

    private void RetryDelivery()
    {
        if (Disposed || Deferred == null) return;
        _retry = true;
        StateHasChanged();
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (firstRender)
            await ConnectAsync("./_content/Sivas.Personalization.Blazor/SivasPersonalization.razor.js");
        if (Disposed || _running || _releasing || IsPreviewing || !Ready) return;

        if (_lease != 0 && Screen is { } screen)
        {
            _releasing = true;
            try
            {
                await screen.WaitForPresentationAsync();
                if (Disposed || screen != Screen || !Presented) return;
                await InvokeGuardAsync("release", _lease);
                _lease = 0;
                ReleaseGrant();
            }
            finally
            {
                _releasing = false;
            }
            if (Disposed) return;
            _retry = Deferred != null;
            StateHasChanged();
        }

        // Ready never replays an interactive action. Delivery after preview
        // always asks for a fresh reservation, even when the policy is unchanged.
        if (_retry && Deferred != null && !IsBusy && !IsPreviewing)
        {
            _retry = false;
            await RequestAsync(Transition.Delivery);
        }
    }
}
