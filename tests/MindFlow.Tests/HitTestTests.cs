using System.Collections.Generic;
using MindFlow.Editor;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public class HitTestTests
{
    private const double Tolerance = 8;

    private readonly ITextMeasurer _text = new TestMaps.FixedMeasurer();
    private readonly MindMapDoc _doc = TestMaps.Sample();

    private static PointD Below(PointD p, double distance) => new PointD(p.X, p.Y + distance);

    [Fact]
    public void Finds_the_topic_under_a_point()
    {
        LayoutResult layout = TestMaps.Layout(_doc);

        Assert.Equal("a1", HitTest.Topic(layout, layout.Box("a1").Rect.Center)?.Node.Id);
        Assert.Null(HitTest.Topic(layout, new PointD(0, 400)));
    }

    [Fact]
    public void The_topic_drawn_last_wins()
    {
        _doc.Root.Find("b")!.OffsetY = -40;
        LayoutResult layout = TestMaps.Layout(_doc);
        RectD a = layout.Box("a").Rect, b = layout.Box("b").Rect;
        Assert.True(a.Contains(new PointD(b.CenterX, a.Bottom - 1)) && b.Contains(new PointD(b.CenterX, a.Bottom - 1)));

        Assert.Equal("b", HitTest.Topic(layout, new PointD(b.CenterX, a.Bottom - 1))?.Node.Id);
    }

    [Fact]
    public void Only_a_collapsed_topic_has_a_badge()
    {
        PointD badge = TestMaps.Layout(_doc).Box("c").BadgeCenter;
        Assert.Null(HitTest.Badge(TestMaps.Layout(_doc), badge));

        _doc.Root.Find("c")!.Collapsed = true;
        LayoutResult layout = TestMaps.Layout(_doc);
        Assert.Equal("c", HitTest.Badge(layout, layout.Box("c").BadgeCenter)?.Node.Id);
        Assert.Null(HitTest.Badge(layout, Below(layout.Box("c").BadgeCenter, 17)));
    }

    [Fact]
    public void Finds_a_link_near_its_line_and_on_its_label()
    {
        LayoutResult layout = TestMaps.Layout(_doc);
        LinkCurve curve = Assert.NotNull(HitTest.LinkCurveOf(layout, _doc.Links[0]));

        Assert.Equal("ab", HitTest.Link(layout, _doc.Links, _text, curve.At(0.3), Tolerance)?.Id);
        Assert.Null(HitTest.Link(layout, _doc.Links, _text, new PointD(curve.Middle.X + 60, curve.Middle.Y), Tolerance));

        _doc.Links[0].Label = "a long label here";
        Assert.Equal("ab", HitTest.Link(
            layout, _doc.Links, _text, new PointD(curve.Middle.X + 55, curve.Middle.Y), Tolerance)?.Id);
    }

    [Fact]
    public void A_link_into_a_folded_branch_cannot_be_hit()
    {
        LayoutResult open = TestMaps.Layout(_doc);
        PointD p = Assert.NotNull(HitTest.LinkCurveOf(open, _doc.Links[0])).Middle;
        _doc.Root.Find("a")!.Collapsed = true;

        Assert.Null(HitTest.Link(TestMaps.Layout(_doc), _doc.Links, _text, p, Tolerance));
    }

    [Fact]
    public void Finds_the_middle_of_a_parent_child_line()
    {
        LayoutResult layout = TestMaps.Layout(_doc);
        EdgeCurve curve = EdgeCurve.Between(layout.Box("root").Rect, layout.Box("b").Rect);

        Assert.Equal("b", HitTest.Edge(layout, _text, curve.Middle, Tolerance)?.Node.Id);
        Assert.Null(HitTest.Edge(layout, _text, curve.At(0.02), 1));
    }

    [Fact]
    public void Finds_a_label_on_a_parent_child_line()
    {
        _doc.Root.Find("c")!.EdgeLabel = "a long label here";
        LayoutResult layout = TestMaps.Layout(_doc);
        PointD middle = EdgeCurve.Between(layout.Box("root").Rect, layout.Box("c").Rect).Middle;

        Assert.Equal("c", HitTest.Edge(layout, _text, new PointD(middle.X + 55, middle.Y), Tolerance)?.Node.Id);
    }

    [Fact]
    public void A_topic_can_be_dropped_anywhere_but_on_its_parent_and_its_own_branch()
    {
        LayoutResult layout = TestMaps.Layout(_doc);
        var targets = new List<string>();
        foreach (TopicBox box in layout.Boxes)
        {
            if (HitTest.DropTarget(layout, layout.Box("a1"), box.Rect.Center) is { } target) targets.Add(target.Node.Id);
        }

        Assert.Equal(new[] { "root", "a2", "b", "c", "c1" }, targets);
    }
}
