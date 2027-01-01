using System;
using System.Collections.Generic;
using System.Linq;

namespace MindFlow.Model;

/// <summary>One topic and, through <see cref="Children"/>, the branch below it.</summary>
public sealed class MindNode
{
    /// <summary>Value of <see cref="ColorIndex"/> for a topic that takes its branch's colour.</summary>
    public const int AutoColor = -1;

    public MindNode(string text = "", string? id = null)
    {
        Id = id ?? Guid.NewGuid().ToString();
        Text = text;
    }

    public string Id { get; }

    public string Text { get; set; }

    public int ColorIndex { get; set; } = AutoColor;

    public bool Collapsed { get; set; }

    /// <summary>How far the user has dragged the topic away from its automatic position.</summary>
    public double OffsetX { get; set; }

    public double OffsetY { get; set; }

    /// <summary>Note shown on the line between this topic and its parent.</summary>
    public string EdgeLabel { get; set; } = "";

    public List<MindNode> Children { get; } = new List<MindNode>();

    public MindNode? Find(string id) =>
        Id == id ? this : Children.Select(child => child.Find(id)).FirstOrDefault(found => found != null);

    public MindNode? FindParent(string id) =>
        Children.Any(child => child.Id == id)
            ? this
            : Children.Select(child => child.FindParent(id)).FirstOrDefault(found => found != null);

    public bool Contains(string id) => Find(id) != null;

    public int CountNodes() => 1 + Children.Sum(child => child.CountNodes());
}
