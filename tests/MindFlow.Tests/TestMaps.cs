using System.Collections.Generic;
using MindFlow.Editor;
using MindFlow.Model;

namespace MindFlow.Tests;

internal static class TestMaps
{
    /// <summary>
    /// root
    /// ├─ a ─┬─ a1 ── a1x
    /// │     └─ a2
    /// ├─ b
    /// └─ c ─── c1
    /// Laid out with a and b on the right, c on the left. Ids equal texts. One link, "ab", from a2 to b.
    /// </summary>
    public static MindMapDoc Sample()
    {
        MindNode root = Topic("root", Topic("a", Topic("a1", Topic("a1x")), Topic("a2")), Topic("b"), Topic("c", Topic("c1")));
        var links = new List<CrossLink> { new CrossLink("a2", "b", "", "ab") };
        return new MindMapDoc("Sample", root, links, "sample-id", 1);
    }

    public static MindNode Topic(string id, params MindNode[] children)
    {
        var topic = new MindNode(id, id);
        topic.Children.AddRange(children);
        return topic;
    }

    public static LayoutResult Layout(MindMapDoc doc) => new MindMapLayout(new FixedMeasurer()).Compute(doc.Root);

    public static TopicBox Box(this LayoutResult layout, string id) => Xunit.Assert.IsType<TopicBox>(layout.Find(id));

    /// <summary>10 wide per character and 20 high, so expected positions can be worked out by hand.</summary>
    internal sealed class FixedMeasurer : ITextMeasurer
    {
        public SizeD MeasureTopic(string text, int depth) => new SizeD(10 * text.Length, 20);

        public SizeD MeasureLabel(string text) => new SizeD(6 * text.Length, 10);
    }
}
