using System;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;
using MindFlow.Editor;
using MindFlow.Localization;
using MindFlow.Model;
using MindFlow.Platform;

namespace MindFlow.Views;

/// <summary>The questions the app asks. Each call waits for the answer.</summary>
public partial class DialogWindow : Window
{
    private DialogWindow(string heading, UIElement body, string okText)
    {
        InitializeComponent();
        Title = heading;
        Heading.Text = heading;
        Body.Content = body;
        OkButton.Content = okText;
    }

    /// <param name="hint">Shown while the box is empty.</param>
    /// <returns>The trimmed text, which can be empty, or null if the user cancelled.</returns>
    public static string? AskText(
        MainWindow shell, string heading, string hint, string text, string okText, bool isMultiline = false)
    {
        var box = new TextBox { Text = text, Tag = hint };
        AutomationProperties.SetName(box, hint);
        var body = new StackPanel { Children = { box } };
        if (isMultiline)
        {
            box.AcceptsReturn = true;
            box.MaxHeight = 200;
            box.TextWrapping = TextWrapping.Wrap;
            box.VerticalScrollBarVisibility = ScrollBarVisibility.Auto;
            var note = new TextBlock { FontSize = 12, Margin = new Thickness(2, 8, 0, 0), Text = Loc.T("shift_enter_hint") };
            note.SetResourceReference(TextBlock.ForegroundProperty, "SubtleTextBrush");
            body.Children.Add(note);
        }

        var dialog = new DialogWindow(heading, body, okText);
        dialog.Loaded += (_, _) =>
        {
            box.Focus();
            box.SelectAll();
        };
        box.PreviewKeyDown += (_, e) =>
        {
            if (e.Key != Key.Enter || Keyboard.Modifiers == ModifierKeys.Shift) return;
            e.Handled = true;
            dialog.DialogResult = true;
        };
        return shell.ShowModal(dialog) ? box.Text.Replace("\r\n", "\n").Replace('\r', '\n').Trim() : null;
    }

    /// <param name="action">Names what happens if the user agrees; it cannot be undone.</param>
    public static bool ConfirmLoss(MainWindow shell, string heading, string question, string action)
    {
        var dialog = new DialogWindow(heading, new TextBlock { Text = question, TextWrapping = TextWrapping.Wrap }, action);
        dialog.OkButton.Style = (Style)dialog.FindResource("DangerButton");
        dialog.Loaded += (_, _) => dialog.OkButton.Focus();

        // The second click of a double click on what asks the question can come down on this button.
        dialog.OkButton.IsHitTestVisible = false;
        var doubleClick = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(NativeMethods.GetDoubleClickTime()) };
        doubleClick.Tick += (_, _) =>
        {
            doubleClick.Stop();
            dialog.OkButton.IsHitTestVisible = true;
        };
        doubleClick.Start();
        return shell.ShowModal(dialog);
    }

    /// <returns>An index into <see cref="MindMapLayout.BranchColors"/>, <see cref="MindNode.AutoColor"/>, or null if cancelled.</returns>
    public static int? PickColor(MainWindow shell, int current)
    {
        int? picked = null;
        var dots = new UniformGrid { Rows = 1 };
        var dialog = new DialogWindow(Loc.T("pick_color"), dots, "");
        dialog.OkButton.Visibility = Visibility.Collapsed;

        var buttons = new Dictionary<int, Button>();
        for (int i = 0; i < MindMapLayout.BranchColors.Count; i++)
        {
            buttons[i] = ColorDot(i);
            dots.Children.Add(buttons[i]);
        }

        buttons[MindNode.AutoColor] = dialog.ExtraButton;
        dialog.ExtraButton.Content = Loc.T("auto_color");
        dialog.ExtraButton.Visibility = Visibility.Visible;

        foreach (KeyValuePair<int, Button> pair in buttons)
        {
            pair.Value.Click += (_, _) =>
            {
                picked = pair.Key;
                dialog.DialogResult = true;
            };
        }

        dialog.Loaded += (_, _) => (buttons.TryGetValue(current, out Button? button) ? button : buttons[0]).Focus();
        shell.ShowModal(dialog);
        return picked;

        Button ColorDot(int index)
        {
            var dot = new Ellipse { Width = 32, Height = 32, Fill = new SolidColorBrush(MapRenderer.FromRgb(MindMapLayout.BranchColors[index])) };
            var content = new Grid { Children = { dot } };
            if (index == current)
            {
                content.Children.Add(new Ellipse { Width = 12, Height = 12, Fill = Brushes.White });
            }

            string name = Loc.T("color_" + index);
            var button = new Button { Content = content, Height = 44, Style = (Style)dialog.FindResource("ButtonBase"), ToolTip = name };
            AutomationProperties.SetName(button, name);
            return button;
        }
    }

    /// <summary>Enter can still be down from what opened the dialog, and would answer it before anyone has read it.</summary>
    protected override void OnPreviewKeyDown(KeyEventArgs e)
    {
        base.OnPreviewKeyDown(e);
        bool isNewLine = Keyboard.Modifiers == ModifierKeys.Shift && e.OriginalSource is TextBox;
        if (e.Key == Key.Enter && e.IsRepeat && !isNewLine) e.Handled = true;
    }

    private void OnOkClick(object sender, RoutedEventArgs e) => DialogResult = true;
}
