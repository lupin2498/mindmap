using System;
using System.IO;
using System.Windows;
using System.Windows.Threading;
using MindFlow.Data;
using MindFlow.Localization;
using MindFlow.Platform;

namespace MindFlow;

public partial class App : Application
{
    private SingleInstance? _instance;

    public static bool IsDark { get; private set; }

    /// <summary>Switches every text on screen that comes from <c>{DynamicResource T.key}</c>.</summary>
    public static void ApplyLanguage(Language language)
    {
        Loc.Language = language;
        foreach (string key in Loc.Keys) Current.Resources["T." + key] = Loc.T(key);
    }

    /// <summary>Follows the light or dark mode chosen in Windows.</summary>
    /// <returns>Whether it changed.</returns>
    public static bool ApplyTheme()
    {
        bool isDark = WindowsPreferences.IsDarkMode;
        if (isDark == IsDark) return false;
        IsDark = isDark;
        Current.Resources.MergedDictionaries[0] = new ResourceDictionary
        {
            Source = new Uri(isDark ? "Themes/Dark.xaml" : "Themes/Light.xaml", UriKind.Relative),
        };
        return true;
    }

    protected override void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        DispatcherUnhandledException += OnUnhandledException;

        _instance = SingleInstance.Acquire();
        if (_instance == null)
        {
            Shutdown();
            return;
        }

        Directory.CreateDirectory(AppPaths.DataFolder);
        AppSettings settings = AppSettings.Load(AppPaths.SettingsFile);
        ApplyLanguage(settings.Language ?? WindowsPreferences.Language);
        ApplyTheme();

        var window = new MainWindow(new MapRepository(AppPaths.MapsFolder), settings);
        _instance.ActivationRequested += () => Dispatcher.BeginInvoke(window.BringToFront);
        window.Show();
    }

    protected override void OnExit(ExitEventArgs e)
    {
        _instance?.Dispose();
        base.OnExit(e);
    }

    /// <summary>A bug, so the state can no longer be trusted. Every edit is already on disk, so closing loses nothing.</summary>
    private void OnUnhandledException(object sender, DispatcherUnhandledExceptionEventArgs e)
    {
        e.Handled = true;
        try
        {
            File.AppendAllText(AppPaths.ErrorLog, $"{DateTime.Now:u} {e.Exception}{Environment.NewLine}");
        }
        catch (Exception logFailure) when (logFailure is IOException or UnauthorizedAccessException)
        {
        }

        MessageBox.Show(
            $"{Loc.T("generic_error")}: {e.Exception.Message}\n\n{AppPaths.ErrorLog}",
            "MindFlow",
            MessageBoxButton.OK,
            MessageBoxImage.Error);
        Environment.Exit(1);
    }
}
