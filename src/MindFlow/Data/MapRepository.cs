using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using MindFlow.Model;

namespace MindFlow.Data;

/// <summary>What the list screen shows about a map.</summary>
public sealed class MapMeta
{
    public MapMeta(MindMapDoc doc)
    {
        Id = doc.Id;
        Title = doc.Title;
        UpdatedAt = doc.UpdatedAt;
        TopicCount = doc.Root.CountNodes();
    }

    public string Id { get; }

    public string Title { get; }

    public long UpdatedAt { get; }

    public int TopicCount { get; }
}

/// <summary>Keeps each map in its own file, <c>&lt;id&gt;.json</c>, in one folder.</summary>
public sealed class MapRepository
{
    private const int WriteAttempts = 5;

    private readonly string _dir;

    public MapRepository(string dir) => _dir = dir;

    /// <summary>All readable maps, most recently saved first.</summary>
    public IReadOnlyList<MapMeta> List()
    {
        var maps = new List<MapMeta>();
        if (!Directory.Exists(_dir)) return maps;
        foreach (string file in Directory.EnumerateFiles(_dir, "*.json"))
        {
            try
            {
                MindMapDoc doc = MapJson.FromJson(File.ReadAllText(file));
                if (IsValidId(doc.Id)) maps.Add(new MapMeta(doc));
            }
            catch (Exception e) when (IsReadFailure(e))
            {
                Trace.TraceWarning("Skipping unreadable map file {0}: {1}", file, e.Message);
            }
        }

        return maps.OrderByDescending(map => map.UpdatedAt).ToList();
    }

    /// <returns>The map, or null if it is missing or unreadable.</returns>
    public MindMapDoc? Load(string id)
    {
        try
        {
            return MapJson.FromJson(File.ReadAllText(FileFor(id)));
        }
        catch (Exception e) when (IsReadFailure(e))
        {
            Trace.TraceWarning("Failed to load map {0}: {1}", id, e.Message);
            return null;
        }
    }

    public MindMapDoc Create(string title, string rootText)
    {
        var doc = new MindMapDoc(title, new MindNode(rootText));
        Save(doc);
        return doc;
    }

    /// <exception cref="IOException">The map could not be written; the previous file is untouched.</exception>
    /// <exception cref="UnauthorizedAccessException">Same, for lack of permission.</exception>
    public void Save(MindMapDoc doc)
    {
        doc.UpdatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
        Write(FileFor(doc.Id), MapJson.ToJson(doc));
    }

    /// <returns>False if the map no longer exists.</returns>
    public bool Rename(string id, string newTitle)
    {
        MindMapDoc? doc = Load(id);
        if (doc == null) return false;
        doc.Title = newTitle;
        Save(doc);
        return true;
    }

    public void Delete(string id) => File.Delete(FileFor(id));

    private string FileFor(string id) =>
        IsValidId(id)
            ? Path.Combine(_dir, id + ".json")
            : throw new ArgumentException($"Invalid map id \"{id}\".", nameof(id));

    /// <summary>Ids come from file contents and become file names, so they must not hold a path.</summary>
    private static bool IsValidId(string id) =>
        id.Length is > 0 and <= 64 && id.All(c => char.IsLetterOrDigit(c) || c is '-' or '_');

    private static bool IsReadFailure(Exception e) =>
        e is IOException or UnauthorizedAccessException or FormatException;

    /// <summary>
    /// Writes to a temporary file and swaps it in, so a crash or a full disk never leaves a half-written map.
    /// </summary>
    private static void Write(string path, string content)
    {
        string temp = path + ".tmp";
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        for (int attempt = 1; ; attempt++)
        {
            try
            {
                byte[] bytes = Encoding.UTF8.GetBytes(content);
                using (var stream = new FileStream(temp, FileMode.Create, FileAccess.Write))
                {
                    stream.Write(bytes, 0, bytes.Length);
                    stream.Flush(flushToDisk: true);
                }

                if (File.Exists(path)) File.Replace(temp, path, null);
                else File.Move(temp, path);
                return;
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException && attempt < WriteAttempts)
            {
                // Virus scanners and backup tools often hold a file open for a moment.
                Thread.Sleep(40 * attempt);
            }
        }
    }
}
