using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;
using Xunit;

namespace MindFlow.UiTests;

/// <summary>Temporary: finds out what WPF sees of injected touches on the build machines.</summary>
public sealed class ProbeTests
{
    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void Touch(bool capture)
    {
        var log = new StringBuilder();
        string last = "";
        void Log(string text)
        {
            lock (log)
            {
                if (text == last) return;
                last = text;
                log.Append(text).Append(' ');
            }
        }

        Log($"capture={capture} digitizer={GetSystemMetrics(94)} touches={GetSystemMetrics(95)}");
        Input.ConnectTouchScreen();
        Thread.Sleep(500);
        Log($"after: digitizer={GetSystemMetrics(94)} touches={GetSystemMetrics(95)}");
        using var isShown = new ManualResetEventSlim();
        Window? window = null;
        var thread = new Thread(() =>
        {
            var area = new Border { Background = Brushes.White };
            window = new Window { Content = area, Left = 100, Top = 100, Width = 600, Height = 400, Topmost = true };
            area.StylusDown += (_, _) => Log("StylusDown");
            area.StylusUp += (_, _) => Log("StylusUp");
            area.TouchDown += (_, e) => { Log("TouchDown"); if (capture) area.CaptureTouch(e.TouchDevice); };
            area.TouchMove += (_, _) => Log("TouchMove");
            area.TouchUp += (_, _) => Log("TouchUp");
            area.MouseDown += (_, e) => Log($"MouseDown({e.ChangedButton},{(e.StylusDevice == null ? "mouse" : "stylus")})");
            area.MouseMove += (_, e) => Log($"MouseMove({e.LeftButton},{(e.StylusDevice == null ? "mouse" : "stylus")})");
            area.MouseUp += (_, e) => Log($"MouseUp({e.ChangedButton})");
            window.ContentRendered += (_, _) =>
            {
                Log($"tablets={Tablet.TabletDevices.Count}[{string.Join(",", Tablet.TabletDevices.Cast<TabletDevice>().Select(t => t.Type))}]");
                isShown.Set();
            };
            window.Show();
            Dispatcher.Run();
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        Assert.True(isShown.Wait(8000));
        Thread.Sleep(1000);
        Input.Click(new Point(400, 112));
        Input.Swipe((new Point(300, 300), new Point(400, 300)));
        Thread.Sleep(1000);
        window!.Dispatcher.Invoke(() => Log($"tablets={Tablet.TabletDevices.Count}"));
        Log($"wisptis={Process.GetProcessesByName("wisptis").Length}");
        window.Dispatcher.InvokeShutdown();
        thread.Join();
        string? file = Environment.GetEnvironmentVariable("MINDFLOW_REPORT");
        if (!string.IsNullOrEmpty(file)) File.AppendAllText(file, log + Environment.NewLine);
    }

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);
}
