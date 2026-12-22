using MvpFixtures;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Forms;
using Sivas.Personalization.Blazor;
using Sivas.Personalization.Core;

namespace Experiment.Components.Pages;

// Deliberately retain commands across exits and invoke a command inside Changed.
public partial class EditorChecks
{
    private readonly EditContext _context = new(new object());
    private readonly Personalization _initial = Width(75);
    private ValidationMessageStore _errors = default!;
    private DocumentForm _form = default!;
    private LayoutConfigurator? _editor;
    private LayoutCommands? _current, _old;
    private bool _mounted = true;
    private int _writes, _withdrawals, _replays, _deliveries;
    private string _veto = "", _json = "";
    private Task? _attempt;

    protected override void OnInitialized()
    {
        _errors = new(_context);
        _editor = new(Actions);
    }

    private void Validate()
    {
        _errors.Clear();
        if (_veto == "invalid")
            _errors.Add(_context.Field("Customer"), "Invalid customer");
        _context.NotifyValidationStateChanged();
    }

    private static Personalization Width(int value) => PersonalizationJson.Read(
        "{\"version\":1,\"components\":{\"customer\":{\"widthPercent\":" + value + "}}}");

    private Task ReceiveAsync() => _form.ReceiveAsync(Width(_deliveries == 0 ? 40 : 35), ++_deliveries);

    private void Write(string json)
    {
        _writes++;
        _json = json;
    }

    private async Task ReplayAsync()
    {
        await _old!.FinishAsync(true);
        await _old.FinishAsync(false);
        await _old.ResetAsync();
        _replays++;
    }

    private void Arm()
    {
        var captured = _current!;
        captured.View.Changed += Withdrawn;
        void Withdrawn()
        {
            if (captured.View.Current != null)
                return;
            captured.View.Changed -= Withdrawn;
            _attempt = captured.FinishAsync(true);
            _withdrawals++;
            StateHasChanged();
        }
    }

    protected override async Task OnAfterRenderAsync(bool firstRender)
    {
        if (_attempt != null)
        {
            var pending = _attempt;
            _attempt = null;
            await pending;
        }
    }
}
