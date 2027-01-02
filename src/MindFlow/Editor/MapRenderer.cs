using System;
using System.Collections.Generic;
using System.Globalization;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using MindFlow.Model;

namespace MindFlow.Editor;

/// <summary>Draws a map, on screen and for export, with the colours and sizes of MindFlow for Android.</summary>
public sealed class MapRenderer : ITextMeasurer
{
    public static readonly Brush CanvasBrush = Fill(FromRgb(0xF4F6FB));

    private const double ExportScale = 2;
    private const double ExportMargin = 8;

    /// <summary>Maps grow in height, so a low limit on the sides would leave nothing to read on a big one.</summary>
    private const double MaxExportSide = 32767;
    private const double MaxExportArea = 8192 * 8192;

    private const double MaxLabelWidth = 140;
    private const byte LeafFillAlpha = 0x14;
    private const byte GhostAlpha = 160;

    private static readonly Color SelectionColor = FromRgb(MindMapLayout.RootColor);
    private static readonly Color LinkColor = FromRgb(0x868E96);
    private static readonly Brush LeafTextBrush = Fill(FromRgb(0x343A40));
    private static readonly Brush LabelTextBrush = Fill(FromRgb(0x495057));

    private static readonly Pen SelectionPen = Stroke(SelectionColor, 2.5);
    private static readonly Pen DropPen = Dashed(SelectionColor, 3, 6, 4, PenLineCap.Flat);
    private static readonly Pen NewLinkPen = LinkPen(SelectionColor, 2.5);

    private static readonly FontFamily Font = new FontFamily("Segoe UI");
    private static readonly Typeface Regular = new Typeface(Font, FontStyles.Normal, FontWeights.Normal, FontStretches.Normal);
    private static readonly Typeface Bold = new Typeface(Font, FontStyles.Normal, FontWeights.Bold, FontStretches.Normal);

    private readonly Dictionary<(string Text, TextLevel Level), TextPicture> _texts =
        new Dictionary<(string, TextLevel), TextPicture>();

    private double _pixelsPerDip = 1;

    /// <summary>Set when the window moves to a screen with another scale, so text stays sharp.</summary>
    public double PixelsPerDip
    {
        get => _pixelsPerDip;
        set
        {
            if (value == _pixelsPerDip) return;
            _pixelsPerDip = value;
            _texts.Clear();
        }
    }

    private enum TextLevel
    {
        Central,
        Branch,
        Leaf,
        Label,
        Badge,
    }

    public SizeD MeasureTopic(string text, int depth) => Text(text, LevelOf(depth)).Size;

    public SizeD MeasureLabel(string text) => Text(text, TextLevel.Label).Size;

    public void Draw(
        DrawingContext dc,
        LayoutResult layout,
        IReadOnlyList<CrossLink> links,
        string? selectedTopicId = null,
        string? selectedLinkId = null)
    {
        foreach (TopicBox box in layout.Boxes)
        {
            if (box.Parent != null) DrawEdge(dc, box.Parent, box);
        }

        foreach (CrossLink link in links)
        {
            if (HitTest.LinkCurveOf(layout, link) is { } curve) DrawLink(dc, curve, link.Id == selectedLinkId);
        }

        foreach (TopicBox box in layout.Boxes)
        {
            DrawTopic(dc, box, box.Node.Id == selectedTopicId);
        }

        foreach (TopicBox box in layout.Boxes)
        {
            if (box.Parent != null && box.Node.EdgeLabel.Length > 0)
            {
                PointD middle = EdgeCurve.Between(box.Parent.Rect, box.Rect).Middle;
                DrawLabel(dc, box.Node.EdgeLabel, middle, FromRgb(box.Color));
            }
        }

        foreach (CrossLink link in links)
        {
            if (link.Label.Length > 0 && HitTest.LinkCurveOf(layout, link) is { } curve)
            {
                DrawLabel(dc, link.Label, curve.Middle, link.Id == selectedLinkId ? SelectionColor : LinkColor);
            }
        }
    }

    /// <summary>The topic being dragged, as a translucent copy, and the topic that would adopt it.</summary>
    public void DrawDrag(DrawingContext dc, TopicBox dragged, double dx, double dy, TopicBox? target)
    {
        if (target != null) DrawFrame(dc, target, 6);
        Color ghost = FromRgb(dragged.Color);
        ghost.A = GhostAlpha;
        dc.DrawRoundedRectangle(Fill(ghost), null, ToRect(dragged.Rect.Offset(dx, dy)), 11, 11);
    }

    /// <summary>The link being made: its source, the pointer and the topic under the pointer.</summary>
    public void DrawNewLink(DrawingContext dc, TopicBox source, PointD? pointer, TopicBox? target)
    {
        DrawFrame(dc, source, 5);
        if (pointer is { } end)
        {
            dc.DrawLine(NewLinkPen, ToPoint(LinkCurve.AnchorToward(source.Rect, end)), ToPoint(end));
        }

        if (target != null) DrawFrame(dc, target, 6);
    }

    /// <summary>The whole map as an image, without selection marks.</summary>
    public BitmapSource RenderBitmap(LayoutResult layout, IReadOnlyList<CrossLink> links)
    {
        RectD area = AreaOf(layout, links);
        double scale = Math.Min(
            Math.Min(ExportScale, MaxExportSide / Math.Max(area.Width, area.Height)),
            Math.Sqrt(MaxExportArea / (area.Width * area.Height)));
        int width = Math.Max(1, (int)(area.Width * scale)), height = Math.Max(1, (int)(area.Height * scale));

        var visual = new DrawingVisual();
        using (DrawingContext dc = visual.RenderOpen())
        {
            dc.DrawRectangle(CanvasBrush, null, new Rect(0, 0, width, height));
            dc.PushTransform(new MatrixTransform(scale, 0, 0, scale, -area.Left * scale, -area.Top * scale));
            Draw(dc, layout, links);
        }

        var bitmap = new RenderTargetBitmap(width, height, 96, 96, PixelFormats.Pbgra32);
        bitmap.Render(visual);
        bitmap.Freeze();
        return bitmap;
    }

    /// <summary>Everything that is drawn. Notes on links can stick out further than the topics.</summary>
    private RectD AreaOf(LayoutResult layout, IReadOnlyList<CrossLink> links)
    {
        RectD area = layout.Bounds;
        foreach (CrossLink link in links)
        {
            if (link.Label.Length > 0 && HitTest.LinkCurveOf(layout, link) is { } curve)
            {
                area = area.Union(HitTest.LabelChip(curve.Middle, link.Label, this).Inflate(ExportMargin));
            }
        }

        return area;
    }

    public static Color FromRgb(uint rgb) => Color.FromRgb((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb);

    private static void DrawEdge(DrawingContext dc, TopicBox parent, TopicBox child)
    {
        EdgeCurve curve = EdgeCurve.Between(parent.Rect, child.Rect);
        var line = new StreamGeometry();
        using (StreamGeometryContext g = line.Open())
        {
            g.BeginFigure(ToPoint(curve.Start), isFilled: false, isClosed: false);
            g.BezierTo(ToPoint(curve.Control1), ToPoint(curve.Control2), ToPoint(curve.End), true, true);
        }

        line.Freeze();
        dc.DrawGeometry(null, Stroke(FromRgb(child.Color), child.Depth == 1 ? 3.2 : 2), line);
    }

    private static void DrawLink(DrawingContext dc, LinkCurve curve, bool selected)
    {
        Color color = selected ? SelectionColor : LinkColor;
        var line = new StreamGeometry();
        using (StreamGeometryContext g = line.Open())
        {
            g.BeginFigure(ToPoint(curve.Start), isFilled: false, isClosed: false);
            g.QuadraticBezierTo(ToPoint(curve.Control), ToPoint(curve.End), true, true);
        }

        line.Freeze();
        dc.DrawGeometry(null, LinkPen(color, selected ? 3 : 2), line);
        DrawArrowHead(dc, curve, color);
    }

    private static void DrawArrowHead(DrawingContext dc, LinkCurve curve, Color color)
    {
        const double size = 8;
        Vector direction = ToPoint(curve.End) - ToPoint(curve.Control);
        if (direction.Length < 1) return;
        direction.Normalize();
        Vector back = direction * -size, side = new Vector(-direction.Y, direction.X) * (size / 2);
        Point tip = ToPoint(curve.End);

        var head = new StreamGeometry();
        using (StreamGeometryContext g = head.Open())
        {
            g.BeginFigure(tip, isFilled: true, isClosed: true);
            g.LineTo(tip + back + side, true, false);
            g.LineTo(tip + back - side, true, false);
        }

        head.Freeze();
        dc.DrawGeometry(Fill(color), null, head);
    }

    private void DrawTopic(DrawingContext dc, TopicBox box, bool selected)
    {
        Color color = FromRgb(box.Color);
        double radius = box.Depth switch { 0 => 14, 1 => 11, _ => 9 };
        if (box.Depth <= 1)
        {
            dc.DrawRoundedRectangle(Fill(color), null, ToRect(box.Rect), radius, radius);
        }
        else
        {
            Color tint = color;
            tint.A = LeafFillAlpha;
            dc.DrawRoundedRectangle(Fill(tint), Stroke(color, 1.5), ToRect(box.Rect), radius, radius);
        }

        DrawText(dc, box.Node.Text, LevelOf(box.Depth), box.Rect.Center);
        if (box.HiddenCount > 0)
        {
            dc.DrawEllipse(Fill(color), null, ToPoint(box.BadgeCenter), TopicBox.BadgeRadius, TopicBox.BadgeRadius);
            DrawText(dc, "+" + box.HiddenCount, TextLevel.Badge, box.BadgeCenter);
        }

        if (selected)
        {
            dc.DrawRoundedRectangle(null, SelectionPen, ToRect(box.Rect.Inflate(4)), radius + 4, radius + 4);
        }
    }

    private void DrawLabel(DrawingContext dc, string label, PointD center, Color border)
    {
        RectD chip = HitTest.LabelChip(center, label, this);
        dc.DrawRoundedRectangle(Brushes.White, Stroke(border, 1), ToRect(chip), chip.Height / 2, chip.Height / 2);
        DrawText(dc, label, TextLevel.Label, center);
    }

    private static void DrawFrame(DrawingContext dc, TopicBox box, double margin) =>
        dc.DrawRoundedRectangle(null, DropPen, ToRect(box.Rect.Inflate(margin)), 12, 12);

    private void DrawText(DrawingContext dc, string text, TextLevel level, PointD center)
    {
        dc.PushTransform(new TranslateTransform(center.X, center.Y));
        dc.DrawDrawing(Text(text, level).Drawing);
        dc.Pop();
    }

    private static TextLevel LevelOf(int depth) =>
        depth switch { 0 => TextLevel.Central, 1 => TextLevel.Branch, _ => TextLevel.Leaf };

    /// <summary>
    /// Laying out text is by far the slowest part of drawing a map, so the result is kept. A big map redraws in a
    /// few milliseconds that way.
    /// </summary>
    private TextPicture Text(string text, TextLevel level)
    {
        if (!_texts.TryGetValue((text, level), out TextPicture? picture))
        {
            picture = new TextPicture(Format(text, level));
            _texts[(text, level)] = picture;
        }

        return picture;
    }

    private FormattedText Format(string text, TextLevel level)
    {
        FormattedText formatted = level switch
        {
            TextLevel.Central => Format(text, Bold, 19, Brushes.White, MindMapLayout.MaxTextWidth),
            TextLevel.Branch => Format(text, Regular, 15.5, Brushes.White, MindMapLayout.MaxTextWidth),
            TextLevel.Leaf => Format(text, Regular, 14, LeafTextBrush, MindMapLayout.MaxTextWidth),
            TextLevel.Label => Format(text, Regular, 11.5, LabelTextBrush, MaxLabelWidth),
            _ => Format(text, Regular, 10, Brushes.White, MaxLabelWidth),
        };
        if (level == TextLevel.Label)
        {
            formatted.MaxLineCount = 1;
            formatted.Trimming = TextTrimming.CharacterEllipsis;
        }

        return formatted;
    }

    private FormattedText Format(string text, Typeface typeface, double size, Brush brush, double maxWidth) =>
        new FormattedText(text, CultureInfo.CurrentUICulture, FlowDirection.LeftToRight, typeface, size, brush, _pixelsPerDip)
        {
            MaxTextWidth = maxWidth,
            TextAlignment = TextAlignment.Center,
        };

    private static Brush Fill(Color color)
    {
        var brush = new SolidColorBrush(color);
        brush.Freeze();
        return brush;
    }

    private static Pen Stroke(Color color, double width)
    {
        var pen = new Pen(Fill(color), width) { StartLineCap = PenLineCap.Round, EndLineCap = PenLineCap.Round };
        pen.Freeze();
        return pen;
    }

    private static Pen LinkPen(Color color, double width) => Dashed(color, width, 8, 5, PenLineCap.Round);

    private static Pen Dashed(Color color, double width, double dash, double gap, PenLineCap cap)
    {
        var pen = new Pen(Fill(color), width)
        {
            StartLineCap = cap,
            EndLineCap = cap,
            DashCap = cap,
            DashStyle = new DashStyle(new[] { dash / width, gap / width }, 0),
        };
        pen.Freeze();
        return pen;
    }

    private static Point ToPoint(PointD p) => new Point(p.X, p.Y);

    private static Rect ToRect(RectD r) => new Rect(r.Left, r.Top, r.Width, r.Height);

    /// <summary>Text laid out around the origin, ready to be drawn anywhere.</summary>
    private sealed class TextPicture
    {
        public TextPicture(FormattedText text)
        {
            Size = new SizeD(Math.Min(text.MaxTextWidth, text.WidthIncludingTrailingWhitespace), text.Height);
            var drawing = new DrawingGroup();
            using (DrawingContext dc = drawing.Open())
            {
                dc.DrawText(text, new Point(-text.MaxTextWidth / 2, -text.Height / 2));
            }

            drawing.Freeze();
            Drawing = drawing;
        }

        public SizeD Size { get; }

        public Drawing Drawing { get; }
    }
}
