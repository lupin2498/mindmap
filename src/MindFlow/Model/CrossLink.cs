using System;

namespace MindFlow.Model;

/// <summary>A dashed arrow between two topics that are not parent and child.</summary>
public sealed class CrossLink
{
    public CrossLink(string fromId, string toId, string label = "", string? id = null)
    {
        Id = id ?? Guid.NewGuid().ToString();
        FromId = fromId;
        ToId = toId;
        Label = label;
    }

    public string Id { get; }

    public string FromId { get; }

    public string ToId { get; }

    public string Label { get; set; }

    /// <summary>Whether the link joins the two topics, in either direction.</summary>
    public bool Connects(string a, string b) =>
        (FromId == a && ToId == b) || (FromId == b && ToId == a);
}
