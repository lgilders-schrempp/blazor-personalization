using System.Linq.Expressions;
using Microsoft.AspNetCore.Components;

namespace Sivas.Personalization.Radzen;

// Strongly typed vendor surface. Omitted settings are never sent to the control,
// so defaults such as localized labels are supplied by the installed version.
public partial class SivasDatePicker<TValue>
{
    [Parameter] public bool ShowCalendarWeek { get; set; }
    [Parameter] public bool Multiple { get; set; }
    [Parameter] public global::Radzen.DatePickerNavigationMode NavigationMode { get; set; } = global::Radzen.DatePickerNavigationMode.DrillDown;
    [Parameter] public string? CalendarWeekTitle { get; set; }
    [Parameter] public string? ToggleAriaLabel { get; set; }
    [Parameter] public string? PopupAriaLabel { get; set; }
    [Parameter] public string? ClearAriaLabel { get; set; }
    [Parameter] public string? HourAriaLabel { get; set; }
    [Parameter] public string? MinutesAriaLabel { get; set; }
    [Parameter] public string? SecondsAriaLabel { get; set; }
    [Parameter] public string? OkAriaLabel { get; set; }
    [Parameter] public string? PrevMonthAriaLabel { get; set; }
    [Parameter] public string? NextMonthAriaLabel { get; set; }
    [Parameter] public string? PrevYearAriaLabel { get; set; }
    [Parameter] public string? NextYearAriaLabel { get; set; }
    [Parameter] public string? ToggleAmPmAriaLabel { get; set; }
    [Parameter] public string? TodayAriaLabel { get; set; }
    [Parameter] public string? SelectedAriaLabel { get; set; }
    [Parameter] public string? DisabledAriaLabel { get; set; }
    [Parameter] public string? RangeStartAriaLabel { get; set; }
    [Parameter] public string? RangeEndAriaLabel { get; set; }
    [Parameter] public IReadOnlyDictionary<string, object>? InputAttributes { get; set; }
    [Parameter] public Func<int, string>? YearFormatter { get; set; }
    [Parameter] public string YearFormat { get; set; } = "yyyy";
    [Parameter] public bool AllowClear { get; set; }
    [Parameter] public string InputClass { get; set; } = "";
    [Parameter] public string ButtonClass { get; set; } = "";
    [Parameter] public DateTime? Min { get; set; }
    [Parameter] public DateTime? Max { get; set; }
    [Parameter] public DateTime? InitialViewDate { get; set; }
    [Parameter] public Action<global::Radzen.DateRenderEventArgs>? DateRender { get; set; }
    [Parameter] public DateTimeKind Kind { get; set; }
    [Parameter] public object? Value { get; set; }
    [Parameter] public EventCallback<DateTime> CurrentDateChanged { get; set; }
    [Parameter] public EventCallback<DateTime> MonthSelect { get; set; }
    [Parameter] public Func<string, DateTime?>? ParseInput { get; set; }
    [Parameter] public bool Inline { get; set; }
    [Parameter] public bool TimeOnly { get; set; }
    [Parameter] public bool AllowInput { get; set; } = true;
    [Parameter] public bool ShowButton { get; set; } = true;
    [Parameter] public bool ShowInput { get; set; } = true;
    [Parameter] public bool ShowDays { get; set; } = true;
    [Parameter] public bool ShowTime { get; set; }
    [Parameter] public bool ShowHour { get; set; } = true;
    [Parameter] public bool ShowMinutes { get; set; } = true;
    [Parameter] public bool ShowSeconds { get; set; }
    [Parameter] public string HoursStep { get; set; } = "";
    [Parameter] public string MinutesStep { get; set; } = "";
    [Parameter] public string SecondsStep { get; set; } = "";
    [Parameter] public bool PadHours { get; set; }
    [Parameter] public bool PadMinutes { get; set; }
    [Parameter] public bool PadSeconds { get; set; }
    [Parameter] public bool ShowTimeOkButton { get; set; }
    [Parameter] public string DateFormat { get; set; } = "";
    [Parameter] public string? YearRange { get; set; }
    [Parameter] public string HourFormat { get; set; } = "24";
    [Parameter] public EventCallback<DateTime?> Change { get; set; }
    [Parameter] public EventCallback<DateTime?> OkClick { get; set; }
    [Parameter] public EventCallback<TValue> ValueChanged { get; set; }
    [Parameter] public RenderFragment? FooterTemplate { get; set; }
    [Parameter] public Expression<Func<TValue>>? ValueExpression { get; set; }
    [Parameter] public global::Radzen.PopupRenderMode PopupRenderMode { get; set; } = global::Radzen.PopupRenderMode.Initial;
    protected override void OnParametersSet()
    {
        base.OnParametersSet();
        if (InputAttributes != null) Forwarded[nameof(InputAttributes)] = TrackAttributes(InputAttributes);
    }
}
