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
            // Up and down run through the whole column, across neighbouring branches.
            IEnumerable<TopicBox> column = layout.Boxes
                .Where(box => box.Depth == from.Depth && box.Side == from.Side && box != from);
            return direction == Direction.Up
                ? column.Where(box => box.Rect.CenterY <= from.Rect.CenterY)
                    .OrderByDescending(box => box.Rect.CenterY).FirstOrDefault()
                : column.Where(box => box.Rect.CenterY > from.Rect.CenterY)
                    .OrderBy(box => box.Rect.CenterY).FirstOrDefault();
        }

        int side = direction == Direction.Right ? 1 : -1;
        if (from.Side == -side) return from.Parent;
        return layout.Boxes
            .Where(box => box.Parent == from && box.Side == side)
            .OrderBy(box => Math.Abs(box.Rect.CenterY - from.Rect.CenterY))
            .FirstOrDefault();
    }
}
