using System;
using System.Collections.Generic;

namespace MindFlow.Model;

public sealed class MindMapDoc
{
    public MindMapDoc(string title, MindNode root, List<CrossLink>? links = null, string? id = null, long updatedAt = 0)
    {
        Id = id ?? Guid.NewGuid().ToString();
        Title = title;
        Root = root;
        Links = links ?? new List<CrossLink>();
        UpdatedAt = updatedAt;
    }

    public string Id { get; }

    public string Title { get; set; }

    /// <summary>Time of the last save, in milliseconds since 1970 (UTC).</summary>
    public long UpdatedAt { get; set; }

    public MindNode Root { get; }

    public List<CrossLink> Links { get; }
}
