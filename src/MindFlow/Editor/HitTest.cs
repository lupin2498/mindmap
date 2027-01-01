using System.Collections.Generic;
using System.Linq;
using MindFlow.Model;

namespace MindFlow.Editor;

/// <summary>Finds what is under a point of the canvas. Topmost items win.</summary>
public static class HitTest
{
    private const double BadgeReach = TopicBox.BadgeRadius * 1.6;
    private const double DropMargin = 10;
    private const double LabelPaddingX = 7;
    private const double LabelPaddingY = 3.5;
    private const int CurveSegments = 24;

    public static TopicBox? Badge(LayoutResult layout, PointD p) =>
        layout.Boxes.LastOrDefault(box => box.HiddenCount > 0 && box.BadgeCenter.DistanceTo(p) <= BadgeReach);

    public static TopicBox? Topic(LayoutResult layout, PointD p) =>
        layout.Boxes.LastOrDefault(box => box.Rect.Contains(p));

    /// <param name="tolerance">How far from the line still counts, in canvas units.</param>
    public static CrossLink? Link(
        LayoutResult layout, IEnumerable<CrossLink> links, ITextMeasurer text, PointD p, double tolerance) =>
        links.LastOrDefault(link =>
            LinkCurveOf(layout, link) is { } curve
            && ((link.Label.Length > 0 && LabelChip(curve.Middle, link.Label, text).Contains(p))
                || IsNear(p, curve.At, 0, 1, tolerance)));

    /// <summary>The child end of a parent-child line. Only the line's middle part counts, away from the topics.</summary>
    /// <param name="tolerance">How far from the line still counts, in canvas units.</param>
    public static TopicBox? Edge(LayoutResult layout, ITextMeasurer text, PointD p, double tolerance) =>
        layout.Boxes.LastOrDefault(box => IsOnEdgeLabel(box, text, p))
        ?? layout.Boxes.LastOrDefault(box =>
            box.Parent != null && IsNear(p, EdgeCurve.Between(box.Parent.Rect, box.Rect).At, 0.3, 0.7, tolerance));

    /// <summary>The topic that would adopt <paramref name="dragged"/> if it were dropped at the point.</summary>
    public static TopicBox? DropTarget(LayoutResult layout, TopicBox dragged, PointD p) =>
        layout.Boxes.LastOrDefault(box =>
            box != dragged.Parent
            && box.Rect.Inflate(DropMargin).Contains(p)
            && !dragged.Node.Contains(box.Node.Id));

    /// <returns>Null if either end is folded away or the topics touch.</returns>
    public static LinkCurve? LinkCurveOf(LayoutResult layout, CrossLink link) =>
        layout.Find(link.FromId) is { } from && layout.Find(link.ToId) is { } to
            ? LinkCurve.Between(from.Rect, to.Rect)
            : null;

    /// <summary>The rounded box around the note on a line.</summary>
    public static RectD LabelChip(PointD center, string label, ITextMeasurer text)
    {
        SizeD size = text.MeasureLabel(label);
        return RectD.Around(center, size.Width + 2 * LabelPaddingX, size.Height + 2 * LabelPaddingY);
    }

    private static bool IsOnEdgeLabel(TopicBox box, ITextMeasurer text, PointD p) =>
        box.Parent != null
        && box.Node.EdgeLabel.Length > 0
        && LabelChip(EdgeCurve.Between(box.Parent.Rect, box.Rect).Middle, box.Node.EdgeLabel, text).Contains(p);

    private static bool IsNear(PointD p, System.Func<double, PointD> curve, double from, double to, double tolerance)
    {
        PointD previous = curve(from);
        for (int i = 1; i <= CurveSegments; i++)
        {
            PointD next = curve(from + (to - from) * i / CurveSegments);
            if (p.DistanceToSegment(previous, next) <= tolerance) return true;
            previous = next;
        }

        return false;
    }
}
