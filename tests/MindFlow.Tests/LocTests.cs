using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using MindFlow.Localization;
using Xunit;

namespace MindFlow.Tests;

public sealed class LocTests : IDisposable
{
    private static readonly DateTime Now = new DateTime(2026, 3, 10, 9, 0, 0);

    public void Dispose() => Loc.Language = Language.English;

    [Fact]
    public void Both_languages_fill_in_the_same_values()
    {
        foreach (string key in Loc.Keys)
        {
            Assert.Equal(Placeholders(Language.English, key), Placeholders(Language.Vietnamese, key));
        }

        static IEnumerable<string> Placeholders(Language language, string key)
        {
            Loc.Language = language;
            Assert.NotEqual("", Loc.T(key));
            return Regex.Matches(Loc.T(key), @"\{\d\}").Cast<Match>().Select(match => match.Value).OrderBy(value => value);
        }
    }

    [Theory]
    [InlineData(-5, "vừa xong")]
    [InlineData(59, "vừa xong")]
    [InlineData(60, "1 phút trước")]
    [InlineData(59 * 60, "59 phút trước")]
    [InlineData(60 * 60, "1 giờ trước")]
    [InlineData(23 * 60 * 60, "23 giờ trước")]
    [InlineData(25 * 60 * 60, "hôm qua")]
    [InlineData(47 * 60 * 60, "2 ngày trước")]
    [InlineData(6 * 24 * 60 * 60, "6 ngày trước")]
    [InlineData(7 * 24 * 60 * 60, "03/03/2026")]
    public void Tells_how_long_ago(int seconds, string expected)
    {
        Loc.Language = Language.Vietnamese;

        Assert.Equal(expected, Loc.RelativeTime(Now.AddSeconds(-seconds), Now));
    }

    [Theory]
    [InlineData(1, "1 minute ago")]
    [InlineData(2, "2 minutes ago")]
    [InlineData(60, "1 hour ago")]
    [InlineData(24 * 60, "yesterday")]
    [InlineData(30 * 24 * 60, "Feb 8, 2026")]
    public void Tells_how_long_ago_in_English(int minutes, string expected)
    {
        Loc.Language = Language.English;

        Assert.Equal(expected, Loc.RelativeTime(Now.AddMinutes(-minutes), Now));
    }

    [Fact]
    public void Every_text_used_in_the_windows_exists()
    {
        string[] files = Directory.GetFiles(Path.Combine(AppContext.BaseDirectory, "Xaml"), "*.xaml", SearchOption.AllDirectories);
        string[] used = files
            .SelectMany(file => Regex.Matches(File.ReadAllText(file), @"\{DynamicResource T\.(\w+)\}").Cast<Match>())
            .Select(match => match.Groups[1].Value)
            .ToArray();

        Assert.NotEmpty(used);
        Assert.Empty(used.Except(Loc.Keys));
    }
}
