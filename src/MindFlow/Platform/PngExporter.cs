using System;
using System.IO;
using System.Windows.Media.Imaging;
using MindFlow.Data;

namespace MindFlow.Platform;

public static class PngExporter
{
    /// <summary>Saves the picture of a map to the user's Pictures folder.</summary>
    /// <returns>The path of the new file.</returns>
    /// <exception cref="IOException">The file could not be written.</exception>
    /// <exception cref="UnauthorizedAccessException">Same, for lack of permission.</exception>
    public static string Save(BitmapSource picture, string mapTitle)
    {
        Directory.CreateDirectory(AppPaths.PicturesFolder);
        string path = Path.Combine(AppPaths.PicturesFolder, ExportFileName.For(mapTitle, DateTime.Now));
        var encoder = new PngBitmapEncoder();
        encoder.Frames.Add(BitmapFrame.Create(picture));
        using FileStream stream = File.Create(path);
        encoder.Save(stream);
        return path;
    }
}
