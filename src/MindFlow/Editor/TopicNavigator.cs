using System;
using System.Collections.Generic;
using System.Linq;

namespace MindFlow.Editor;

public enum Direction
{
    Left,
    Right,
    Up,
    Down,
}

/// <summary>Where the arrow keys lead from a topic.</summary>
public static class TopicNavigator
{
    /// <returns>The next topic, or null if there is none that way.</returns>
    public static TopicBox? Next(LayoutResult layout, TopicBox from, Direction direction)
    {
        if (direction is Direction.Up or Direction.Down)
        {
            // Up and down run through the whole column, across neighbouring branches and past topics at the same height.
            List<TopicBox> column = layout.Boxes
                .Where(box => box.Depth == from.Depth && box.Side == from.Side)
                .OrderBy(box => box.Rect.CenterY)
                .ToList();
            return column.ElementAtOrDefault(column.IndexOf(from) + (direction == Direction.Down ? 1 : -1));
        }

        int side = direction == Direction.Right ? 1 : -1;
        if (from.Side == -side) return from.Parent;
        return layout.Boxes
            .Where(box => box.Parent == from && box.Side == side)
            .OrderBy(box => Math.Abs(box.Rect.CenterY - from.Rect.CenterY))
            .FirstOrDefault();
    }
}
