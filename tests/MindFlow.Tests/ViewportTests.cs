using MindFlow.Editor;
using Xunit;

namespace MindFlow.Tests;

public class ViewportTests
{
    private static readonly SizeD Screen = new SizeD(800, 600);
    private readonly Viewport _viewport = new Viewport();

    [Fact]
    public void Fit_centres_the_area_and_shows_all_of_it()
    {
        _viewport.Fit(new RectD(-1000, -100, 1600, 200), Screen);

        Assert.Equal(0.5, _viewport.Scale);
        Assert.Equal((0, 300), (_viewport.ToScreen(new PointD(-1000, 0)).X, _viewport.ToScreen(new PointD(-1000, 0)).Y));
        Assert.Equal(800, _viewport.ToScreen(new PointD(600, 0)).X);
    }

    [Fact]
    public void Fit_does_not_blow_up_a_small_map()
    {
        _viewport.Fit(new RectD(-10, -10, 20, 20), Screen);

        Assert.Equal(1.4, _viewport.Scale);
    }

    [Fact]
    public void Zooming_keeps_the_point_under_the_pointer()
    {
        var pointer = new PointD(200, 100);
        _viewport.PanBy(37, -12);
        PointD before = _viewport.ToCanvas(pointer);

        _viewport.ZoomAt(pointer, 1.7);

        Assert.Equal(before.X, _viewport.ToCanvas(pointer).X, 9);
        Assert.Equal(before.Y, _viewport.ToCanvas(pointer).Y, 9);
        Assert.Equal(1.7, _viewport.Scale);
    }

    [Fact]
    public void Zoom_has_limits()
    {
        _viewport.ZoomAt(default, 100);
        Assert.Equal(Viewport.MaxScale, _viewport.Scale);
        _viewport.ZoomAt(default, 0.0001);
        Assert.Equal(Viewport.MinScale, _viewport.Scale);
    }

    [Fact]
    public void Zooming_out_of_a_huge_fitted_map_does_not_jump()
    {
        _viewport.Fit(new RectD(0, 0, 16000, 100), Screen);
        Assert.Equal(0.05, _viewport.Scale);

        _viewport.ZoomAt(default, 0.5);
        Assert.Equal(0.05, _viewport.Scale);
        _viewport.ZoomAt(default, 2);
        Assert.Equal(0.1, _viewport.Scale);
    }

    [Theory]
    [InlineData(100, 100, 0, 0)]
    [InlineData(-50, 100, 74, 0)]
    [InlineData(790, 590, -114, -54)]
    public void Reveal_pans_no_more_than_needed(double left, double top, double panX, double panY)
    {
        _viewport.Reveal(new RectD(left, top, 100, 40), Screen, 24);

        Assert.Equal((panX, panY), (_viewport.OffsetX, _viewport.OffsetY));
    }

    [Fact]
    public void Reveal_centres_what_does_not_fit()
    {
        _viewport.Reveal(new RectD(0, 100, 1000, 40), Screen, 24);

        Assert.Equal((-100, 0), (_viewport.OffsetX, _viewport.OffsetY));
    }
}
