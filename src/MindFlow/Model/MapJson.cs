using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.Serialization;
using System.Runtime.Serialization.Json;
using System.Text;

namespace MindFlow.Model;

/// <summary>
/// Reads and writes maps in the same JSON format as MindFlow for Android, so a map file from one
/// app opens in the other.
/// </summary>
public static class MapJson
{
    private static readonly DataContractJsonSerializer Serializer = new DataContractJsonSerializer(typeof(MapDto));

    public static string ToJson(MindMapDoc doc)
    {
        MapDto dto = ToDto(doc.Root, doc.Links);
        dto.Id = doc.Id;
        dto.Title = doc.Title;
        dto.UpdatedAt = doc.UpdatedAt;
        return Write(dto);
    }

    /// <exception cref="FormatException">The text is not a MindFlow map.</exception>
    public static MindMapDoc FromJson(string json)
    {
        MapDto dto = Read(json);
        MindNode root = ToNode(Required(dto.Root, "root"));
        return new MindMapDoc(
            Required(dto.Title, "title"),
            root,
            ToLinks(dto.Links, root),
            Required(dto.Id, "id"),
            dto.UpdatedAt ?? DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    }

    /// <summary>The topics and links only: what undo and redo have to bring back.</summary>
    public static string SnapshotToJson(MindMapDoc doc) => Write(ToDto(doc.Root, doc.Links));

    /// <summary>A copy of <paramref name="doc"/> with its topics and links replaced by the snapshot's.</summary>
    public static MindMapDoc WithSnapshot(MindMapDoc doc, string snapshot)
    {
        MapDto dto = Read(snapshot);
        MindNode root = ToNode(Required(dto.Root, "root"));
        return new MindMapDoc(doc.Title, root, ToLinks(dto.Links, root), doc.Id, doc.UpdatedAt);
    }

    private static string Write(MapDto dto)
    {
        using var stream = new MemoryStream();
        Serializer.WriteObject(stream, dto);
        return Encoding.UTF8.GetString(stream.ToArray());
    }

    private static MapDto Read(string json)
    {
        try
        {
            using var stream = new MemoryStream(Encoding.UTF8.GetBytes(json));
            return Required((MapDto?)Serializer.ReadObject(stream), "map");
        }
        catch (Exception e) when (e is not FormatException)
        {
            // The serializer reports malformed input through several unrelated exception types.
            throw new FormatException("Not a MindFlow map.", e);
        }
    }

    private static T Required<T>(T? value, string name) where T : class =>
        value ?? throw new FormatException($"Not a MindFlow map: \"{name}\" is missing.");

    private static MapDto ToDto(MindNode root, IEnumerable<CrossLink> links) => new MapDto
    {
        Root = ToDto(root),
        Links = links
            .Select(link => new LinkDto
            {
                Id = link.Id,
                FromId = link.FromId,
                ToId = link.ToId,
                Label = NullIfEmpty(link.Label),
            })
            .ToList(),
    };

    private static NodeDto ToDto(MindNode node) => new NodeDto
    {
        Id = node.Id,
        Text = node.Text,
        ColorIndex = node.ColorIndex,
        Collapsed = node.Collapsed,
        OffsetX = node.OffsetX,
        OffsetY = node.OffsetY,
        Children = node.Children.Select(ToDto).ToList(),
        EdgeLabel = NullIfEmpty(node.EdgeLabel),
    };

    private static MindNode ToNode(NodeDto dto)
    {
        var node = new MindNode(dto.Text ?? "", Required(dto.Id, "id"))
        {
            ColorIndex = dto.ColorIndex ?? MindNode.AutoColor,
            Collapsed = dto.Collapsed ?? false,
            OffsetX = dto.OffsetX ?? 0,
            OffsetY = dto.OffsetY ?? 0,
            EdgeLabel = dto.EdgeLabel ?? "",
        };
        node.Children.AddRange((dto.Children ?? new List<NodeDto>()).Select(ToNode));
        return node;
    }

    /// <summary>Drops links whose ends are missing, identical or not in the map.</summary>
    private static List<CrossLink> ToLinks(List<LinkDto>? links, MindNode root) =>
        (links ?? new List<LinkDto>())
            .Where(link => link.FromId != link.ToId
                && link.FromId != null && root.Contains(link.FromId)
                && link.ToId != null && root.Contains(link.ToId))
            .Select(link => new CrossLink(link.FromId!, link.ToId!, link.Label ?? "", NullIfEmpty(link.Id)))
            .ToList();

    private static string? NullIfEmpty(string? text) => string.IsNullOrEmpty(text) ? null : text;

    [DataContract]
    private sealed class MapDto
    {
        [DataMember(Name = "id", Order = 0, EmitDefaultValue = false)] public string? Id;
        [DataMember(Name = "title", Order = 1, EmitDefaultValue = false)] public string? Title;
        [DataMember(Name = "updatedAt", Order = 2, EmitDefaultValue = false)] public long? UpdatedAt;
        [DataMember(Name = "root", Order = 3)] public NodeDto? Root;
        [DataMember(Name = "links", Order = 4)] public List<LinkDto>? Links;
    }

    [DataContract]
    private sealed class NodeDto
    {
        [DataMember(Name = "id", Order = 0)] public string? Id;
        [DataMember(Name = "text", Order = 1)] public string? Text;
        [DataMember(Name = "colorIndex", Order = 2)] public int? ColorIndex;
        [DataMember(Name = "collapsed", Order = 3)] public bool? Collapsed;
        [DataMember(Name = "offsetX", Order = 4)] public double? OffsetX;
        [DataMember(Name = "offsetY", Order = 5)] public double? OffsetY;
        [DataMember(Name = "children", Order = 6)] public List<NodeDto>? Children;
        [DataMember(Name = "edgeLabel", Order = 7, EmitDefaultValue = false)] public string? EdgeLabel;
    }

    [DataContract]
    private sealed class LinkDto
    {
        [DataMember(Name = "id", Order = 0)] public string? Id;
        [DataMember(Name = "fromId", Order = 1)] public string? FromId;
        [DataMember(Name = "toId", Order = 2)] public string? ToId;
        [DataMember(Name = "label", Order = 3, EmitDefaultValue = false)] public string? Label;
    }
}
