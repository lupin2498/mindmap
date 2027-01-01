using System;
using System.IO;

namespace MindFlow.Data;

/// <summary>Where the app keeps its files.</summary>
public static class AppPaths
{
    public static string DataFolder { get; } =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "MindFlow");

    public static string MapsFolder { get; } = Path.Combine(DataFolder, "maps");

    public static string SettingsFile { get; } = Path.Combine(DataFolder, "settings.json");

    public static string ErrorLog { get; } = Path.Combine(DataFolder, "error.log");

    public static string PicturesFolder { get; } =
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.MyPictures), "MindFlow");
}
