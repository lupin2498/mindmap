using System;
using System.Linq;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public class MapJsonTests
{
    // As written by org.json on Android: escaped slashes, whole numbers without a decimal point.
    private const string AndroidMap =
        "{\"id\":\"7f9c0a52-55f5-4be4-8b0e-4f1f0f2b7d11\",\"title\":\"K\u1ebf ho\u1ea1ch 2025\\/2026\",\"updatedAt\":1767225600123,"
        + "\"root\":{\"id\":\"r\",\"text\":\"Ch\u1ee7 \u0111\u1ec1 trung t\u00e2m\",\"colorIndex\":-1,\"collapsed\":false,\"offsetX\":0,\"offsetY\":0,\"children\":["
        + "{\"id\":\"n1\",\"text\":\"D\u00f2ng 1\\nD\u00f2ng \\\"2\\\"\",\"colorIndex\":3,\"collapsed\":true,\"offsetX\":-12.5,\"offsetY\":40.25,\"children\":["
        + "{\"id\":\"n2\",\"text\":\"\",\"colorIndex\":-1,\"collapsed\":false,\"offsetX\":0,\"offsetY\":0,\"children\":[]}],\"edgeLabel\":\"v\u00ec sao\"},"
        + "{\"id\":\"n3\",\"text\":\"\ud83d\ude80\",\"colorIndex\":-1,\"collapsed\":false,\"offsetX\":0,\"offsetY\":0,\"children\":[]}]},"
        + "\"links\":[{\"id\":\"l1\",\"fromId\":\"n1\",\"toId\":\"n3\",\"label\":\"li\u00ean quan\"},{\"id\":\"l2\",\"fromId\":\"n2\",\"toId\":\"n3\"}]}";

    [Fact]
    public void Reads_a_map_from_the_Android_app()
    {
        MindMapDoc doc = MapJson.FromJson(AndroidMap);

        Assert.Equal("7f9c0a52-55f5-4be4-8b0e-4f1f0f2b7d11", doc.Id);
        Assert.Equal("Kế hoạch 2025/2026", doc.Title);
        Assert.Equal(1767225600123, doc.UpdatedAt);
        Assert.Equal("Chủ đề trung tâm", doc.Root.Text);
        Assert.Equal(MindNode.AutoColor, doc.Root.ColorIndex);

        MindNode topic = doc.Root.Children[0];
        Assert.Equal("Dòng 1\nDòng \"2\"", topic.Text);
        Assert.Equal(3, topic.ColorIndex);
        Assert.True(topic.Collapsed);
        Assert.Equal(-12.5, topic.OffsetX);
        Assert.Equal(40.25, topic.OffsetY);
        Assert.Equal("vì sao", topic.EdgeLabel);
        Assert.Equal("", Assert.Single(topic.Children).Text);
        Assert.Equal("🚀", doc.Root.Children[1].Text);

        Assert.Equal(new[] { "l1", "l2" }, doc.Links.Select(link => link.Id));
        Assert.Equal(new[] { "liên quan", "" }, doc.Links.Select(link => link.Label));
    }

    [Fact]
    public void Writes_what_it_reads()
    {
        string json = MapJson.ToJson(MapJson.FromJson(AndroidMap));

        Assert.Equal(json, MapJson.ToJson(MapJson.FromJson(json)));
        Assert.Contains("\"updatedAt\":1767225600123", json);
        Assert.Contains("\"offsetX\":-12.5", json);
        Assert.Contains("\"label\":\"liên quan\"", json);
    }

    [Fact]
    public void Keeps_every_character()
    {
        // Pasted text can hold anything. A map that could be saved but not opened again would be lost.
        string text = string.Concat(Enumerable.Range(0, 0x10000).Where(c => c is < 0xD800 or > 0xDFFF).Select(c => (char)c));
        var doc = new MindMapDoc(text, new MindNode(text) { EdgeLabel = text });

        MindMapDoc copy = MapJson.FromJson(MapJson.ToJson(doc));

        Assert.Equal(text, copy.Title);
        Assert.Equal(text, copy.Root.Text);
        Assert.Equal(text, copy.Root.EdgeLabel);
    }

    [Theory]
    [InlineData("\ud83d")]
    [InlineData("a\ude80b")]
    [InlineData("\ude80\ud83d")]
    public void Half_an_emoji_does_not_make_a_map_unreadable(string text)
    {
        MindMapDoc copy = MapJson.FromJson(MapJson.ToJson(new MindMapDoc("T", new MindNode(text))));

        Assert.Equal(text.Length, copy.Root.Text.Length);
    }

    [Fact]
    public void Leaves_out_empty_labels_as_the_Android_app_does()
    {
        string json = MapJson.ToJson(TestMaps.Sample());

        Assert.DoesNotContain("abel", json);
        Assert.Contains("\"children\":[]", json);
        Assert.Contains("\"links\":[{\"id\":\"ab\",\"fromId\":\"a2\",\"toId\":\"b\"}]", json);
    }

    [Fact]
    public void Fills_in_missing_optional_values()
    {
        MindMapDoc doc = MapJson.FromJson("{\"title\":\"T\",\"root\":{\"id\":\"r\"},\"id\":\"x\"}");

        Assert.Equal("", doc.Root.Text);
        Assert.Equal(MindNode.AutoColor, doc.Root.ColorIndex);
        Assert.Empty(doc.Root.Children);
        Assert.Empty(doc.Links);
        Assert.InRange(DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() - doc.UpdatedAt, 0, 60_000);
    }

    [Theory]
    [InlineData("r", "r")]
    [InlineData("r", "gone")]
    [InlineData("gone", "r")]
    public void Drops_links_that_join_nothing(string from, string to)
    {
        MindMapDoc doc = MapJson.FromJson(
            "{\"id\":\"x\",\"title\":\"T\",\"root\":{\"id\":\"r\",\"children\":[{\"id\":\"n\"}]},"
            + $"\"links\":[{{\"id\":\"l\",\"fromId\":\"{from}\",\"toId\":\"{to}\"}},{{\"fromId\":\"r\"}}]}}");

        Assert.Empty(doc.Links);
    }

    [Theory]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("[]")]
    [InlineData("{}")]
    [InlineData("hello")]
    [InlineData("{\"id\":\"x\",\"title\":\"T\"}")]
    [InlineData("{\"id\":\"x\",\"title\":\"T\",\"root\":{\"text\":\"no id\"}}")]
    [InlineData("{\"id\":\"x\",\"title\":\"T\",\"root\":{\"id\":\"r\",\"te")]
    public void Rejects_anything_else(string json) =>
        Assert.Throws<FormatException>(() => MapJson.FromJson(json));

    [Fact]
    public void A_snapshot_brings_back_topics_and_links_but_not_the_title()
    {
        MindMapDoc doc = TestMaps.Sample();
        string snapshot = MapJson.SnapshotToJson(doc);
        doc.Title = "Renamed";
        doc.Root.Children.Clear();
        doc.Links.Clear();

        MindMapDoc restored = MapJson.WithSnapshot(doc, snapshot);

        Assert.Equal("Renamed", restored.Title);
        Assert.Equal(doc.Id, restored.Id);
        Assert.Equal(8, restored.Root.CountNodes());
        Assert.Equal("ab", Assert.Single(restored.Links).Id);
    }
}
