using MindFlow.Editor;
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
}
