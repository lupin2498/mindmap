using System;
using System.Diagnostics;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Input;
using System.Windows.Media;
using MindFlow.Data;
using MindFlow.Editor;
using MindFlow.Model;
using Xunit;

namespace MindFlow.UiTests;

/// <summary>MindFlow in its own process, as the user has it on screen.</summary>
internal sealed class RunningApp : IDisposable
{
    /// <summary>The machines of GitHub are ten times slower now and then.</summary>
    public static readonly TimeSpan Patience = TimeSpan.FromSeconds(30);

    /// <summary>The installed app, if the environment names it, or else the one built together with the tests.</summary>
    private static readonly string Exe =
        Environment.GetEnvironmentVariable("MINDFLOW_EXE") ?? typeof(App).Assembly.Location;

    private readonly Process _process;

    public RunningApp()
        : this(Process.Start(Exe))
    {
    }

    /// <param name="process">MindFlow, started by something else.</param>
    public RunningApp(Process process)
    {
        _process = process;
        try
        {
            Window = WindowOf(process);

            // Windows keeps the focus from a program that no user has started, so take it with a click on the title bar.
            Input.Click(TitleBar);
            Becomes(true, () => IsInFront);
        }
        catch
        {
            Dispose();
            throw;
        }
    }

    public IntPtr Window { get; }

    public Rect Bounds => AutomationElement.FromHandle(Window).Current.BoundingRectangle;

    /// <summary>An empty spot on the title bar.</summary>
    public Point TitleBar => Bounds.TopLeft + new Vector(Bounds.Width / 2, 12);

    public string Title => AutomationElement.FromHandle(Window).Current.Name;

    public string SelectedTopic => Map.Current.Name;

    /// <summary>In percent, as the app shows it.</summary>
    public int Zoom => int.Parse(Element("ZoomButton").Current.Name.TrimEnd('%'));

    public bool IsMaximized => IsZoomed(Window);

    public bool IsInFront => GetForegroundWindow() == Window;

    /// <summary>The middle of what has the keyboard focus, in any window. With a menu open, that is still the window.</summary>
    public static Point FocusedPlace => CenterOf(AutomationElement.FocusedElement.Current.BoundingRectangle);

    private AutomationElement Map => Element("Map");

    /// <summary>Waits until something is as expected.</summary>
    public static void Becomes<T>(T expected, Func<T> actual) =>
        WaitUntil(actual, now => Equals(expected, now), now => Assert.Equal(expected, now));

    /// <summary>Waits until a number is close to the expected one.</summary>
    public static void BecomesAbout(double expected, double tolerance, Func<double> actual) =>
        WaitUntil(
            actual,
            now => Math.Abs(now - expected) <= tolerance,
            now => Assert.Equal(expected, now, tolerance));

    /// <summary>Waits for the main window of a program and puts it above all others.</summary>
    public static IntPtr WindowOf(Process process)
    {
        IntPtr window = IntPtr.Zero;
        Becomes(true, () =>
        {
            process.Refresh();
            window = process.MainWindowHandle;
            return window != IntPtr.Zero;
        });
        SetWindowPos(window, new IntPtr(-1), 0, 0, 0, 0, KeepPlaceAndSize);
        SetWindowPos(window, new IntPtr(-2), 0, 0, 0, 0, KeepPlaceAndSize);
        return window;
    }

    /// <summary>Starts MindFlow while it is running already.</summary>
    /// <returns>Its exit code.</returns>
    public static int StartAgain()
    {
        using Process second = Process.Start(Exe);
        Assert.True(second.WaitForExit((int)Patience.TotalMilliseconds));
        return second.ExitCode;
    }

    /// <summary>The middle of the button or map card with this name.</summary>
    public Point ButtonAt(string name) => ButtonAt(Window, name);

    public static Point ButtonAt(IntPtr window, string name) => CenterOf(BoundsOf(window, ControlType.Button, name));

    /// <summary>The place of the button or map card with this name.</summary>
    public Rect BoundsOf(string name) => BoundsOf(Window, ControlType.Button, name);

    /// <summary>The middle of an item in the menu that opens now.</summary>
    public Point MenuItemAt(string name) => CenterOf(BoundsOf(Window, ControlType.MenuItem, name));

    public bool HasButton(string name) => Find(Window, ControlType.Button, name) != null;

    /// <summary>Waits for the dialog that opens now.</summary>
    public void WaitForDialog()
    {
        Becomes(true, () =>
        {
            GetWindowThreadProcessId(GetForegroundWindow(), out int process);
            return !IsInFront && process == _process.Id;
        });
        Input.Settle();
    }

    /// <summary>Types into the dialog that opens now and confirms it.</summary>
    public void Answer(string text)
    {
        WaitForDialog();
        Input.Type(text);
        Confirm();
    }

    public void Confirm()
    {
        WaitForDialog();
        Input.Press(Key.Enter);
        Becomes(true, () => IsInFront);
        Input.Settle();
    }

    public MindMapDoc CreateMap(string title)
    {
        var maps = new MapRepository(AppPaths.MapsFolder);
        int count = maps.List().Count;
        Input.Press(Key.LeftCtrl, Key.N);
        Answer(title);
        Becomes(count + 1, () => maps.List().Count);
        Becomes($"{title} - MindFlow", () => Title);
        return maps.Load(maps.List()[0].Id)!;
    }

    /// <summary>Fits the map to the screen and works out where a topic is then, the way the app does.</summary>
    /// <param name="doc">Exactly what the app shows.</param>
    /// <param name="text">What the topic says.</param>
    public Point TopicAt(MindMapDoc doc, string text)
    {
        Rect canvas = Map.Current.BoundingRectangle;
        double scale = GetDpiForWindow(Window) / 96.0;

        LayoutResult layout = new MindMapLayout(new MapRenderer { PixelsPerDip = scale }).Compute(doc.Root);
        var viewport = new Viewport();
        viewport.Fit(layout.Bounds, new SizeD(canvas.Width / scale, canvas.Height / scale));

        int before = Zoom;
        Input.Press(Key.LeftCtrl, Key.OemMinus);
        Becomes(true, () => Zoom != before);
        Input.Press(Key.LeftCtrl, Key.D0);
        Becomes((int)Math.Round(viewport.Scale * 100), () => Zoom);

        PointD p = viewport.ToScreen(layout.Boxes.Single(box => box.Node.Text == text).Rect.Center);
        return new Point(canvas.Left + p.X * scale, canvas.Top + p.Y * scale);
    }

    public void Maximize() => ShowWindow(Window, 3);

    public void Close()
    {
        Input.Press(Key.LeftAlt, Key.F4);
        Assert.True(_process.WaitForExit((int)Patience.TotalMilliseconds));
    }

    public static Color PixelAt(Point p)
    {
        using System.Drawing.Bitmap pixel = Capture(p, 1, 1);
        System.Drawing.Color color = pixel.GetPixel(0, 0);
        return Color.FromRgb(color.R, color.G, color.B);
    }

    /// <summary>Keeps a picture of the screen, if the environment names a folder for them.</summary>
    public static void Screenshot(string name)
    {
        string? folder = Environment.GetEnvironmentVariable("MINDFLOW_SCREENSHOTS");
        if (string.IsNullOrEmpty(folder)) return;
        Directory.CreateDirectory(folder);
        using System.Drawing.Bitmap screen = Capture(
            default, (int)SystemParameters.PrimaryScreenWidth, (int)SystemParameters.PrimaryScreenHeight);
        screen.Save(Path.Combine(folder, name + ".png"), ImageFormat.Png);
    }

    public void Dispose()
    {
        if (!_process.HasExited)
        {
            _process.Kill();
            _process.WaitForExit();
        }

        _process.Dispose();
    }

    private static System.Drawing.Bitmap Capture(Point p, int width, int height)
    {
        var bitmap = new System.Drawing.Bitmap(width, height);
        using System.Drawing.Graphics graphics = System.Drawing.Graphics.FromImage(bitmap);
        graphics.CopyFromScreen((int)p.X, (int)p.Y, 0, 0, bitmap.Size);
        return bitmap;
    }

    public static Point CenterOf(Rect r) => new Point(r.Left + r.Width / 2, r.Top + r.Height / 2);

    private AutomationElement Element(string id) => AutomationElement.FromHandle(Window)
        .FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.AutomationIdProperty, id));

    private static void WaitUntil<T>(Func<T> actual, Func<T, bool> isRight, Action<T> fail)
    {
        var time = Stopwatch.StartNew();
        T now;
        while (!isRight(now = actual()))
        {
            if (time.Elapsed > Patience)
            {
                Screenshot($"failure-{DateTime.Now:HHmmss}");
                fail(now);
            }

            Thread.Sleep(30);
        }
    }

    private static Rect BoundsOf(IntPtr window, ControlType type, string name)
    {
        Becomes(true, () => Find(window, type, name) is { } element && element.Current.IsEnabled);
        return Find(window, type, name)!.Current.BoundingRectangle;
    }

    private static AutomationElement? Find(IntPtr window, ControlType type, string name) =>
        AutomationElement.FromHandle(window).FindFirst(TreeScope.Descendants, new AndCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty, type),
            new PropertyCondition(AutomationElement.NameProperty, name)));

    private const int KeepPlaceAndSize = 0x0001 | 0x0002;

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern int GetWindowThreadProcessId(IntPtr window, out int processId);

    [DllImport("user32.dll")]
    private static extern int GetDpiForWindow(IntPtr window);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool IsZoomed(IntPtr window);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int width, int height, int flags);
}
