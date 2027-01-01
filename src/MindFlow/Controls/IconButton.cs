using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;

namespace MindFlow.Controls;

/// <summary>A button with an icon, whose name shows as a tooltip and, if there is room, below the icon.</summary>
public sealed class IconButton : Button
{
    public static readonly DependencyProperty IconProperty =
        DependencyProperty.Register(nameof(Icon), typeof(Geometry), typeof(IconButton));

    public static readonly DependencyProperty CaptionProperty =
        DependencyProperty.Register(nameof(Caption), typeof(string), typeof(IconButton), new PropertyMetadata("", OnTextChanged));

    public static readonly DependencyProperty ShortcutProperty =
        DependencyProperty.Register(nameof(Shortcut), typeof(string), typeof(IconButton), new PropertyMetadata("", OnTextChanged));

    public static readonly DependencyProperty ShowCaptionProperty =
        DependencyProperty.Register(nameof(ShowCaption), typeof(bool), typeof(IconButton));

    public Geometry? Icon
    {
        get => (Geometry?)GetValue(IconProperty);
        set => SetValue(IconProperty, value);
    }

    public string Caption
    {
        get => (string)GetValue(CaptionProperty);
        set => SetValue(CaptionProperty, value);
    }

    /// <summary>The keyboard shortcut that does the same, to show in the tooltip.</summary>
    public string Shortcut
    {
        get => (string)GetValue(ShortcutProperty);
        set => SetValue(ShortcutProperty, value);
    }

    public bool ShowCaption
    {
        get => (bool)GetValue(ShowCaptionProperty);
        set => SetValue(ShowCaptionProperty, value);
    }

    private static void OnTextChanged(DependencyObject d, DependencyPropertyChangedEventArgs e)
    {
        var button = (IconButton)d;
        button.ToolTip = button.Shortcut.Length == 0 ? button.Caption : $"{button.Caption} ({button.Shortcut})";
        AutomationProperties.SetName(button, button.Caption);
    }
}
