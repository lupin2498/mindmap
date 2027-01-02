using System.Collections.Generic;
using System.Linq;
using MindFlow.Editor;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public class TopicNavigatorTests
{
    private readonly LayoutResult _layout = TestMaps.Layout(TestMaps.Sample());

    [Theory]
    [InlineData("root", Direction.Right, "a")]
    [InlineData("root", Direction.Left, "c")]
    [InlineData("root", Direction.Up, null)]
    [InlineData("a", Direction.Left, "root")]
    [InlineData("a", Direction.Right, "a1")]
    [InlineData("a", Direction.Down, "b")]
    [InlineData("b", Direction.Up, "a")]
    [InlineData("b", Direction.Right, null)]
    [InlineData("a", Direction.Up, null)]
    [InlineData("a1x", Direction.Left, "a1")]
    [InlineData("c", Direction.Right, "root")]
    [InlineData("c", Direction.Left, "c1")]
    [InlineData("c", Direction.Down, null)]
    public void Arrow_keys_follow_the_picture(string from, Direction direction, string? to) =>
        Assert.Equal(to, TopicNavigator.Next(_layout, _layout.Box(from), direction)?.Node.Id);

    [Fact]
    public void Up_and_down_get_past_topics_at_the_same_height()
    {
        MindNode z = TestMaps.Topic("z");
        var doc = new MindMapDoc("", TestMaps.Topic("root", TestMaps.Topic("a", TestMaps.Topic("x"), TestMaps.Topic("y"), z)));
        LayoutResult layout = TestMaps.Layout(doc);

        // Dragged next to y.
        z.OffsetX = 100;
        z.OffsetY = layout.Box("y").Rect.CenterY - layout.Box("z").Rect.CenterY;
        layout = TestMaps.Layout(doc);
        Assert.Equal(layout.Box("y").Rect.CenterY, layout.Box("z").Rect.CenterY);

        Assert.Equal("x y z", Walk(layout, "x", Direction.Down));
        Assert.Equal("z y x", Walk(layout, "z", Direction.Up));
    }

    /// <summary>The topics that the key leads to, one after the other.</summary>
    private static string Walk(LayoutResult layout, string from, Direction direction)
    {
        var path = new List<string>();
        for (TopicBox? box = layout.Box(from); box != null && path.Count < 9; box = TopicNavigator.Next(layout, box, direction))
        {
            path.Add(box.Node.Id);
        }

        return string.Join(" ", path);
    }
}
