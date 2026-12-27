using System;
using System.Collections.Generic;
using System.Linq;
using MindFlow.Model;

namespace MindFlow.Editor;

/// <summary>Sizes text the way it will be drawn. Topics wrap, labels are cut to one line.</summary>
public interface ITextMeasurer
{
    SizeD MeasureTopic(string text, int depth);

    SizeD MeasureLabel(string text);
}

/// <summary>A visible topic with its place on the canvas.</summary>
public sealed class TopicBox
{
    public const double BadgeRadius = 10;
    private const double BadgeGap = 3;

    public TopicBox(MindNode node, TopicBox? parent, int side, uint color, SizeD size)
    {
        Node = node;
        Parent = parent;
        Depth = parent == null ? 0 : parent.Depth + 1;
        Side = side;
        Color = color;
        Rect = RectD.Around(default, size.Width, size.Height);
        HiddenCount = node.Collapsed ? node.CountNodes() - 1 : 0;
    }

    public MindNode Node { get; }

    public TopicBox? Parent { get; }

    /// <summary>0 for the central topic, 1 for its children, and so on.</summary>
    public int Depth { get; }

    /// <summary>1 for branches right of the central topic, -1 for left, 0 for the central topic.</summary>
    public int Side { get; }

    /// <summary>Colour as 0xRRGGBB.</summary>
    public uint Color { get; }

    public RectD Rect { get; set; }

    /// <summary>How many topics are folded away below this one.</summary>
    public int HiddenCount { get; }

    /// <summary>Centre of the "+N" badge of a collapsed topic.</summary>
    public PointD BadgeCenter => new PointD(
        Side < 0 ? Rect.Left - BadgeRadius - BadgeGap : Rect.Right + BadgeRadius + BadgeGap,
        Rect.CenterY);
}

public sealed class LayoutResult
{
    private readonly Dictionary<string, TopicBox> _byId;

    public LayoutResult(IReadOnlyList<TopicBox> boxes, RectD bounds)
    {
        Boxes = boxes;
        Bounds = bounds;
        _byId = boxes.ToDictionary(box => box.Node.Id);
    }

    /// <summary>In drawing order: every topic comes after its parent.</summary>
    public IReadOnlyList<TopicBox> Boxes { get; }

    /// <summary>The area taken up by all topics, with some margin.</summary>
    public RectD Bounds { get; }

    public TopicBox? Find(string? id) => id != null && _byId.TryGetValue(id, out TopicBox? box) ? box : null;
}

/// <summary>
/// Places topics as MindFlow for Android does: the central topic at the origin, the first half of its
/// branches to the right and the rest to the left. One unit is one device-independent pixel.
/// </summary>
public sealed class MindMapLayout
{
    public const uint RootColor = 0x364FC7;
    public const double MaxTextWidth = 190;

    private const double HorizontalGap = 48;
    private const double VerticalGap = 11;
    private const double PaddingX = 14;
    private const double PaddingY = 9;
    private const double BoundsPadding = 64;

    private readonly ITextMeasurer _text;
    private readonly List<TopicBox> _boxes = new List<TopicBox>();
    private readonly Dictionary<TopicBox, List<TopicBox>> _children = new Dictionary<TopicBox, List<TopicBox>>();
    private readonly Dictionary<TopicBox, double> _branchHeights = new Dictionary<TopicBox, double>();

    public MindMapLayout(ITextMeasurer text) => _text = text;

    public static IReadOnlyList<uint> BranchColors { get; } = new uint[]
    {
        0x4C6EF5, 0x12B886, 0xFA5252, 0xFF922B, 0x7048E8, 0x0CA678, 0xE64980, 0x1098AD,
    };

    public LayoutResult Compute(MindNode root)
    {
        _boxes.Clear();
        _children.Clear();
        _branchHeights.Clear();

        TopicBox rootBox = Build(root, null, 0, RootColor);
        PlaceChildren(rootBox, _children[rootBox].Where(box => box.Side > 0).ToList());
        PlaceChildren(rootBox, _children[rootBox].Where(box => box.Side < 0).ToList());

        RectD bounds = _boxes.Aggregate(rootBox.Rect, (area, box) => area.Union(box.Rect));
        return new LayoutResult(_boxes.ToList(), bounds.Inflate(BoundsPadding));
    }

    private static uint BranchColor(int index) => BranchColors[index % BranchColors.Count];

    private TopicBox Build(MindNode node, TopicBox? parent, int side, uint inheritedColor)
    {
        SizeD text = _text.MeasureTopic(node.Text.Length == 0 ? " " : node.Text, parent == null ? 0 : parent.Depth + 1);
        var size = new SizeD(text.Width + 2 * PaddingX, text.Height + 2 * PaddingY);
        uint color = node.ColorIndex >= 0 ? BranchColor(node.ColorIndex) : inheritedColor;
        var box = new TopicBox(node, parent, side, color, size);
        _boxes.Add(box);

        var children = new List<TopicBox>();
        _children[box] = children;
        if (node.Collapsed) return box;

        int rightCount = (node.Children.Count + 1) / 2;
        for (int i = 0; i < node.Children.Count; i++)
        {
            children.Add(parent == null
                ? Build(node.Children[i], box, i < rightCount ? 1 : -1, BranchColor(i))
                : Build(node.Children[i], box, side, color));
        }

        return box;
    }

    /// <summary>Stacks the children beside their parent, centred on it, then shifts each by its own offset.</summary>
    private void PlaceChildren(TopicBox parent, List<TopicBox> children)
    {
        double y = parent.Rect.CenterY - StackHeight(children) / 2;
        foreach (TopicBox child in children)
        {
            double branchHeight = BranchHeight(child);
            double width = child.Rect.Width, height = child.Rect.Height;
            double left = child.Side > 0
                ? parent.Rect.Right + HorizontalGap
                : parent.Rect.Left - HorizontalGap - width;
            child.Rect = new RectD(left, y + (branchHeight - height) / 2, width, height)
                .Offset(child.Node.OffsetX, child.Node.OffsetY);
            PlaceChildren(child, _children[child]);
            y += branchHeight + VerticalGap;
        }
    }

    private double BranchHeight(TopicBox box)
    {
        if (!_branchHeights.TryGetValue(box, out double height))
        {
            height = Math.Max(box.Rect.Height, StackHeight(_children[box]));
            _branchHeights[box] = height;
        }

        return height;
    }

    private double StackHeight(List<TopicBox> boxes) =>
        boxes.Count == 0 ? 0 : boxes.Sum(BranchHeight) + VerticalGap * (boxes.Count - 1);
}
