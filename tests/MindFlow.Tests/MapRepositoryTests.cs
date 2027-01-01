using System;
using System.IO;
using System.Linq;
using MindFlow.Data;
using MindFlow.Model;
using Xunit;

namespace MindFlow.Tests;

public sealed class MapRepositoryTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "MindFlow.Tests", Guid.NewGuid().ToString());
    private readonly MapRepository _maps;

    public MapRepositoryTests() => _maps = new MapRepository(_dir);

    public void Dispose()
    {
        if (Directory.Exists(_dir)) Directory.Delete(_dir, recursive: true);
    }

    [Fact]
    public void Creates_and_loads_a_map()
    {
        string id = _maps.Create("Kế hoạch", "Chủ đề trung tâm").Id;

        MindMapDoc doc = Assert.IsType<MindMapDoc>(_maps.Load(id));
        Assert.Equal("Kế hoạch", doc.Title);
        Assert.Equal("Chủ đề trung tâm", doc.Root.Text);
        Assert.Equal(id + ".json", Path.GetFileName(Assert.Single(Directory.GetFiles(_dir))));
    }

    [Fact]
    public void Makes_its_folder_when_needed()
    {
        Assert.Empty(_maps.List());
        MindMapDoc doc = _maps.Create("Map", "x");

        Directory.Delete(_dir, recursive: true);
        Assert.Empty(_maps.List());
        Assert.Null(_maps.Load(doc.Id));

        _maps.Save(doc);
        Assert.Single(_maps.List());
    }

    [Fact]
    public void Lists_the_last_saved_map_first()
    {
        MindMapDoc first = _maps.Create("First", "x");
        System.Threading.Thread.Sleep(20);
        _maps.Create("Second", "x");
        Assert.Equal(new[] { "Second", "First" }, _maps.List().Select(map => map.Title));

        System.Threading.Thread.Sleep(20);
        first.Root.Children.Add(new MindNode("topic"));
        _maps.Save(first);

        MapMeta latest = _maps.List()[0];
        Assert.Equal("First", latest.Title);
        Assert.Equal(2, latest.TopicCount);
        Assert.Equal(first.UpdatedAt, latest.UpdatedAt);
    }

    [Fact]
    public void Renames_and_deletes()
    {
        string id = _maps.Create("Old", "x").Id;

        Assert.True(_maps.Rename(id, "New"));
        Assert.Equal("New", Assert.Single(_maps.List()).Title);

        _maps.Delete(id);
        Assert.Empty(_maps.List());
        Assert.Null(_maps.Load(id));
        Assert.False(_maps.Rename(id, "Gone"));
    }

    [Fact]
    public void Skips_files_that_are_not_maps()
    {
        _maps.Create("Good", "x");
        File.WriteAllText(Path.Combine(_dir, "broken.json"), "{\"id\":\"broken\"");
        File.WriteAllText(Path.Combine(_dir, "empty.json"), "");

        Assert.Equal("Good", Assert.Single(_maps.List()).Title);
        Assert.Null(_maps.Load("broken"));
    }

    [Theory]
    [InlineData("")]
    [InlineData("..")]
    [InlineData("../outside")]
    [InlineData("..\\outside")]
    [InlineData("C:x")]
    public void Never_leaves_its_folder(string id)
    {
        Assert.Throws<ArgumentException>(() => _maps.Load(id));
        Assert.Throws<ArgumentException>(() => _maps.Delete(id));
        Assert.Throws<ArgumentException>(() => _maps.Save(new MindMapDoc("x", new MindNode(), id: id)));
    }

    [Fact]
    public void A_map_with_an_unsafe_id_is_not_listed()
    {
        Directory.CreateDirectory(_dir);
        File.WriteAllText(Path.Combine(_dir, "evil.json"), "{\"id\":\"..\\\\evil\",\"title\":\"x\",\"root\":{\"id\":\"r\"}}");

        Assert.Empty(_maps.List());
    }

    [Fact]
    public void A_leftover_temporary_file_does_no_harm()
    {
        MindMapDoc doc = _maps.Create("Map", "x");
        File.WriteAllText(Path.Combine(_dir, doc.Id + ".json.tmp"), "half writ");

        Assert.Single(_maps.List());
        _maps.Save(doc);
        Assert.Single(Directory.GetFiles(_dir));
    }
}
