using System;
using System.IO;
using MindFlow.Data;
using MindFlow.Localization;
using Xunit;

namespace MindFlow.Tests;

public sealed class AppSettingsTests : IDisposable
{
    private readonly string _file = Path.Combine(Path.GetTempPath(), "MindFlow.Tests-" + Guid.NewGuid() + ".json");

    public void Dispose() => File.Delete(_file);

    [Fact]
    public void Come_back_as_saved()
    {
        new AppSettings { Language = Language.Vietnamese, WindowWidth = 1200.5, WindowHeight = 700, IsMaximized = true }.Save(_file);

        AppSettings settings = AppSettings.Load(_file);

        Assert.Equal(Language.Vietnamese, settings.Language);
        Assert.Equal((1200.5, 700, true), (settings.WindowWidth, settings.WindowHeight, settings.IsMaximized));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("null")]
    [InlineData("{\"windowWidth\":")]
    [InlineData("{\"windowWidth\":\"wide\"}")]
    [InlineData("{\"language\":\"fr\"}")]
    public void Fall_back_to_the_defaults(string? content)
    {
        if (content != null) File.WriteAllText(_file, content);

        AppSettings settings = AppSettings.Load(_file);

        Assert.Null(settings.Language);
        Assert.Equal((0, 0, false), (settings.WindowWidth, settings.WindowHeight, settings.IsMaximized));
    }
}
