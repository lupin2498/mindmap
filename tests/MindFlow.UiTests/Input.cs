using System;
using System.ComponentModel;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows;
using System.Windows.Input;

namespace MindFlow.UiTests;

/// <summary>Input that Windows cannot tell from a user's. Points are in screen pixels.</summary>
internal static class Input
{
    private const int Steps = 12;
    private static readonly TimeSpan StepTime = TimeSpan.FromMilliseconds(15);

    /// <summary>Presses the keys together, such as Ctrl and N.</summary>
    public static void Press(params Key[] keys)
    {
        foreach (Key key in keys) Send(KeyEvent(key, 0));
        foreach (Key key in keys.Reverse()) Send(KeyEvent(key, KeyUp));
        Settle();
    }

    /// <summary>Keeps a key down for a second. Like a keyboard, sends it again and again after a moment.</summary>
    public static void Hold(Key key)
    {
        Send(KeyEvent(key, 0));
        Thread.Sleep(500);
        for (int i = 0; i < 15; i++)
        {
            Send(KeyEvent(key, 0));
            Thread.Sleep(33);
        }

        Send(KeyEvent(key, KeyUp));
        Settle();
    }

    public static void Type(string text)
    {
        foreach (char c in text)
        {
            Send(CharEvent(c, 0));
            Send(CharEvent(c, KeyUp));
        }

        Settle();
    }

    public static void Click(Point p)
    {
        Move(p);
        Send(MouseEvent(LeftDown), MouseEvent(LeftUp));
        Settle();
    }

    public static void DoubleClick(Point p)
    {
        Move(p);
        Send(MouseEvent(LeftDown), MouseEvent(LeftUp));
        Thread.Sleep(200);
        Send(MouseEvent(LeftDown), MouseEvent(LeftUp));
        Settle();
    }

    public static void RightClick(Point p)
    {
        Move(p);
        Send(MouseEvent(RightDown), MouseEvent(RightUp));
        Settle();
    }

    public static void Drag(Point from, Point to)
    {
        Move(from);
        Send(MouseEvent(LeftDown));
        for (int i = 1; i <= Steps; i++) Move(Between(from, to, i));
        Send(MouseEvent(LeftUp));
        Settle();
    }

    /// <summary>Has Windows act as if there were a touch screen. Programs look for one when they start.</summary>
    public static void ConnectTouchScreen() => Check(InitializeTouchInjection(10, 3));

    /// <summary>Moves one or more fingers at the same time.</summary>
    public static void Swipe(params (Point From, Point To)[] fingers) => Swipe(0, fingers);

    /// <param name="delay">How many steps each finger is on its way before the next one lands.</param>
    /// <param name="fingers">Where they land and where they go.</param>
    public static void Swipe(int delay, params (Point From, Point To)[] fingers)
    {
        // Other programs must not hold the fingers up. Windows takes one that rests for a right click.
        Thread.CurrentThread.Priority = ThreadPriority.Highest;
        int last = Steps + delay * (fingers.Length - 1);
        for (int step = 0; step <= last; step++) Touch(step, isEnd: false);
        Touch(last, isEnd: true);
        Thread.CurrentThread.Priority = ThreadPriority.Normal;
        Settle();

        void Touch(int step, bool isEnd)
        {
            TouchContact[] contacts = fingers
                .Select((finger, id) =>
                {
                    int own = step - id * delay;
                    Point p = Between(finger.From, finger.To, Math.Min(own, Steps));
                    int flags = isEnd ? PointerUp : (own == 0 ? PointerDown : PointerUpdate) | InRange | InContact;
                    return (own, new TouchContact { Type = 2, Id = id, Flags = flags, X = (int)p.X, Y = (int)p.Y });
                })
                .Where(contact => contact.own >= 0)
                .Select(contact => contact.Item2)
                .ToArray();
            Check(InjectTouchInput(contacts.Length, contacts));
            Thread.Sleep(StepTime);
        }
    }

    /// <summary>Gives the app time to react.</summary>
    public static void Settle() => Thread.Sleep(150);

    private static Point Between(Point from, Point to, int step) => from + (to - from) * step / Steps;

    private static void Move(Point p)
    {
        NativeInput move = MouseEvent(MouseMove | Absolute);
        move.Data.Mouse.X = (int)((p.X + 0.5) * 65536 / GetSystemMetrics(0));
        move.Data.Mouse.Y = (int)((p.Y + 0.5) * 65536 / GetSystemMetrics(1));
        Send(move);
        Thread.Sleep(StepTime);
    }

    private static NativeInput MouseEvent(int flags)
    {
        var input = new NativeInput { Type = 0 };
        input.Data.Mouse.Flags = flags;
        return input;
    }

    private static NativeInput KeyEvent(Key key, int flags)
    {
        var input = new NativeInput { Type = 1 };
        input.Data.Keyboard.Key = (short)KeyInterop.VirtualKeyFromKey(key);
        input.Data.Keyboard.Flags = flags;
        return input;
    }

    private static NativeInput CharEvent(char c, int flags)
    {
        var input = new NativeInput { Type = 1 };
        input.Data.Keyboard.Scan = (short)c;
        input.Data.Keyboard.Flags = flags | Unicode;
        return input;
    }

    private static void Send(params NativeInput[] inputs) =>
        Check(SendInput(inputs.Length, inputs, Marshal.SizeOf<NativeInput>()) == inputs.Length);

    private static void Check(bool succeeded)
    {
        if (!succeeded) throw new Win32Exception();
    }

    private const int KeyUp = 0x0002;
    private const int Unicode = 0x0004;

    private const int MouseMove = 0x0001;
    private const int LeftDown = 0x0002;
    private const int LeftUp = 0x0004;
    private const int RightDown = 0x0008;
    private const int RightUp = 0x0010;
    private const int Absolute = 0x8000;

    private const int InRange = 0x00002;
    private const int InContact = 0x00004;
    private const int PointerDown = 0x10000;
    private const int PointerUpdate = 0x20000;
    private const int PointerUp = 0x40000;

    [DllImport("user32.dll", SetLastError = true)]
    private static extern int SendInput(int count, NativeInput[] inputs, int size);

    [DllImport("user32.dll")]
    private static extern int GetSystemMetrics(int index);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool InitializeTouchInjection(int maxCount, int feedback);

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool InjectTouchInput(int count, TouchContact[] contacts);

    [StructLayout(LayoutKind.Sequential)]
    private struct NativeInput
    {
        public int Type;
        public InputData Data;
    }

    [StructLayout(LayoutKind.Explicit)]
    private struct InputData
    {
        [FieldOffset(0)]
        public MouseData Mouse;

        [FieldOffset(0)]
        public KeyboardData Keyboard;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MouseData
    {
        public int X;
        public int Y;
        public int Wheel;
        public int Flags;
        public int Time;
        public IntPtr Extra;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct KeyboardData
    {
        public short Key;
        public short Scan;
        public int Flags;
        public int Time;
        public IntPtr Extra;
    }

    /// <summary>POINTER_TOUCH_INFO, with the parts that stay zero lumped together.</summary>
    [StructLayout(LayoutKind.Sequential)]
    private struct TouchContact
    {
        public int Type;
        public int Id;
        public int Frame;
        public int Flags;
        public IntPtr Device;
        public IntPtr Window;
        public int X;
        public int Y;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 10)]
        public int[] LocationsTimeAndHistory;
        public long PerformanceCount;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 14)]
        public int[] ButtonAndContactArea;
    }
}
