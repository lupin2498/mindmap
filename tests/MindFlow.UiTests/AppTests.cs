using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;
using MindFlow.Data;
using MindFlow.Editor;
using MindFlow.Localization;
using MindFlow.Model;
using Xunit;
using static MindFlow.UiTests.RunningApp;

[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace MindFlow.UiTests;

public sealed class AppTests : IClassFixture<CleanProfile>, IDisposable
{
    /// <summary>Before it, programs could not colour their title bar.</summary>
    private const int FirstWindows11 = 22000;

    /// <summary>What is behind everything else, in light mode.</summary>
    private static readonly Color LightPage = Color.FromRgb(0xF4, 0xF6, 0xFB);

    private readonly CleanProfile _profile;
    private readonly MapRepository _maps = new MapRepository(AppPaths.MapsFolder);

    public AppTests(CleanProfile profile)
    {
        _profile = profile;
        profile.Clean();
        new AppSettings { Language = Language.English }.Save(AppPaths.SettingsFile);
    }

    public void Dispose() => _profile.Clean();

    [Fact]
    public void Keyboard_builds_a_map()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Kế hoạch 2027 🚀");

        Input.Press(Key.Tab);
        app.Answer("Nghiên cứu");
        Input.Press(Key.Enter);
        app.Answer("Thiết kế");
        Input.Press(Key.Tab);
        app.Answer("Phác thảo");
        Becomes("Central Topic(Nghiên cứu, Thiết kế(Phác thảo))", () => Outline(doc));
        Becomes("Phác thảo", () => app.SelectedTopic);
        Screenshot("editor");

        Input.Press(Key.LeftCtrl, Key.Z);
        Becomes("Central Topic(Nghiên cứu, Thiết kế)", () => Outline(doc));
        Input.Press(Key.LeftCtrl, Key.Y);
        Becomes("Central Topic(Nghiên cứu, Thiết kế(Phác thảo))", () => Outline(doc));

        Input.Press(Key.Escape);
        Input.Press(Key.Left);
        Becomes("Central Topic", () => app.SelectedTopic);
        Input.Press(Key.Right);
        Becomes("Nghiên cứu", () => app.SelectedTopic);
        Input.Press(Key.F2);
        app.Answer("Khảo sát");
        Becomes("Central Topic(Khảo sát, Thiết kế(Phác thảo))", () => Outline(doc));
        Input.Press(Key.Delete);
        Becomes("Central Topic(Thiết kế(Phác thảo))", () => Outline(doc));
    }

    [Fact]
    public void Letters_typed_without_a_text_box_delete_nothing()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("UniKey");
        Input.Press(Key.Tab);
        app.Answer("One");
        Becomes("Central Topic(One)", () => Outline(doc));

        // This is how UniKey makes "â" of "aa". It does so wherever the user types.
        Input.Press(Key.A);
        Input.Type("·");
        Input.Press(Key.Back);
        Input.Press(Key.Back);
        Input.Type("â");
        Assert.Equal("One", app.SelectedTopic);
        Assert.Equal("Central Topic(One)", Outline(doc));

        Input.Press(Key.Left);
        Input.Press(Key.Right);
        Input.Press(Key.Back);
        Becomes("Central Topic", () => Outline(doc));
    }

    [Fact]
    public void A_key_that_stays_down_changes_a_map_once()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Held");
        Input.Hold(Key.Enter);
        Assert.Equal("Central Topic", Outline(doc));
        app.Answer("One");
        foreach (string text in new[] { "Two", "Three" })
        {
            Input.Press(Key.Enter);
            app.Answer(text);
        }

        Becomes("Central Topic(One, Two, Three)", () => Outline(doc));
        Input.Hold(Key.Delete);
        Assert.Equal("Central Topic(One, Two)", Outline(doc));
    }

    [Fact]
    public void Mouse_moves_and_rearranges_topics()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Mouse");
        foreach (string text in new[] { "One", "Two", "Three" })
        {
            Input.Press(Key.Escape);
            Input.Press(Key.Tab);
            app.Answer(text);
        }

        Becomes("Central Topic(One, Two, Three)", () => Outline(doc));
        Point start = app.TopicAt(Load(doc), "One");
        Input.Drag(start, start - new Vector(0, 90));
        Becomes(true, () => Load(doc).Root.Children[0].OffsetY < -30);
        Assert.Equal(0, Load(doc).Root.Children[0].OffsetX, 1);

        Input.Drag(app.TopicAt(Load(doc), "One"), app.TopicAt(Load(doc), "Two"));
        Becomes("Central Topic(Two(One), Three)", () => Outline(doc));

        Input.Click(app.TopicAt(Load(doc), "Three"));
        Input.Press(Key.LeftCtrl, Key.L);
        Input.Click(app.TopicAt(Load(doc), "One"));
        Becomes(1, () => Load(doc).Links.Count);
        Screenshot("link");
    }

    [Fact]
    public void Touch_drags_topics_and_pinches()
    {
        Input.ConnectTouchScreen();
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Touch");
        Input.Press(Key.Tab);
        app.Answer("One");
        Becomes("Central Topic(One)", () => Outline(doc));

        Point start = app.TopicAt(Load(doc), "One");
        Input.Swipe((start, start - new Vector(0, 90)));
        Becomes(true, () => Load(doc).Root.Children[0].OffsetY < -30);

        // One finger moves the map until the other one lands, 94 pixels away. In the end they are 160 pixels apart.
        Point center = app.TopicAt(Load(doc), "Central Topic") + new Vector(0, 100);
        Assert.Equal(140, app.Zoom);
        Input.Swipe(
            4,
            (center - new Vector(40, 0), center - new Vector(80, 0)),
            (center + new Vector(40, 0), center + new Vector(80, 0)));
        // Now and then Windows tells of a finger one step late, which makes 10% of difference.
        BecomesAbout(238, 15, () => app.Zoom);
    }

    [Fact]
    public void Exports_a_picture()
    {
        using var app = new RunningApp();
        app.CreateMap("Bản đồ: số 1");
        Input.Press(Key.Tab);
        app.Answer("Nhánh");
        BitmapSource picture = Export(app);
        Assert.StartsWith("MindFlow_Bản đồ số 1_", Path.GetFileName(_profile.Pictures().Single()));
        Screenshot("export");
        Assert.InRange(picture.PixelWidth, 500, 1500);
        Assert.True(Pixels(picture, new Int32Rect(0, 0, picture.PixelWidth, picture.PixelHeight)).Distinct().Count() > 20);
    }

    [Fact]
    public void Texts_in_the_picture_of_a_big_map_can_be_read()
    {
        var branch = new MindNode("Branch");
        for (int i = 0; i < 900; i++) branch.Children.Add(new MindNode("Topic " + i));
        MindMapDoc doc = _maps.Create("Big", "Center");
        doc.Root.Children.Add(branch);
        _maps.Save(doc);
        using var app = new RunningApp();
        Input.Press(Key.Enter);
        Becomes("Big - MindFlow", () => app.Title);

        var time = Stopwatch.StartNew();
        BitmapSource picture = Export(app);
        Report($"902 topics: {picture.PixelWidth} x {picture.PixelHeight} picture in {time.ElapsedMilliseconds} ms");
        LayoutResult layout = new MindMapLayout(new MapRenderer()).Compute(doc.Root);
        double scale = picture.PixelHeight / layout.Bounds.Height;
        Assert.InRange(scale, 0.6, 2);

        // Where the last topic has its text.
        RectD text = layout.Boxes.Last().Rect.Inflate(-6);
        int[] pixels = Pixels(picture, new Int32Rect(
            (int)((text.Left - layout.Bounds.Left) * scale),
            (int)((text.Top - layout.Bounds.Top) * scale),
            (int)(text.Width * scale),
            (int)(text.Height * scale)));
        Assert.InRange(pixels.Min(pixel => pixel & 0xFF), 0, 120);
    }

    [Fact]
    public void A_picture_has_room_for_notes_that_stick_out()
    {
        // The left side is an edge of the map, with topics that are much narrower than the note between them.
        var left = new MindNode("Left");
        for (int i = 0; i < 9; i++) left.Children.Add(new MindNode($"{i}"));
        MindMapDoc doc = _maps.Create("Notes", "Center");
        doc.Root.Children.Add(new MindNode("Right"));
        doc.Root.Children.Add(left);
        doc.Links.Add(new CrossLink(left.Children[0].Id, left.Children[8].Id, "A long note on the line between them"));
        _maps.Save(doc);
        using var app = new RunningApp();
        Input.Press(Key.Enter);
        Becomes("Notes - MindFlow", () => app.Title);

        BitmapSource picture = Export(app);
        int width = picture.PixelWidth, height = picture.PixelHeight;
        int[] edges = new[]
        {
            new Int32Rect(0, 0, width, 1),
            new Int32Rect(0, 0, 1, height),
            new Int32Rect(width - 1, 0, 1, height),
            new Int32Rect(0, height - 1, width, 1),
        }.SelectMany(edge => Pixels(picture, edge)).Distinct().ToArray();
        Assert.Equal(new[] { 0xF4F6FB }, edges);
    }

    [Fact]
    public void A_held_Enter_does_not_answer_the_question_it_opens()
    {
        _maps.Create("Old", "x");
        using var app = new RunningApp();
        Input.RightClick(app.ButtonAt("Old"));
        Input.Press(Key.Up);
        Input.Hold(Key.Enter);
        Assert.Single(_maps.List());

        app.Confirm();
        Becomes(0, () => _maps.List().Count);
    }

    [Fact]
    public void A_double_click_on_delete_only_asks()
    {
        const int count = 18;
        for (int i = 0; i < count; i++) _maps.Create("Map " + i, "x");
        using var app = new RunningApp();
        Rect[] cards = Enumerable.Range(0, count).Select(i => app.BoundsOf("Map " + i)).ToArray();

        // Where the menu has its item, seen from the click that opens it, and where the question has its button.
        // At the top left, as menus open the other way at the right and at the bottom of the screen.
        Point click = CenterOf(cards.OrderBy(card => card.Top).ThenBy(card => card.Left).First());
        Input.RightClick(click);
        Vector toItem = app.MenuItemAt("Delete") - click;
        Input.Click(click + toItem);
        app.WaitForDialog();
        Point button = FocusedPlace;
        Input.Press(Key.Escape);
        Becomes(true, () => app.IsInFront);

        // A menu that has its item right there.
        click = cards.Select(card => Nearest(card, button - toItem)).OrderBy(p => (p + toItem - button).Length).First();
        Input.RightClick(click);
        Assert.InRange((app.MenuItemAt("Delete") - button).Length, 0, 15);
        Input.DoubleClick(button);
        Thread.Sleep(1000);
        Assert.Equal(count, _maps.List().Count);
        app.WaitForDialog();
        Screenshot("question");

        Input.Click(button);
        Becomes(count - 1, () => _maps.List().Count);

        static Point Nearest(Rect card, Point p) => new Point(
            Math.Max(card.Left + 3, Math.Min(card.Right - 3, p.X)),
            Math.Max(card.Top + 3, Math.Min(card.Bottom - 3, p.Y)));
    }

    [Fact]
    public void A_double_click_on_the_button_deletes_one_topic()
    {
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("Twice");
        foreach (string text in new[] { "One", "Two" })
        {
            Input.Press(Key.Tab);
            app.Answer(text);
        }

        Becomes("Central Topic(One(Two))", () => Outline(doc));
        Input.DoubleClick(app.ButtonAt("Delete"));
        Thread.Sleep(1000);
        Assert.Equal("Central Topic(One)", Outline(doc));

        Input.Click(app.ButtonAt("Delete"));
        Becomes("Central Topic", () => Outline(doc));
    }

    [Fact]
    public void Deleting_a_map_from_its_menu_shows_at_once()
    {
        _maps.Create("Old", "x");
        Thread.Sleep(20);
        _maps.Create("New", "x");
        using var app = new RunningApp();
        Point oldCard = app.ButtonAt("Old");
        Point newCard = app.ButtonAt("New");
        Becomes(LightPage, () => PixelAt(new Point(oldCard.X, app.Bounds.Bottom - 60)));
        Becomes(false, () => PixelAt(oldCard) == LightPage);
        Screenshot("list");

        Input.RightClick(newCard);
        Input.Press(Key.Down);
        Input.Press(Key.Down);
        Screenshot("menu");
        Input.Press(Key.Enter);
        app.Confirm();

        Becomes("Old", () => string.Join(", ", _maps.List().Select(map => map.Title)));

        // Without moving the mouse, which could make a stale window draw itself again.
        Becomes(LightPage, () => PixelAt(oldCard));
    }

    [Fact]
    public void Starting_again_brings_the_window_to_the_front()
    {
        using var app = new RunningApp();
        RunBehindOtherWindow(app.Bounds, () =>
        {
            Becomes(false, () => app.IsInFront);
            Assert.Equal(0, StartAgain());
            Becomes(true, () => app.IsInFront);
        });
    }

    [Fact]
    public void Remembers_language_and_window_state()
    {
        using (var app = new RunningApp())
        {
            Input.Click(app.ButtonAt("Tiếng Việt"));
            Becomes(true, () => app.HasButton("Sơ đồ tư duy mới"));
            app.Maximize();
            Input.Settle();
            app.Close();
        }

        using (var app = new RunningApp())
        {
            Becomes(true, () => app.HasButton("Sơ đồ tư duy mới"));
            Becomes(true, () => app.IsMaximized);
            Screenshot("vietnamese");
        }
    }

    [Fact]
    public void Follows_the_dark_mode_of_Windows()
    {
        const string key = @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize";
        const string name = "AppsUseLightTheme";
        object? before = Registry.GetValue(key, name, null);
        using var app = new RunningApp();
        var page = new Point(app.Bounds.Left + 60, app.Bounds.Bottom - 60);
        try
        {
            Set(0);
            Becomes(Color.FromRgb(0x14, 0x16, 0x1C), () => PixelAt(page));
            Screenshot("dark");
            Set(1);
            Becomes(LightPage, () => PixelAt(page));
        }
        finally
        {
            if (before != null) Set((int)before);
            else Registry.CurrentUser.OpenSubKey(key.Substring(key.IndexOf('\\') + 1), writable: true)!.DeleteValue(name);
        }

        void Set(int value)
        {
            Registry.SetValue(key, name, value);
            SendMessageTimeout(new IntPtr(0xFFFF), 0x001A, IntPtr.Zero, "ImmersiveColorSet", 2, 1000, out _);
        }
    }

    [Fact]
    public void Title_bar_has_the_colour_of_the_toolbar()
    {
        using var app = new RunningApp();
        Screenshot("title-bar");
        var build = (string)Registry.GetValue(
            @"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows NT\CurrentVersion", "CurrentBuildNumber", "0");
        if (int.Parse(build) < FirstWindows11) return;
        Becomes(Color.FromRgb(0x4C, 0x6E, 0xF5), () => PixelAt(app.TitleBar));
    }

    [Fact]
    public void Big_maps_stay_fast()
    {
        MindMapDoc doc = _maps.Create("Big", "Center");
        for (int i = 0; i < 6; i++)
        {
            var branch = new MindNode("Branch " + i);
            doc.Root.Children.Add(branch);
            for (int j = 0; j < 80; j++) branch.Children.Add(new MindNode($"Topic {i}.{j} with some text"));
        }

        _maps.Save(doc);
        using var app = new RunningApp();

        TimeSpan open = Time(() => Input.Press(Key.Enter), () => app.Title == "Big - MindFlow");
        Input.Press(Key.Right);
        Input.Press(Key.Right);
        TimeSpan edit = Time(() => Input.Press(Key.Space), () => Load(doc).Root.Children.Exists(topic => topic.Collapsed));
        Screenshot("big");
        Report($"487 topics: opened in {open.TotalMilliseconds:F0} ms, changed and saved in {edit.TotalMilliseconds:F0} ms");
        Assert.InRange(open.TotalSeconds, 0, 5);
        Assert.InRange(edit.TotalSeconds, 0, 3);
    }

    private static string Outline(MindNode topic) =>
        topic.Children.Count == 0 ? topic.Text : $"{topic.Text}({string.Join(", ", topic.Children.Select(Outline))})";

    /// <summary>The colours in a part of a picture, as 0xRRGGBB.</summary>
    private static int[] Pixels(BitmapSource picture, Int32Rect part)
    {
        var pixels = new int[part.Width * part.Height];
        new FormatConvertedBitmap(picture, PixelFormats.Bgr32, null, 0).CopyPixels(part, pixels, part.Width * 4, 0);
        return pixels.Select(pixel => pixel & 0xFFFFFF).ToArray();
    }

    private static TimeSpan Time(Action start, Func<bool> isDone)
    {
        var time = Stopwatch.StartNew();
        start();
        Becomes(true, isDone);
        return time.Elapsed;
    }

    /// <summary>Has the build show a line about a test that passed.</summary>
    private static void Report(string line)
    {
        string? file = Environment.GetEnvironmentVariable("MINDFLOW_REPORT");
        if (!string.IsNullOrEmpty(file)) File.AppendAllText(file, line + Environment.NewLine);
    }

    /// <summary>Covers the app with a window of this process, which the user is then working in.</summary>
    private static void RunBehindOtherWindow(Rect place, Action action)
    {
        Dispatcher? dispatcher = null;
        using var isShown = new ManualResetEventSlim();
        var thread = new Thread(() =>
        {
            var cover = new Window
            {
                Content = "Another program",
                Left = place.Left,
                Top = place.Top,
                Width = place.Width,
                Height = place.Height,
                Topmost = true, // Or Windows may put it behind the app.
            };
            cover.ContentRendered += (_, _) => isShown.Set();
            cover.Show();
            dispatcher = cover.Dispatcher;
            Dispatcher.Run();
        });
        thread.SetApartmentState(ApartmentState.STA);
        thread.Start();
        Assert.True(isShown.Wait(Patience));
        try
        {
            Input.Click(place.TopLeft + new Vector(place.Width / 2, place.Height / 2));
            action();
        }
        finally
        {
            dispatcher!.InvokeShutdown();
            thread.Join();
        }
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessageTimeout(
        IntPtr window, int message, IntPtr wParam, string lParam, int flags, int timeout, out IntPtr result);

    /// <summary>Has the app make the first picture of the map that is open.</summary>
    private BitmapSource Export(RunningApp app)
    {
        Input.Press(Key.LeftCtrl, Key.E);
        Becomes(true, () => app.HasButton("Open folder"));
        using FileStream stream = File.OpenRead(_profile.Pictures().Single());
        return BitmapFrame.Create(stream, BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
    }

    private string Outline(MindMapDoc doc) => Outline(Load(doc).Root);

    private MindMapDoc Load(MindMapDoc doc)
    {
        MindMapDoc? now = null;
        Becomes(true, () => (now = _maps.Load(doc.Id)) != null);
        return now!;
    }
}
