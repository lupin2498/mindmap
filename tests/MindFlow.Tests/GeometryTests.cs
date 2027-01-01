using MindFlow.Editor;
using Xunit;

namespace MindFlow.Tests;

public class GeometryTests
{
    private static readonly RectD Center = RectD.Around(new PointD(0, 0), 100, 40);

    [Theory]
    [InlineData(200, 50, 150)]
    [InlineData(-200, -50, -150)]
    public void A_line_leaves_the_parent_towards_the_child(double childX, double startX, double endX)
    {
        EdgeCurve curve = EdgeCurve.Between(Center, RectD.Around(new PointD(childX, 80), 100, 40));

        Assert.Equal((startX, 0), (curve.Start.X, curve.Start.Y));
        Assert.Equal((endX, 80), (curve.End.X, curve.End.Y));
        Assert.Equal((curve.Middle.X, curve.Middle.Y), (curve.At(0.5).X, curve.At(0.5).Y));
        Assert.Equal((curve.End.X, curve.End.Y), (curve.At(1).X, curve.At(1).Y));
    }

    [Theory]
    [InlineData(200, 0, 50, 0)]
    [InlineData(0, -90, 0, -20)]
    [InlineData(100, 40, 50, 20)]
    [InlineData(0, 0, 0, 0)]
    public void A_link_ends_on_the_border_facing_the_other_topic(double x, double y, double anchorX, double anchorY)
    {
        PointD anchor = LinkCurve.AnchorToward(Center, new PointD(x, y));

        Assert.Equal((anchorX, anchorY), (anchor.X, anchor.Y));
    }

    [Fact]
    public void A_link_bows_out_a_little()
    {
        LinkCurve curve = Assert.NotNull(LinkCurve.Between(Center, RectD.Around(new PointD(200, 0), 100, 40)));

        Assert.Equal((50, 0, 150, 0), (curve.Start.X, curve.Start.Y, curve.End.X, curve.End.Y));
        Assert.Equal((100, 18), (curve.Control.X, curve.Control.Y));
    }

    [Fact]
    public void Topics_on_top_of_each_other_have_no_link_line() => Assert.Null(LinkCurve.Between(Center, Center));

    [Fact]
    public void Measures_the_distance_to_a_segment()
    {
        PointD a = new PointD(0, 0), b = new PointD(10, 0);

        Assert.Equal(3, new PointD(5, 3).DistanceToSegment(a, b));
        Assert.Equal(5, new PointD(13, 4).DistanceToSegment(a, b));
        Assert.Equal(5, new PointD(3, 4).DistanceToSegment(a, a));
    }
}
