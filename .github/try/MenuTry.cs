using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Input;
using MindFlow.Data;
using MindFlow.Localization;
using Xunit;
using static MindFlow.UiTests.RunningApp;

namespace MindFlow.UiTests;

/// <summary>Where a menu and a question are, and what a double click does to them.</summary>
public sealed class MenuTry : IClassFixture<CleanProfile>, IDisposable
{
    private readonly CleanProfile _profile;
    private readonly MapRepository _maps = new MapRepository(AppPaths.MapsFolder);
    private readonly List<string> _lines = new List<string>();

    public MenuTry(CleanProfile profile)
    {
        _profile = profile;
        profile.Clean();
        new AppSettings { Language = Language.English }.Save(AppPaths.SettingsFile);
    }

    public void Dispose()
    {
        string title = $"Menu {Environment.GetEnvironmentVariable("UNIKEY_MODE")}";
        File.AppendAllText(
            Environment.GetEnvironmentVariable("MINDFLOW_REPORT")!,
            $"::notice title={title}::{string.Join("%0A", _lines)}{Environment.NewLine}");
        _profile.Clean();
    }

    [Fact]
    [Trait("Stage", "Menu")]
    public void Double_clicks()
    {
        for (int i = 0; i < 18; i++) _maps.Create("Map " + i, "x");
        using var app = new RunningApp();
        Rect[] cards = _maps.List().Select(map => app.BoundsOf(map.Title)).ToArray();
        _lines.Add($"window {app.Bounds}; cards {string.Join(" | ", cards.Take(7))}");

        Point click = CenterOf(cards.OrderBy(card => card.Top).ThenBy(card => card.Left).First());
        Input.RightClick(click);
        Add("focus with the menu", AutomationElement.FocusedElement);
        Input.Press(Key.Up);
        Add("focus after Up", AutomationElement.FocusedElement);
        var isItem = new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.MenuItem);
        var time = Stopwatch.StartNew();
        AutomationElement main = AutomationElement.FromHandle(app.Window);
        AutomationElement[] items = main.FindAll(TreeScope.Descendants, isItem).Cast<AutomationElement>().ToArray();
        _lines.Add($"{items.Length} items below the window, found in {time.ElapsedMilliseconds} ms");
        foreach (AutomationElement item in items) Add("item", item);
        var isOwn = new PropertyCondition(AutomationElement.ProcessIdProperty, main.Current.ProcessId);
        foreach (AutomationElement top in AutomationElement.RootElement.FindAll(TreeScope.Children, isOwn))
        {
            Add("top", top);
            AutomationElement[] own = top.FindAll(TreeScope.Descendants, isItem).Cast<AutomationElement>().ToArray();
            foreach (AutomationElement item in own) Add("item in it", item);
            if (items.Length == 0) items = own;
        }

        Vector toItem = CenterOf(items.Single(item => item.Current.Name == "Delete").Current.BoundingRectangle) - click;
        Input.Press(Key.Enter);
        app.WaitForDialog();
        Point button = FocusedPlace;
        Input.Press(Key.Escape);
        Becomes(true, () => app.IsInFront);
        _lines.Add($"click {click}, item {toItem} from there, button at {button}");

        foreach (int gap in new[] { 100, 200, 300, 400 })
        {
            int before = _maps.List().Count;
            Input.RightClick(button - toItem);
            _lines.Add($"item at {app.MenuItemAt("Delete")}");
            Input.DoubleClick(button, gap);
            Thread.Sleep(800);
            _lines.Add($"gap {gap}: {before} -> {_maps.List().Count} maps, {(app.IsInFront ? "no question" : "question open")}, title {app.Title}");
            Screenshot($"gap-{gap}");
            for (int i = 0; i < 2 && !app.IsInFront; i++) Input.Press(Key.Escape);
            if (app.Title != "MindFlow") Input.Press(Key.LeftAlt, Key.Left);
            Thread.Sleep(300);
        }
    }

    private void Add(string what, AutomationElement element)
    {
        AutomationElement.AutomationElementInformation now = element.Current;
        _lines.Add($"{what}: {now.ControlType.ProgrammaticName} \"{now.Name}\" {now.ClassName} {now.BoundingRectangle}");
    }
}
