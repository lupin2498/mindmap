using System;

namespace MindFlow.Editor;

public readonly struct PointD
{
    public PointD(double x, double y)
    {
        X = x;
        Y = y;
    }

    public double X { get; }

    public double Y { get; }

    public double DistanceTo(PointD other)
    {
        double dx = other.X - X, dy = other.Y - Y;
        return Math.Sqrt(dx * dx + dy * dy);
    }

    public double DistanceToSegment(PointD a, PointD b)
    {
        double dx = b.X - a.X, dy = b.Y - a.Y;
        double lengthSquared = dx * dx + dy * dy;
        if (lengthSquared == 0) return DistanceTo(a);
        double t = ((X - a.X) * dx + (Y - a.Y) * dy) / lengthSquared;
        t = Math.Max(0, Math.Min(1, t));
        return DistanceTo(new PointD(a.X + t * dx, a.Y + t * dy));
    }
}

public readonly struct SizeD
{
    public SizeD(double width, double height)
    {
        Width = width;
        Height = height;
    }

    public double Width { get; }

    public double Height { get; }
}

public readonly struct RectD
{
    public RectD(double left, double top, double width, double height)
    {
        Left = left;
        Top = top;
        Width = width;
        Height = height;
    }

    public static RectD Around(PointD center, double width, double height) =>
        new RectD(center.X - width / 2, center.Y - height / 2, width, height);

    public double Left { get; }

    public double Top { get; }

    public double Width { get; }

    public double Height { get; }

    public double Right => Left + Width;

    public double Bottom => Top + Height;

    public double CenterX => Left + Width / 2;

    public double CenterY => Top + Height / 2;

    public PointD Center => new PointD(CenterX, CenterY);

    public bool Contains(PointD p) => p.X >= Left && p.X < Right && p.Y >= Top && p.Y < Bottom;

    public RectD Inflate(double by) => new RectD(Left - by, Top - by, Width + 2 * by, Height + 2 * by);

    public RectD Offset(double dx, double dy) => new RectD(Left + dx, Top + dy, Width, Height);

    public RectD Union(RectD other)
    {
        double left = Math.Min(Left, other.Left), top = Math.Min(Top, other.Top);
        return new RectD(left, top, Math.Max(Right, other.Right) - left, Math.Max(Bottom, other.Bottom) - top);
    }
}

/// <summary>The S-shaped line from a topic to one of its children.</summary>
public readonly struct EdgeCurve
{
    private EdgeCurve(PointD start, PointD end)
    {
        Start = start;
        End = end;
    }

    /// <summary>Leaves the parent on whichever side the child is, also after the child was dragged across.</summary>
    public static EdgeCurve Between(RectD parent, RectD child) =>
        child.CenterX < parent.CenterX
            ? new EdgeCurve(new PointD(parent.Left, parent.CenterY), new PointD(child.Right, child.CenterY))
            : new EdgeCurve(new PointD(parent.Right, parent.CenterY), new PointD(child.Left, child.CenterY));

    public PointD Start { get; }

    public PointD End { get; }

    public PointD Middle => new PointD((Start.X + End.X) / 2, (Start.Y + End.Y) / 2);

    public PointD Control1 => new PointD(Middle.X, Start.Y);

    public PointD Control2 => new PointD(Middle.X, End.Y);

    public PointD At(double t)
    {
        double u = 1 - t;
        double a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        return new PointD(
            a * Start.X + (b + c) * Middle.X + d * End.X,
            (a + b) * Start.Y + (c + d) * End.Y);
    }
}

/// <summary>The bowed line of a <see cref="Model.CrossLink"/>, running between the borders of two topics.</summary>
public readonly struct LinkCurve
{
    private const double Bend = 0.18;
    private const double MaxBend = 48;

    private LinkCurve(PointD start, PointD control, PointD end)
    {
        Start = start;
        Control = control;
        End = end;
    }

    /// <returns>Null when the topics touch, leaving no room for a line.</returns>
    public static LinkCurve? Between(RectD from, RectD to)
    {
        PointD start = AnchorToward(from, to.Center), end = AnchorToward(to, from.Center);
        double length = start.DistanceTo(end);
        if (length < 1) return null;

        double bend = Math.Min(Bend * length, MaxBend);
        var control = new PointD(
            (start.X + end.X) / 2 - (end.Y - start.Y) / length * bend,
            (start.Y + end.Y) / 2 + (end.X - start.X) / length * bend);
        return new LinkCurve(start, control, end);
    }

    public PointD Start { get; }

    public PointD Control { get; }

    public PointD End { get; }

    public PointD Middle => At(0.5);

    public PointD At(double t)
    {
        double u = 1 - t;
        double a = u * u, b = 2 * u * t, c = t * t;
        return new PointD(
            a * Start.X + b * Control.X + c * End.X,
            a * Start.Y + b * Control.Y + c * End.Y);
    }

    /// <summary>The point where the line from the centre of <paramref name="rect"/> to the target crosses its border.</summary>
    public static PointD AnchorToward(RectD rect, PointD target)
    {
        double dx = target.X - rect.CenterX, dy = target.Y - rect.CenterY;
        if (dx == 0 && dy == 0) return rect.Center;
        double t = Math.Min(
            dx == 0 ? double.MaxValue : rect.Width / 2 / Math.Abs(dx),
            dy == 0 ? double.MaxValue : rect.Height / 2 / Math.Abs(dy));
        return new PointD(rect.CenterX + dx * t, rect.CenterY + dy * t);
    }
}
