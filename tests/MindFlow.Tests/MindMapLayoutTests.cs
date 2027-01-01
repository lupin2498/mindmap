using System.Linq;
using MindFlow.Editor;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public class MindMapLayoutTests
{
    private readonly MindMapDoc _doc = TestMaps.Sample();

    private LayoutResult Layout() => TestMaps.Layout(_doc);

    [Fact]
    public void The_central_topic_sits_at_the_origin()
    {
        RectD rect = Layout().Box("root").Rect;

        // 4 characters of 10 plus 14 on each side; 20 plus 9 above and below.
        Assert.Equal((-34, -19, 68, 38), (rect.Left, rect.Top, rect.Width, rect.Height));
    }

    [Fact]
    public void The_first_half_of_the_branches_goes_right_and_the_rest_left()
    {
        LayoutResult layout = Layout();

        Assert.Equal((1, 1, -1), (layout.Box("a").Side, layout.Box("b").Side, layout.Box("c").Side));
        Assert.Equal((1, -1), (layout.Box("a1x").Side, layout.Box("c1").Side));
        Assert.Equal(34 + 48, layout.Box("a").Rect.Left);
        Assert.Equal(-34 - 48, layout.Box("c").Rect.Right);
        Assert.Equal(layout.Box("c").Rect.Left - 48, layout.Box("c1").Rect.Right);
    }

    [Fact]
    public void A_parent_is_centred_on_its_children()
    {
        LayoutResult layout = Layout();

        Assert.Equal(
            (layout.Box("a1").Rect.CenterY + layout.Box("a2").Rect.CenterY) / 2,
            layout.Box("a").Rect.CenterY);
        Assert.Equal(0, (layout.Box("a1").Rect.Top + layout.Box("b").Rect.Bottom) / 2);
        Assert.Equal(11, layout.Box("a2").Rect.Top - layout.Box("a1").Rect.Bottom);
    }

    [Fact]
    public void Branches_have_their_own_colour_and_topics_can_override_it()
    {
        _doc.Root.Find("a1")!.ColorIndex = 2;

        LayoutResult layout = Layout();

        Assert.Equal(MindMapLayout.RootColor, layout.Box("root").Color);
        Assert.Equal(MindMapLayout.BranchColors[0], layout.Box("a").Color);
        Assert.Equal(MindMapLayout.BranchColors[0], layout.Box("a2").Color);
        Assert.Equal(MindMapLayout.BranchColors[1], layout.Box("b").Color);
        Assert.Equal(MindMapLayout.BranchColors[2], layout.Box("a1x").Color);
    }

    [Fact]
    public void A_collapsed_topic_hides_its_branch_and_counts_it()
    {
        _doc.Root.Find("a")!.Collapsed = true;

        LayoutResult layout = Layout();

        Assert.Equal(new[] { "root", "a", "b", "c", "c1" }, layout.Boxes.Select(box => box.Node.Id));
        Assert.Equal(3, layout.Box("a").HiddenCount);
        Assert.Equal(layout.Box("a").Rect.Right + 13, layout.Box("a").BadgeCenter.X);
        Assert.Null(layout.Find("a1"));
    }

    [Fact]
    public void Dragging_a_topic_moves_its_whole_branch_and_nothing_else()
    {
        LayoutResult before = Layout();
        MindNode topic = _doc.Root.Find("a")!;
        topic.OffsetX = 30;
        topic.OffsetY = -500;

        LayoutResult after = Layout();

        foreach (TopicBox box in after.Boxes)
        {
            bool isMoved = topic.Contains(box.Node.Id);
            RectD old = before.Box(box.Node.Id).Rect;
            Assert.Equal((old.Left + (isMoved ? 30 : 0), old.Top - (isMoved ? 500 : 0)), (box.Rect.Left, box.Rect.Top));
        }
    }

    [Fact]
    public void The_bounds_hold_every_topic_with_a_margin()
    {
        LayoutResult layout = Layout();

        Assert.Equal(layout.Boxes.Min(box => box.Rect.Left) - 64, layout.Bounds.Left);
        Assert.Equal(layout.Boxes.Min(box => box.Rect.Top) - 64, layout.Bounds.Top);
        Assert.Equal(layout.Boxes.Max(box => box.Rect.Right) + 64, layout.Bounds.Right);
        Assert.Equal(layout.Boxes.Max(box => box.Rect.Bottom) + 64, layout.Bounds.Bottom);
    }

    [Fact]
    public void An_empty_topic_still_has_room_for_a_space() =>
        Assert.Equal(10 + 28, TestMaps.Layout(new MindMapDoc("x", new MindNode())).Boxes[0].Rect.Width);
}
