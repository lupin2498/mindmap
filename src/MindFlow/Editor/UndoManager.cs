using System.Collections.Generic;

namespace MindFlow.Editor;

/// <summary>Undo and redo history, kept as whole-map snapshots.</summary>
public sealed class UndoManager
{
    public const int Limit = 50;

    private readonly LinkedList<string> _undo = new LinkedList<string>();
    private readonly Stack<string> _redo = new Stack<string>();

    public bool CanUndo => _undo.Count > 0;

    public bool CanRedo => _redo.Count > 0;

    /// <summary>Records the state before an edit.</summary>
    public void Push(string snapshot)
    {
        _undo.AddLast(snapshot);
        if (_undo.Count > Limit) _undo.RemoveFirst();
        _redo.Clear();
    }

    /// <returns>The state to go back to, or null if there is none.</returns>
    public string? Undo(string current)
    {
        if (!CanUndo) return null;
        string snapshot = _undo.Last!.Value;
        _undo.RemoveLast();
        _redo.Push(current);
        return snapshot;
    }

    /// <returns>The state to go forward to, or null if there is none.</returns>
    public string? Redo(string current)
    {
        if (!CanRedo) return null;
        _undo.AddLast(current);
        return _redo.Pop();
    }
}
