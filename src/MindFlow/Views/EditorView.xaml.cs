using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media.Imaging;
using MindFlow.Controls;
using MindFlow.Data;
using MindFlow.Editor;
using MindFlow.Localization;
using MindFlow.Model;
using MindFlow.Platform;

namespace MindFlow.Views;

/// <summary>One open map with its commands. Every change is saved at once.</summary>
public partial class EditorView : UserControl
{
    private const double ZoomStep = 1.25;
    private const double MinWidthForCaptions = 940;

    private readonly MainWindow _shell;
    private readonly MapRepository _maps;
    private readonly MapEditor _editor;
    private bool _hasUnsavedChanges;

    /// <summary>Whether the user has typed letters since the last command, although no text box is open.</summary>
    private bool _isTyping;

    public EditorView(MainWindow shell, MapRepository maps, MindMapDoc doc)
    {
        InitializeComponent();
        _shell = shell;
        _maps = maps;
        _editor = new MapEditor(doc);
        _editor.Changed += OnMapChanged;

        Map.SelectionChanged += UpdateButtons;
        Map.ZoomChanged += () => ZoomButton.Content = $"{Math.Round(Map.Zoom * 100)}%";
        Map.LinkingEnded += _shell.HideMessage;
        Map.EditRequested += EditTopic;
        Map.EdgeLabelEditRequested += EditEdgeLabel;
        Map.LinkEditRequested += EditLink;
        Map.ToggleCollapsedRequested += topic => _editor.ToggleCollapsed(topic.Id);
        Map.MoveRequested += (topic, dx, dy) => _editor.MoveBy(topic.Id, dx, dy);
        Map.ReparentRequested += (topic, newParent) =>
        {
            _editor.Reparent(topic.Id, newParent.Id);
            Map.RevealSelection();
        };
        Map.LinkRequested += Connect;

        MapTitle.Text = doc.Title;
        Map.Show(doc);
        UpdateButtons();
        Loaded += (_, _) => Map.Focus();
    }

    /// <summary>Asks before closing the map would lose changes, which only happens if they could not be saved.</summary>
    public bool CanLeave() =>
        !_hasUnsavedChanges
        || Save()
        || DialogWindow.ConfirmLoss(_shell, Loc.T("app_name"), Loc.T("discard_confirm"), Loc.T("discard"));

    public void ScrollSideways(double notches) => Map.Scroll(notches, 0);

    protected override void OnRenderSizeChanged(SizeChangedInfo info)
    {
        base.OnRenderSizeChanged(info);
        bool showCaptions = ActualWidth >= MinWidthForCaptions;
        foreach (IconButton button in TopicButtons.Children)
        {
            button.ShowCaption = showCaptions;
            button.Padding = showCaptions ? new Thickness(12, 5, 12, 5) : new Thickness(14, 4, 14, 4);
        }
    }

    /// <summary>Preview, so Tab and the arrow keys act on the map instead of moving the focus.</summary>
    protected override void OnPreviewKeyDown(KeyEventArgs e)
    {
        base.OnPreviewKeyDown(e);
        Key key = e.Key == Key.System ? e.SystemKey : e.Key;
        Action? command = CommandFor(key, Keyboard.Modifiers);
        if (command == null) return;
        e.Handled = true;

        // UniKey and others put the signs on Vietnamese letters by taking them back with Backspace and typing them again.
        // They do so without a text box too, which must not delete the topic.
        if (key == Key.Back && _isTyping) return;
        _isTyping = false;
        if (!e.IsRepeat || GoesOn(key)) command();
    }

    protected override void OnPreviewTextInput(TextCompositionEventArgs e)
    {
        base.OnPreviewTextInput(e);
        if (e.Text.Any(c => !char.IsControl(c))) _isTyping = true;
    }

    protected override void OnPreviewMouseDown(MouseButtonEventArgs e)
    {
        base.OnPreviewMouseDown(e);
        _isTyping = false;
    }

    /// <summary>Whether the command of this key goes on while it is held down. All else happens once.</summary>
    private static bool GoesOn(Key key) =>
        key is Key.Left or Key.Right or Key.Up or Key.Down
            or Key.Z or Key.Y
            or Key.OemPlus or Key.Add or Key.OemMinus or Key.Subtract;

    private Action? CommandFor(Key key, ModifierKeys modifiers) => (modifiers, key) switch
    {
        (ModifierKeys.None, Key.Tab or Key.Insert) => AddChild,
        (ModifierKeys.None, Key.Enter) => AddSibling,
        (ModifierKeys.None, Key.F2) => Edit,
        (ModifierKeys.None, Key.Delete or Key.Back) => Delete,
        (ModifierKeys.None, Key.Space) => ToggleCollapsed,
        (ModifierKeys.None, Key.Escape) => Escape,
        (ModifierKeys.None, Key.Left) => () => Map.SelectNext(Direction.Left),
        (ModifierKeys.None, Key.Right) => () => Map.SelectNext(Direction.Right),
        (ModifierKeys.None, Key.Up) => () => Map.SelectNext(Direction.Up),
        (ModifierKeys.None, Key.Down) => () => Map.SelectNext(Direction.Down),
        (ModifierKeys.Control, Key.L) => BeginLinking,
        (ModifierKeys.Control, Key.Z) => _editor.Undo,
        (ModifierKeys.Control, Key.Y) => _editor.Redo,
        (ModifierKeys.Control | ModifierKeys.Shift, Key.Z) => _editor.Redo,
        (ModifierKeys.Control, Key.D0 or Key.NumPad0) => Map.FitToScreen,
        (ModifierKeys.Control or (ModifierKeys.Control | ModifierKeys.Shift), Key.OemPlus or Key.Add) => ZoomIn,
        (ModifierKeys.Control, Key.OemMinus or Key.Subtract) => ZoomOut,
        (ModifierKeys.Control, Key.E) => Export,
        (ModifierKeys.Control, Key.S) => ReportSaved,
        (ModifierKeys.Alt, Key.Left) => Leave,
        _ => null,
    };

    private void OnMapChanged()
    {
        Map.Show(_editor.Doc);
        UpdateButtons();
        Save();
    }

    private bool Save()
    {
        try
        {
            _maps.Save(_editor.Doc);
            _hasUnsavedChanges = false;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            _hasUnsavedChanges = true;
            _shell.ShowMessage(Loc.T("save_failed", e.Message));
        }

        return !_hasUnsavedChanges;
    }

    private void UpdateButtons()
    {
        MindNode? topic = Map.SelectedTopic;
        bool isLink = Map.SelectedLink != null;
        UndoButton.IsEnabled = _editor.CanUndo;
        RedoButton.IsEnabled = _editor.CanRedo;
        AddSiblingButton.IsEnabled = topic != null;
        EditButton.IsEnabled = topic != null || isLink;
        ColorButton.IsEnabled = topic != null;
        LinkButton.IsEnabled = topic != null;
        CollapseButton.IsEnabled = topic?.Children.Count > 0;
        DeleteButton.IsEnabled = isLink || (topic != null && !IsRoot(topic));
    }

    private bool IsRoot(MindNode topic) => topic.Id == _editor.Doc.Root.Id;

    private void Leave()
    {
        if (CanLeave()) _shell.ShowList(_editor.Doc.Id);
    }

    private void AddChild()
    {
        string parentId = (Map.SelectedTopic ?? _editor.Doc.Root).Id;
        if (AskNewTopic("add_child") is { } text) Reveal(_editor.AddChild(parentId, text));
    }

    /// <summary>With nothing selected, adds a branch to the central topic.</summary>
    private void AddSibling()
    {
        string topicId = (Map.SelectedTopic ?? _editor.Doc.Root).Id;
        if (AskNewTopic("add_sibling") is { } text) Reveal(_editor.AddSibling(topicId, text));
    }

    private string? AskNewTopic(string heading)
    {
        string? text = DialogWindow.AskText(
            _shell, Loc.T(heading), Loc.T("new_topic"), "", Loc.T("ok"), isMultiline: true);
        return text?.Length == 0 ? Loc.T("new_topic") : text;
    }

    private void Reveal(MindNode topic)
    {
        Map.SelectTopic(topic.Id);
        Map.RevealSelection();
    }

    private void Edit()
    {
        if (Map.SelectedTopic is { } topic) EditTopic(topic);
        else if (Map.SelectedLink is { } link) EditLink(link);
    }

    private void EditTopic(MindNode topic)
    {
        string? text = DialogWindow.AskText(
            _shell, Loc.T("edit_topic"), Loc.T("new_topic"), topic.Text, Loc.T("ok"), isMultiline: true);
        if (text != null) _editor.SetText(topic.Id, text);
    }

    private void EditLink(CrossLink link)
    {
        if (AskNote(link.Label) is { } note) _editor.SetLinkLabel(link.Id, note);
    }

    private void EditEdgeLabel(MindNode child)
    {
        if (AskNote(child.EdgeLabel) is { } note) _editor.SetEdgeLabel(child.Id, note);
    }

    private string? AskNote(string current) =>
        DialogWindow.AskText(_shell, Loc.T("edit_link_label"), Loc.T("link_label_hint"), current, Loc.T("ok"));

    private void PickColor()
    {
        if (Map.SelectedTopic is not { } topic) return;
        if (DialogWindow.PickColor(_shell, topic.ColorIndex) is { } color) _editor.SetColor(topic.Id, color);
    }

    private void BeginLinking()
    {
        if (Map.SelectedTopic == null) return;
        Map.BeginLinking();
        _shell.ShowHint(Loc.T("link_hint"));
    }

    private void Connect(MindNode from, MindNode to)
    {
        if (_editor.Connect(from.Id, to.Id) is { } link) Map.SelectLink(link.Id);
        else _shell.ShowMessage(Loc.T("link_exists"));
    }

    private void ToggleCollapsed()
    {
        if (Map.SelectedTopic is { } topic) _editor.ToggleCollapsed(topic.Id);
    }

    private void Delete()
    {
        if (Map.SelectedLink is { } link)
        {
            _editor.DeleteLink(link.Id);
        }
        else if (Map.SelectedTopic is { } topic)
        {
            if (IsRoot(topic))
            {
                _shell.ShowMessage(Loc.T("cannot_delete_root"));
                return;
            }

            int count = topic.CountNodes();
            bool isConfirmed = count == 1 || DialogWindow.ConfirmLoss(
                _shell, Loc.T("delete_node"), Loc.T("delete_node_confirm", count), Loc.T("delete"));
            if (isConfirmed) Map.SelectTopic(_editor.DeleteTopic(topic.Id));
        }
    }

    private void Escape()
    {
        if (Map.IsLinking) Map.EndLinking();
        else Map.SelectTopic(null);
    }

    private void ZoomIn() => Map.ZoomBy(ZoomStep);

    private void ZoomOut() => Map.ZoomBy(1 / ZoomStep);

    private void ReportSaved()
    {
        if (Save()) _shell.ShowMessage(Loc.T("autosaved"));
    }

    private void Export()
    {
        Mouse.OverrideCursor = Cursors.Wait;
        try
        {
            BitmapSource picture = Map.RenderBitmap();
            string path = PngExporter.Save(picture, _editor.Doc.Title);
            _shell.ShowMessage(
                Loc.T("export_done"),
                Loc.T("open_folder"),
                () => Process.Start("explorer.exe", $"/select,\"{path}\""));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or OutOfMemoryException)
        {
            _shell.ShowMessage(Loc.T("export_failed", e.Message));
        }
        finally
        {
            Mouse.OverrideCursor = null;
        }
    }

    private void OnContextMenuOpening(object sender, ContextMenuEventArgs e)
    {
        // Negative when opened from the keyboard, for what is selected.
        MindNode? lineTo = e.CursorLeft < 0 ? null : Map.SelectAt(new Point(e.CursorLeft, e.CursorTop));
        ItemCollection items = Map.ContextMenu!.Items;
        items.Clear();

        if (Map.SelectedTopic is { } topic)
        {
            items.Add(Item("add_child", "Icon.AddChild", "Tab", AddChild));
            if (!IsRoot(topic)) items.Add(Item("add_sibling", "Icon.AddSibling", "Enter", AddSibling));
            items.Add(Item("edit_topic", "Icon.Edit", "F2", Edit));
            items.Add(Item("pick_color", "Icon.Palette", "", PickColor));
            items.Add(Item("add_link", "Icon.Link", "Ctrl+L", BeginLinking));
            if (topic.Children.Count > 0) items.Add(Item("collapse_toggle", "Icon.Collapse", "Space", ToggleCollapsed));
            if (IsRoot(topic)) return;
            items.Add(new Separator());
            items.Add(Item("delete_node", "Icon.Delete", "Delete", Delete));
        }
        else if (Map.SelectedLink != null)
        {
            items.Add(Item("edit_link_label", "Icon.Edit", "F2", Edit));
            items.Add(Item("delete_link", "Icon.Delete", "Delete", Delete));
        }
        else if (lineTo != null)
        {
            items.Add(Item("edit_link_label", "Icon.Edit", "", () => EditEdgeLabel(lineTo)));
        }
        else
        {
            items.Add(Item("add_child", "Icon.AddChild", "Tab", AddChild));
            items.Add(new Separator());
            items.Add(Item("auto_arrange", "Icon.Arrange", "", _editor.AutoArrange));
            items.Add(Item("fit_screen", "Icon.Fit", "Ctrl+0", Map.FitToScreen));
            items.Add(Item("export_png", "Icon.Export", "Ctrl+E", Export));
        }
    }

    private MenuItem Item(string textKey, string iconKey, string shortcut, Action command)
    {
        var item = new MenuItem { Header = Loc.T(textKey), Icon = FindResource(iconKey), InputGestureText = shortcut };
        item.Click += (_, _) => command();
        return item;
    }

    private void OnBackClick(object sender, RoutedEventArgs e) => Leave();

    private void OnUndoClick(object sender, RoutedEventArgs e) => _editor.Undo();

    private void OnRedoClick(object sender, RoutedEventArgs e) => _editor.Redo();

    private void OnArrangeClick(object sender, RoutedEventArgs e) => _editor.AutoArrange();

    private void OnFitClick(object sender, RoutedEventArgs e) => Map.FitToScreen();

    private void OnExportClick(object sender, RoutedEventArgs e) => Export();

    private void OnAddChildClick(object sender, RoutedEventArgs e) => AddChild();

    private void OnAddSiblingClick(object sender, RoutedEventArgs e) => AddSibling();

    private void OnEditClick(object sender, RoutedEventArgs e) => Edit();

    private void OnColorClick(object sender, RoutedEventArgs e) => PickColor();

    private void OnLinkClick(object sender, RoutedEventArgs e) => BeginLinking();

    private void OnCollapseClick(object sender, RoutedEventArgs e) => ToggleCollapsed();

    private void OnDeleteClick(object sender, RoutedEventArgs e) => Delete();

    /// <summary>The second click of a double click would delete the topic above, which is selected by then.</summary>
    private void OnDeletePressed(object sender, MouseButtonEventArgs e) => e.Handled = e.ClickCount > 1;

    private void OnZoomInClick(object sender, RoutedEventArgs e) => ZoomIn();

    private void OnZoomOutClick(object sender, RoutedEventArgs e) => ZoomOut();

    private void OnZoomResetClick(object sender, RoutedEventArgs e) => Map.ZoomBy(1 / Map.Zoom);
}
