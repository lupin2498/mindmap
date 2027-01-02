using System.Linq;
using System.Windows.Input;
using MindFlow.Data;
using MindFlow.Model;
using Xunit;
using static MindFlow.UiTests.RunningApp;

namespace MindFlow.UiTests;

/// <summary>Works on with the maps and settings of the version before.</summary>
public sealed class UpgradeTry
{
    private readonly MapRepository _maps = new MapRepository(AppPaths.MapsFolder);

    [Fact]
    [Trait("Stage", "Before")]
    public void Old_version_makes_a_map()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Bản đồ cũ");
        Input.Press(Key.Tab);
        app.Answer("Một");
        Input.Press(Key.Enter);
        app.Answer("Hai");
        Becomes("Một, Hai", () => Topics(doc.Id));
        Input.Press(Key.LeftAlt, Key.Left);
        Becomes(true, () => app.HasButton("Bản đồ cũ"));

        // Not the language that Windows suggests, so it has to come from the settings.
        Input.Click(app.ButtonAt("English"));
        Becomes(true, () => app.HasButton("New mind map"));
        app.Close();
    }

    [Fact]
    [Trait("Stage", "After")]
    public void New_version_goes_on_with_it()
    {
        using var app = new RunningApp();
        Becomes(true, () => app.HasButton("New mind map"));
        Input.Click(app.ButtonAt("Bản đồ cũ"));
        Becomes("Bản đồ cũ - MindFlow", () => app.Title);
        string id = _maps.List().Single().Id;
        Assert.Equal("Một, Hai", Topics(id));
        Input.Press(Key.Tab);
        app.Answer("Ba");
        Becomes("Một, Hai, Ba", () => Topics(id));
        app.Close();
    }

    private string Topics(string id) => string.Join(", ", _maps.Load(id)!.Root.Children.Select(child => child.Text));
}
