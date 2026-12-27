using System;
using System.Linq;
using MindFlow.Model;

namespace MindFlow.Editor;

/// <summary>All edits to an open map. Each one is a single undo step and raises <see cref="Changed"/>.</summary>
public sealed class MapEditor
{
    private readonly UndoManager _history = new UndoManager();

    public MapEditor(MindMapDoc doc) => Doc = doc;

    /// <summary>Raised after every edit, undo and redo.</summary>
    public event Action? Changed;

    /// <summary>The map as it is now. Undo and redo replace the whole object.</summary>
    public MindMapDoc Doc { get; private set; }

    public bool CanUndo => _history.CanUndo;

    public bool CanRedo => _history.CanRedo;

    public MindNode AddChild(string parentId, string text)
    {
        var child = new MindNode(text);
        EditTopic(parentId, parent =>
        {
            parent.Collapsed = false;
            parent.Children.Add(child);
        });
        return child;
    }

    /// <summary>Adds a topic right after the given one; the central topic gets a child instead.</summary>
    public MindNode AddSibling(string topicId, string text)
    {
        MindNode? parent = Doc.Root.FindParent(topicId);
        if (parent == null) return AddChild(Doc.Root.Id, text);

        var sibling = new MindNode(text);
        Edit(() => parent.Children.Insert(parent.Children.FindIndex(child => child.Id == topicId) + 1, sibling));
        return sibling;
    }

    public void SetText(string topicId, string text)
    {
        if (Doc.Root.Find(topicId)?.Text != text) EditTopic(topicId, topic => topic.Text = text);
    }

    public void SetColor(string topicId, int colorIndex)
    {
        if (Doc.Root.Find(topicId)?.ColorIndex != colorIndex)
        {
            EditTopic(topicId, topic => topic.ColorIndex = colorIndex);
        }
    }

    public void SetEdgeLabel(string topicId, string label)
    {
        if (Doc.Root.Find(topicId)?.EdgeLabel != label) EditTopic(topicId, topic => topic.EdgeLabel = label);
    }

    public void SetLinkLabel(string linkId, string label)
    {
        CrossLink? link = Doc.Links.Find(candidate => candidate.Id == linkId);
        if (link != null && link.Label != label) Edit(() => link.Label = label);
    }

    public void ToggleCollapsed(string topicId)
    {
        if (Doc.Root.Find(topicId) is { Children.Count: > 0 })
        {
            EditTopic(topicId, topic => topic.Collapsed = !topic.Collapsed);
        }
    }

    public void MoveBy(string topicId, double dx, double dy) => EditTopic(topicId, topic =>
    {
        topic.OffsetX += dx;
        topic.OffsetY += dy;
    });

    /// <summary>Moves a branch under another topic. Ignored if that topic is inside the branch itself.</summary>
    public void Reparent(string topicId, string newParentId)
    {
        MindNode? topic = Doc.Root.Find(topicId);
        MindNode? oldParent = Doc.Root.FindParent(topicId);
        MindNode? newParent = Doc.Root.Find(newParentId);
        if (topic == null || oldParent == null || newParent == null || topic.Contains(newParentId)) return;

        Edit(() =>
        {
            oldParent.Children.Remove(topic);
            newParent.Children.Add(topic);
            newParent.Collapsed = false;
            topic.OffsetX = 0;
            topic.OffsetY = 0;
        });
    }

    /// <summary>Puts every dragged topic back in its automatic position.</summary>
    public void AutoArrange()
    {
        if (HasOffset(Doc.Root)) Edit(() => ClearOffsets(Doc.Root));
    }

    /// <summary>Deletes a topic with everything below it. The central topic stays.</summary>
    /// <returns>The id of the parent, or null if nothing was deleted.</returns>
    public string? DeleteTopic(string topicId)
    {
        MindNode? parent = Doc.Root.FindParent(topicId);
        if (parent == null) return null;
        Edit(() => parent.Children.RemoveAll(child => child.Id == topicId));
        return parent.Id;
    }

    public void DeleteLink(string linkId)
    {
        if (Doc.Links.Exists(link => link.Id == linkId)) Edit(() => Doc.Links.RemoveAll(link => link.Id == linkId));
    }

    /// <returns>The new link, or null if the two topics are already joined by a link or as parent and child.</returns>
    public CrossLink? Connect(string fromId, string toId)
    {
        bool joined = fromId == toId
            || Doc.Links.Exists(link => link.Connects(fromId, toId))
            || Doc.Root.FindParent(fromId)?.Id == toId
            || Doc.Root.FindParent(toId)?.Id == fromId;
        if (joined) return null;

        var link = new CrossLink(fromId, toId);
        Edit(() => Doc.Links.Add(link));
        return link;
    }

    public void Undo() => Restore(_history.Undo(MapJson.SnapshotToJson(Doc)));

    public void Redo() => Restore(_history.Redo(MapJson.SnapshotToJson(Doc)));

    private static bool HasOffset(MindNode node) =>
        node.OffsetX != 0 || node.OffsetY != 0 || node.Children.Any(HasOffset);

    private static void ClearOffsets(MindNode node)
    {
        node.OffsetX = 0;
        node.OffsetY = 0;
        node.Children.ForEach(ClearOffsets);
    }

    private void EditTopic(string topicId, Action<MindNode> change)
    {
        MindNode? topic = Doc.Root.Find(topicId);
        if (topic != null) Edit(() => change(topic));
    }

    private void Edit(Action change)
    {
        _history.Push(MapJson.SnapshotToJson(Doc));
        change();
        Doc.Links.RemoveAll(link => !Doc.Root.Contains(link.FromId) || !Doc.Root.Contains(link.ToId));
        Changed?.Invoke();
    }

    private void Restore(string? snapshot)
    {
        if (snapshot == null) return;
        Doc = MapJson.WithSnapshot(Doc, snapshot);
        Changed?.Invoke();
    }
}
