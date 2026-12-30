using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using MindFlow.Data;

namespace MindFlow.UiTests;

/// <summary>
/// The app keeps its files in one place per Windows user, so these tests change the maps of whoever runs them.
/// They refuse to start if there are any.
/// </summary>
public sealed class CleanProfile : IDisposable
{
    public CleanProfile()
    {
        foreach (string folder in new[] { AppPaths.DataFolder, AppPaths.PicturesFolder })
        {
            if (Directory.Exists(folder))
            {
                throw new InvalidOperationException($"These tests would delete {folder}. Run them as another user.");
            }
        }
    }

    public IEnumerable<string> Pictures() =>
        Directory.Exists(AppPaths.PicturesFolder)
            ? Directory.EnumerateFiles(AppPaths.PicturesFolder)
            : Enumerable.Empty<string>();

    /// <summary>Deletes what the tests made, but leaves a place for the settings of the next one.</summary>
    public void Clean()
    {
        Dispose();
        Directory.CreateDirectory(AppPaths.DataFolder);
    }

    public void Dispose()
    {
        foreach (string folder in new[] { AppPaths.DataFolder, AppPaths.PicturesFolder })
        {
            if (Directory.Exists(folder)) Directory.Delete(folder, recursive: true);
        }
    }
}
