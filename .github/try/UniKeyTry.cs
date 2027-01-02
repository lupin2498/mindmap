using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Input;
using Microsoft.Win32;
using MindFlow.Data;
using MindFlow.Localization;
using MindFlow.Model;
using Xunit;
using static MindFlow.UiTests.RunningApp;

namespace MindFlow.UiTests;

/// <summary>Types with the real UniKey, with and without a text box.</summary>
public sealed class UniKeyTry : IClassFixture<CleanProfile>, IDisposable
{
    private readonly CleanProfile _profile;
    private readonly MapRepository _maps = new MapRepository(AppPaths.MapsFolder);
    private Process? _uniKey;

    public UniKeyTry(CleanProfile profile)
    {
        _profile = profile;
        profile.Clean();
        new AppSettings { Language = Language.English }.Save(AppPaths.SettingsFile);
    }

    public void Dispose()
    {
        if (_uniKey != null)
        {
            _uniKey.Kill();
            _uniKey.WaitForExit();
            _uniKey.Dispose();
        }

        _profile.Clean();
    }

    [Theory]
    [InlineData(0)]
    [InlineData(1)]
    [Trait("Stage", "UniKey")]
    public void Letters_delete_nothing(int useClipboard)
    {
        using (RegistryKey key = Registry.CurrentUser.CreateSubKey(@"Software\PkLong\UniKey"))
        {
            key.SetValue("ShowDlg", 0);
            key.SetValue("UseUnicodeClipboard", useClipboard);
        }

        string mode = useClipboard == 1 ? "clipboard" : "normal";
        _uniKey = Process.Start(Environment.GetEnvironmentVariable("UNIKEY_EXE")!);
        Thread.Sleep(3000);
        using var app = new RunningApp();
        MindMapDoc doc = app.CreateMap("UniKey");

        // In a text box first, to see that UniKey is on.
        string typed = "";
        for (int attempt = 0; attempt < 3 && typed != "đường"; attempt++)
        {
            if (attempt > 0) Input.Press(Key.LeftCtrl, Key.LeftShift);
            Input.Press(Key.Enter);
            app.WaitForDialog();
            TypeKeys("dduwowngf");
            Input.Press(Key.Enter);
            Becomes(true, () => app.IsInFront);
            Input.Settle();
            typed = _maps.Load(doc.Id)!.Root.Children.Last().Text;
            Log($"{mode}, text box: {typed}");
        }

        Assert.Equal("đường", typed);
        var lost = new List<string>();
        foreach (string text in new[] { "aa", "aas", "dduwowngf", "nghieengf", "toois" })
        {
            Input.Press(Key.Enter);
            app.Answer("T-" + text);
            string before = State();
            TypeKeys(text);
            Thread.Sleep(500);
            string after = State();
            Log($"{mode}, {(before == after ? "kept" : "LOST")} with {text}: {before} -> {after}");
            if (before != after) lost.Add(text);
        }

        Input.Press(Key.Left);
        Input.Press(Key.Right);
        string selected = app.SelectedTopic;
        int count = _maps.Load(doc.Id)!.Root.Children.Count;
        TypeKeys("\b");
        Becomes(count - 1, () => _maps.Load(doc.Id)!.Root.Children.Count);
        Log($"{mode}, Backspace deleted {selected} after it was selected with the arrow keys");
        Assert.Empty(lost);

        string State() => string.Join(", ", _maps.Load(doc.Id)!.Root.Children.Select(child => child.Text)) + " / " + app.SelectedTopic;
    }

    private static void Log(string line) =>
        File.AppendAllText(Environment.GetEnvironmentVariable("MINDFLOW_REPORT")!, line + Environment.NewLine);

    /// <summary>With scan codes, like a keyboard.</summary>
    private static void TypeKeys(string text)
    {
        foreach (char c in text)
        {
            Send(c == '\b' ? (ushort)8 : (ushort)char.ToUpperInvariant(c), 0);
            Thread.Sleep(25);
            Send(c == '\b' ? (ushort)8 : (ushort)char.ToUpperInvariant(c), 2);
            Thread.Sleep(90);
        }

        Input.Settle();
    }

    private static void Send(ushort key, uint flags)
    {
        var input = new KeyInput { Type = 1, Key = key, Scan = (ushort)MapVirtualKey(key, 0), Flags = flags };
        if (SendInput(1, new[] { input }, Marshal.SizeOf<KeyInput>()) != 1) throw new Win32Exception();
    }

    [DllImport("user32.dll", SetLastError = true)]
    private static extern uint SendInput(uint count, KeyInput[] inputs, int size);

    [DllImport("user32.dll")]
    private static extern uint MapVirtualKey(uint code, uint type);

    /// <summary>INPUT for a key, on 64 bits.</summary>
    [StructLayout(LayoutKind.Explicit, Size = 40)]
    private struct KeyInput
    {
        [FieldOffset(0)]
        public uint Type;

        [FieldOffset(8)]
        public ushort Key;

        [FieldOffset(10)]
        public ushort Scan;

        [FieldOffset(12)]
        public uint Flags;

        [FieldOffset(16)]
        public uint Time;

        [FieldOffset(24)]
        public IntPtr Extra;
    }
}
