using System.Globalization;
using Microsoft.Win32;
using MindFlow.Localization;

namespace MindFlow.Platform;

/// <summary>The user's choices in Windows that the app follows.</summary>
public static class WindowsPreferences
{
    private const string ThemeKey = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";

    public static bool IsDarkMode => Registry.GetValue(ThemeKey, "AppsUseLightTheme", 1) is 0;

    /// <summary>Vietnamese if Windows is in Vietnamese or set up for Vietnam, even with English menus.</summary>
    public static Language Language =>
        CultureInfo.CurrentUICulture.TwoLetterISOLanguageName == "vi"
        || CultureInfo.CurrentCulture.TwoLetterISOLanguageName == "vi"
        || NativeMethods.GetUserGeoID(NativeMethods.GeoClassNation) == NativeMethods.GeoVietnam
            ? Language.Vietnamese
            : Language.English;
}
