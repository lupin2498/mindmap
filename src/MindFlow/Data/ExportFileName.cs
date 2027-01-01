using System;
using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace MindFlow.Data;

/// <summary>Names exported images the way MindFlow for Android does.</summary>
public static class ExportFileName
{
    private const int MaxTitleLength = 40;

    public static string For(string mapTitle, DateTime now)
    {
        // Composed form, or the accents of a title typed in decomposed form would be dropped as symbols.
        string title = Regex.Replace(mapTitle.Normalize(NormalizationForm.FormC), @"[^\p{L}\p{N} _-]", "").Trim();
        if (title.Length == 0) title = "map";
        if (title.Length > MaxTitleLength) title = title.Substring(0, MaxTitleLength).Trim();
        return $"MindFlow_{title}_{now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture)}.png";
    }
}
