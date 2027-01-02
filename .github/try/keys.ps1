# Clicks and types into the browser window like a mouse and a keyboard would.
param([string]$Text = '', [int]$X = -1, [int]$Y = -1, [int]$Gap = 90)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Text; using System.Threading; using System.Runtime.InteropServices;
public static class Hands {
  [StructLayout(LayoutKind.Sequential)] public struct Key { public ushort vk, scan; public uint flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Sequential)] public struct Mouse { public int x, y; public uint data, flags, time; public IntPtr extra; }
  [StructLayout(LayoutKind.Explicit)] public struct Input { [FieldOffset(0)] public uint type; [FieldOffset(8)] public Key key; [FieldOffset(8)] public Mouse mouse; }
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint n, Input[] inputs, int size);
  [DllImport("user32.dll")] static extern uint MapVirtualKey(uint code, uint type);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern short VkKeyScan(char c);
  [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
  static string Title(IntPtr h) { var s = new StringBuilder(300); GetWindowText(h, s, 300); return s.ToString(); }
  static void Send(Input input) { if (SendInput(1, new[] { input }, Marshal.SizeOf(typeof(Input))) != 1) throw new Exception("SendInput " + Marshal.GetLastWin32Error()); }
  static void Press(ushort vk, uint flags) { Send(new Input { type = 1, key = new Key { vk = vk, scan = (ushort)MapVirtualKey(vk, 0), flags = flags } }); }
  public static string ToFront(string part) {
    EnumWindows((h, p) => { if (!IsWindowVisible(h) || !Title(h).Contains(part)) return true; SetForegroundWindow(h); return false; }, IntPtr.Zero);
    Thread.Sleep(300);
    return Title(GetForegroundWindow());
  }
  public static void Click(int x, int y) {
    SetCursorPos(x, y); Thread.Sleep(100);
    Send(new Input { type = 0, mouse = new Mouse { flags = 2 } }); Thread.Sleep(40);
    Send(new Input { type = 0, mouse = new Mouse { flags = 4 } }); Thread.Sleep(700);
  }
  public static void Type(string text, int gap) {
    foreach (var c in text) {
      if (c == '^') { Press(0x11, 0); Press(0x10, 0); Thread.Sleep(40); Press(0x10, 2); Press(0x11, 2); Thread.Sleep(300); continue; } // Ctrl+Shift
      var vk = (ushort)(c == '\n' ? 0x0D : VkKeyScan(c) & 0xFF);
      Press(vk, 0); Thread.Sleep(25); Press(vk, 2); Thread.Sleep(gap);
    }
  }
}
'@
"front: $([Hands]::ToFront('MindFlow'))"
if ($X -ge 0) { [Hands]::Click($X, $Y) }
if ($Text) { [Hands]::Type($Text.Replace('\n', "`n"), $Gap) }
