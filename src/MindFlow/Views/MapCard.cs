using System;
using MindFlow.Data;
using MindFlow.Localization;

namespace MindFlow.Views;

/// <summary>A map as shown in the list.</summary>
public sealed record MapCard
{
    public MapCard(MapMeta map, DateTime now)
    {
        Id = map.Id;
        Title = map.Title;
        string time = Loc.RelativeTime(DateTimeOffset.FromUnixTimeMilliseconds(map.UpdatedAt).LocalDateTime, now);
        Subtitle = map.TopicCount == 1 ? Loc.T("one_topic", time) : Loc.T("topics_count", map.TopicCount, time);
    }

    public string Id { get; }

    public string Title { get; }

    public string Subtitle { get; }
}
