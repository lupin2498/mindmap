using System;

namespace MindFlow.Editor;

/// <summary>Which part of the map is on screen: screen = canvas × <see cref="Scale"/> + offset.</summary>
public sealed class Viewport
{
    public const double MinScale = 0.15;
    public const double MaxScale = 3;
    private const double MaxFitScale = 1.4;

    public double Scale { get; private set; } = 1;

    public double OffsetX { get; private set; }

    public double OffsetY { get; private set; }

    public PointD ToCanvas(PointD screen) =>
        new PointD((screen.X - OffsetX) / Scale, (screen.Y - OffsetY) / Scale);

    public PointD ToScreen(PointD canvas) =>
        new PointD(canvas.X * Scale + OffsetX, canvas.Y * Scale + OffsetY);

    public void PanBy(double dx, double dy)
    {
        OffsetX += dx;
        OffsetY += dy;
    }

    /// <summary>Zooms while keeping the canvas point under <paramref name="screen"/> in place.</summary>
    public void ZoomAt(PointD screen, double factor)
    {
        // Fitting a huge map can go below MinScale; zooming must not jump back up from there.
        double lowest = Math.Min(MinScale, Scale);
        double scale = Math.Max(lowest, Math.Min(MaxScale, Scale * factor));
        PointD anchor = ToCanvas(screen);
        Scale = scale;
        OffsetX = screen.X - anchor.X * scale;
        OffsetY = screen.Y - anchor.Y * scale;
    }

    /// <summary>Shows all of <paramref name="area"/>, centred.</summary>
    public void Fit(RectD area, SizeD screen)
    {
        Scale = Math.Min(MaxFitScale, Math.Min(screen.Width / area.Width, screen.Height / area.Height));
        OffsetX = screen.Width / 2 - area.CenterX * Scale;
        OffsetY = screen.Height / 2 - area.CenterY * Scale;
    }

    /// <summary>Pans just enough to bring <paramref name="area"/> on screen.</summary>
    public void Reveal(RectD area, SizeD screen, double margin)
    {
        OffsetX += Correction(area.Left * Scale + OffsetX, area.Right * Scale + OffsetX, screen.Width, margin);
        OffsetY += Correction(area.Top * Scale + OffsetY, area.Bottom * Scale + OffsetY, screen.Height, margin);
    }

    private static double Correction(double start, double end, double length, double margin)
    {
        if (end - start > length - 2 * margin) return length / 2 - (start + end) / 2;
        if (start < margin) return margin - start;
        if (end > length - margin) return length - margin - end;
        return 0;
    }
}
