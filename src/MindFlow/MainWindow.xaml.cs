using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Automation.Peers;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Threading;
using MindFlow.Data;
using MindFlow.Localization;
using MindFlow.Model;
using MindFlow.Platform;
using MindFlow.Views;

namespace MindFlow;

/// <summary>The app's only window: it shows either the list of maps or one open map.</summary>
public partial class MainWindow : Window
{
    private static readonly TimeSpan MessageTime = TimeSpan.FromSeconds(3.5);
    private static readonly TimeSpan ActionMessageTime = TimeSpan.FromSeconds(8);

    private readonly MapRepository _maps;
    private readonly AppSettings _settings;
    private readonly MapListView _list;
    private readonly DispatcherTimer _messageTimer;
    private Action? _messageAction;
    private EditorView? _editor;

    public MainWindow(MapRepository maps, AppSettings settings)
    {
        InitializeComponent();
        _maps = maps;
        _settings = settings;
        if (settings.WindowWidth > 0 && settings.WindowHeight > 0)
        {
            Width = settings.WindowWidth;
            Height = settings.WindowHeight;
        }

        // A full HD laptop at 150% has room for only 1280 x 672.
        Width = Math.Min(Width, SystemParameters.WorkArea.Width);
        Height = Math.Min(Height, SystemParameters.WorkArea.Height);
        if (settings.IsMaximized) WindowState = WindowState.Maximized;

        _messageTimer = new DispatcherTimer(DispatcherPriority.Normal, Dispatcher);
        _messageTimer.Tick += (_, _) => HideMessage();
        _list = new MapListView(this, maps);
        ShowList();
    }

    /// <param name="mapId">The map the user comes from, to put the keyboard focus on.</param>
    public void ShowList(string? mapId = null)
    {
        HideMessage();
        _editor = null;
        Title = Loc.T("app_name");
        Page.Content = _list;
        _list.Reload(mapId);
    }

    public void OpenMap(string id)
    {
        if (_maps.Load(id) is not { } doc)
        {
            _list.Reload();
            ShowMessage(Loc.T("map_not_found"));
            return;
        }

        OpenMap(doc);
    }

    public void OpenMap(MindMapDoc doc)
    {
        HideMessage();
        _editor = new EditorView(this, _maps, doc);
        Title = $"{doc.Title} - {Loc.T("app_name")}";
        Page.Content = _editor;
    }

    public void ToggleLanguage()
    {
        Language other = Loc.Language == Localization.Language.Vietnamese
            ? Localization.Language.English
            : Localization.Language.Vietnamese;
        _settings.Language = other;
        _settings.Save(AppPaths.SettingsFile);
        App.ApplyLanguage(other);
        _list.Reload();
    }

    /// <summary>Shows a short message at the bottom for a few seconds.</summary>
    public void ShowMessage(string text) => ShowMessage(text, MessageTime);

    /// <summary>Same, with a button.</summary>
    public void ShowMessage(string text, string actionText, Action action)
    {
        ShowMessage(text, ActionMessageTime);
        SnackbarAction.Content = actionText;
        SnackbarAction.Visibility = Visibility.Visible;
        _messageAction = action;
    }

    /// <summary>Shows a message that stays until <see cref="HideMessage"/>.</summary>
    public void ShowHint(string text) => ShowMessage(text, null);

    public void HideMessage()
    {
        _messageTimer.Stop();
        _messageAction = null;
        Snackbar.Visibility = Visibility.Collapsed;
    }

    /// <summary>Shows a dialog on top of the dimmed window.</summary>
    /// <returns>Whether the user confirmed it.</returns>
    public bool ShowModal(Window dialog)
    {
        dialog.Owner = this;
        Scrim.Visibility = Visibility.Visible;
        try
        {
            return dialog.ShowDialog() == true;
        }
        finally
        {
            Scrim.Visibility = Visibility.Collapsed;
        }
    }

    public void BringToFront()
    {
        if (WindowState == WindowState.Minimized) SystemCommands.RestoreWindow(this);
        Activate();
    }

    protected override void OnSourceInitialized(EventArgs e)
    {
        base.OnSourceInitialized(e);
        ((HwndSource)PresentationSource.FromVisual(this)).AddHook(OnWindowMessage);
        ColorTitleBar();
    }

    protected override void OnActivated(EventArgs e)
    {
        base.OnActivated(e);
        if (_editor == null) _list.Reload();
    }

    protected override void OnClosing(CancelEventArgs e)
    {
        base.OnClosing(e);
        if (_editor != null && !_editor.CanLeave())
        {
            e.Cancel = true;
            return;
        }

        Rect bounds = RestoreBounds;
        if (!bounds.IsEmpty)
        {
            _settings.WindowWidth = bounds.Width;
            _settings.WindowHeight = bounds.Height;
        }

        _settings.IsMaximized = WindowState == WindowState.Maximized;
        _settings.Save(AppPaths.SettingsFile);
    }

    private void ShowMessage(string text, TimeSpan? time)
    {
        HideMessage();
        SnackbarText.Text = text;
        SnackbarAction.Visibility = Visibility.Collapsed;
        Snackbar.Visibility = Visibility.Visible;

        // Has screen readers read it out.
        UIElementAutomationPeer.CreatePeerForElement(SnackbarText).RaiseAutomationEvent(AutomationEvents.LiveRegionChanged);
        if (time == null) return;
        _messageTimer.Interval = time.Value;
        _messageTimer.Start();
    }

    private void OnSnackbarActionClick(object sender, RoutedEventArgs e)
    {
        Action? action = _messageAction;
        HideMessage();
        action?.Invoke();
    }

    /// <summary>
    /// Makes the title bar one surface with the toolbar. Windows 10 does not know the colour attributes and keeps
    /// its own title bar, in dark if the app is.
    /// </summary>
    private void ColorTitleBar()
    {
        IntPtr window = new WindowInteropHelper(this).Handle;
        Color color = ((SolidColorBrush)FindResource("PrimaryBrush")).Color;
        Set(NativeMethods.DwmUseImmersiveDarkMode, App.IsDark ? 1 : 0);
        Set(NativeMethods.DwmCaptionColor, color.R | color.G << 8 | color.B << 16);
        Set(NativeMethods.DwmTextColor, 0xFFFFFF);

        void Set(int attribute, int value) =>
            _ = NativeMethods.DwmSetWindowAttribute(window, attribute, ref value, Marshal.SizeOf<int>());
    }

    private IntPtr OnWindowMessage(IntPtr window, int message, IntPtr wParam, IntPtr lParam, ref bool handled)
    {
        if (message == NativeMethods.WmSettingChange)
        {
            if (App.ApplyTheme()) ColorTitleBar();
        }
        else if (message == NativeMethods.WmMouseHWheel && _editor != null)
        {
            // WPF only knows vertical wheels. Positive is to the right, which moves the map left.
            _editor.ScrollSideways(-(short)(wParam.ToInt64() >> 16) / 120.0);
            handled = true;
        }

        return IntPtr.Zero;
    }
}
