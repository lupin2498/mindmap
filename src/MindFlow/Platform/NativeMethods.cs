using System;
using System.Runtime.InteropServices;

namespace MindFlow.Platform;

internal static class NativeMethods
{
    public const int WmSettingChange = 0x001A;
    public const int WmMouseHWheel = 0x020E;

    public const int DwmUseImmersiveDarkMode = 20;
    public const int DwmCaptionColor = 35;
    public const int DwmTextColor = 36;

    public const int GeoClassNation = 16;
    public const int GeoVietnam = 251;

    public const int AnyProcess = -1;

    [DllImport("dwmapi.dll")]
    public static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);

    [DllImport("kernel32.dll")]
    public static extern int GetUserGeoID(int geoClass);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    public static extern bool AllowSetForegroundWindow(int processId);

    /// <returns>In milliseconds.</returns>
    [DllImport("user32.dll")]
    public static extern int GetDoubleClickTime();
}
