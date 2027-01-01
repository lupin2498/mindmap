using System;
using System.Linq;
using MindFlow.Editor;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public class MapEditorTests
{
    private readonly MapEditor _editor = new MapEditor(TestMaps.Sample());
    private int _changes;

    public MapEditorTests() => _editor.Changed += () => _changes++;

    private MindNode Topic(string id) => Assert.IsType<MindNode>(_editor.Doc.Root.Find(id));

    private string[] ChildrenOf(string id) => Topic(id).Children.Select(child => child.Text).ToArray();

    [Fact]
    public void Adds_a_child_at_the_end_and_unfolds_the_parent()
    {
        _editor.ToggleCollapsed("a");
        MindNode added = _editor.AddChild("a", "new");

        Assert.Equal(new[] { "a1", "a2", "new" }, ChildrenOf("a"));
        Assert.Same(added, Topic(added.Id));
        Assert.False(Topic("a").Collapsed);
    }

    [Fact]
    public void Adds_a_sibling_right_after_the_topic()
    {
        _editor.AddSibling("a1", "new");

        Assert.Equal(new[] { "a1", "new", "a2" }, ChildrenOf("a"));
    }

    [Fact]
    public void The_central_topic_gets_a_child_instead_of_a_sibling()
    {
        _editor.AddSibling("root", "new");

        Assert.Equal(new[] { "a", "b", "c", "new" }, ChildrenOf("root"));
    }

    [Fact]
    public void Undo_and_redo_walk_through_the_edits()
    {
        _editor.SetText("a", "first");
        _editor.SetText("a", "second");
        Assert.Equal((true, false), (_editor.CanUndo, _editor.CanRedo));

        _editor.Undo();
        Assert.Equal("first", Topic("a").Text);
        _editor.Undo();
        Assert.Equal("a", Topic("a").Text);
        Assert.Equal((false, true), (_editor.CanUndo, _editor.CanRedo));

        _editor.Redo();
        _editor.Redo();
        Assert.Equal("second", Topic("a").Text);
        Assert.Equal((true, false), (_editor.CanUndo, _editor.CanRedo));
        Assert.Equal(6, _changes);
    }

    [Fact]
    public void A_new_edit_forgets_what_could_be_redone()
    {
        _editor.SetText("a", "first");
        _editor.Undo();
        _editor.SetText("a", "other");

        Assert.False(_editor.CanRedo);
        _editor.Redo();
        Assert.Equal("other", Topic("a").Text);
    }

    [Fact]
    public void Remembers_the_last_50_edits()
    {
        for (int i = 1; i <= 60; i++) _editor.SetText("a", "text " + i);
        while (_editor.CanUndo) _editor.Undo();

        Assert.Equal("text 10", Topic("a").Text);
    }

    [Fact]
    public void Deletes_a_branch_with_the_links_into_it()
    {
        Assert.Equal("root", _editor.DeleteTopic("a"));
        Assert.Equal(new[] { "b", "c" }, ChildrenOf("root"));
        Assert.Empty(_editor.Doc.Links);

        _editor.Undo();
        Assert.Equal(new[] { "a1", "a2" }, ChildrenOf("a"));
        Assert.Single(_editor.Doc.Links);
    }

    [Fact]
    public void Never_deletes_the_central_topic()
    {
        Assert.Null(_editor.DeleteTopic("root"));
        Assert.Equal(0, _changes);
    }

    [Fact]
    public void Moves_a_branch_under_another_topic()
    {
        _editor.MoveBy("a", 5, 6);
        _editor.ToggleCollapsed("c");
        _editor.Reparent("a", "c");

        Assert.Equal(new[] { "b", "c" }, ChildrenOf("root"));
        Assert.Equal(new[] { "c1", "a" }, ChildrenOf("c"));
        Assert.False(Topic("c").Collapsed);
        Assert.Equal((0, 0), (Topic("a").OffsetX, Topic("a").OffsetY));
        Assert.Single(_editor.Doc.Links);
    }

    [Theory]
    [InlineData("a", "a")]
    [InlineData("a", "a1x")]
    [InlineData("root", "a")]
    [InlineData("a", "gone")]
    public void Refuses_moves_that_would_break_the_tree(string topic, string newParent)
    {
        _editor.Reparent(topic, newParent);

        Assert.Equal(8, _editor.Doc.Root.CountNodes());
        Assert.Equal(0, _changes);
    }

    [Fact]
    public void Connects_two_topics_once()
    {
        CrossLink link = Assert.IsType<CrossLink>(_editor.Connect("a1", "c1"));

        Assert.Equal(("a1", "c1"), (link.FromId, link.ToId));
        Assert.Null(_editor.Connect("a1", "c1"));
        Assert.Null(_editor.Connect("c1", "a1"));
        Assert.Equal(2, _editor.Doc.Links.Count);
    }

    [Theory]
    [InlineData("a", "a")]
    [InlineData("a", "a1")]
    [InlineData("a1", "a")]
    [InlineData("b", "a2")]
    public void Does_not_connect_topics_that_are_joined_already(string from, string to)
    {
        Assert.Null(_editor.Connect(from, to));
        Assert.Equal(0, _changes);
    }

    [Fact]
    public void Labels_lines_and_deletes_links()
    {
        _editor.SetEdgeLabel("a", "because");
        _editor.SetLinkLabel("ab", "see also");
        Assert.Equal("because", Topic("a").EdgeLabel);
        Assert.Equal("see also", _editor.Doc.Links[0].Label);

        _editor.DeleteLink("ab");
        Assert.Empty(_editor.Doc.Links);
        _editor.Undo();
        Assert.Equal("see also", _editor.Doc.Links[0].Label);
    }

    [Fact]
    public void Auto_arrange_clears_every_drag()
    {
        _editor.MoveBy("a", 10, 20);
        _editor.MoveBy("a", 1, 2);
        _editor.MoveBy("c1", 3, 4);
        Assert.Equal((11, 22), (Topic("a").OffsetX, Topic("a").OffsetY));

        _editor.AutoArrange();

        Assert.Equal((0, 0), (Topic("a").OffsetX, Topic("a").OffsetY));
        Assert.Equal((0, 0), (Topic("c1").OffsetX, Topic("c1").OffsetY));
    }

    public static TheoryData<Action<MapEditor>> EditsWithoutEffect { get; } = new TheoryData<Action<MapEditor>>
    {
        editor => editor.SetText("a", "a"),
        editor => editor.SetText("gone", "x"),
        editor => editor.SetColor("a", MindNode.AutoColor),
        editor => editor.SetEdgeLabel("a", ""),
        editor => editor.SetLinkLabel("ab", ""),
        editor => editor.SetLinkLabel("gone", "x"),
        editor => editor.ToggleCollapsed("b"),
        editor => editor.AutoArrange(),
        editor => editor.DeleteLink("gone"),
        editor => editor.DeleteTopic("gone"),
        editor => editor.Undo(),
        editor => editor.Redo(),
    };

    [Theory]
    [MemberData(nameof(EditsWithoutEffect), DisableDiscoveryEnumeration = true)]
    public void An_edit_without_effect_is_not_an_undo_step(Action<MapEditor> edit)
    {
        edit(_editor);

        Assert.Equal(0, _changes);
        Assert.False(_editor.CanUndo);
    }
}
