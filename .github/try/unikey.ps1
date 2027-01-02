# Starts UniKey, sets "Always use clipboard for unicode" in its own dialog, and shows what it saves.
param([string]$Exe, [string]$Clipboard = 'Off')
$ErrorActionPreference = 'Stop'
Add-Type @'
using System; using System.Collections.Generic; using System.Runtime.InteropServices; using System.Text;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, Each e, IntPtr p);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint process);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern int GetDlgCtrlID(IntPtr h);
  [DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  public class Part { public IntPtr Handle; public int Id; public string Class, Text; public bool IsVisible, IsOn; }
  static Part Look(IntPtr h) {
    var text = new StringBuilder(300); var name = new StringBuilder(100);
    GetWindowText(h, text, 300); GetClassName(h, name, 100);
    return new Part { Handle = h, Id = GetDlgCtrlID(h), Class = name.ToString(), Text = text.ToString(), IsVisible = IsWindowVisible(h), IsOn = SendMessage(h, 0xF0, IntPtr.Zero, IntPtr.Zero) != IntPtr.Zero };
  }
  public static Part[] PartsOf(int process) {
    var parts = new List<Part>();
    EnumWindows((h, p) => {
      uint owner; GetWindowThreadProcessId(h, out owner);
      if (owner == process && IsWindowVisible(h)) EnumChildWindows(h, (child, q) => { parts.Add(Look(child)); return true; }, IntPtr.Zero);
      return true;
    }, IntPtr.Zero);
    return parts.ToArray();
  }
  public static void Click(IntPtr h) { PostMessage(h, 0xF5, IntPtr.Zero, IntPtr.Zero); }
}
'@
$settings = 'HKCU:\Software\PkLong\UniKey'
Get-Process UniKeyNT -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 1
New-Item $settings -Force | Out-Null
Set-ItemProperty $settings ShowDlg 1 -Type DWord
$process = Start-Process $Exe -PassThru
Start-Sleep 4
function Parts { [Win]::PartsOf($process.Id) }
function Push($part) { [Win]::Click($part.Handle); Start-Sleep 1 }

Push (Parts | Where-Object Id -eq 1023) # Expand
$option = Parts | Where-Object Text -match 'lipboard' | Select-Object -First 1
if ($option -and ($option.IsOn -ne ($Clipboard -eq 'On'))) { Push $option }
$shown = (Parts | Where-Object Class -match 'Button' | ForEach-Object { "$($_.Id) $($_.Text) $(if ($_.IsOn) { 'ON' }) $(if (!$_.IsVisible) { 'hidden' })" }) -join "`n"
Push (Parts | Where-Object Id -eq 1) # Close
$saved = (Get-ItemProperty $settings).PSObject.Properties | Where-Object Name -notlike 'PS*' | ForEach-Object { "$($_.Name)=$($_.Value)" }
$text = "saved: $($saved -join ', '); still open: $(@(Parts).Count)`n$shown"
"::notice title=UniKey set to $Clipboard::$($text -replace '%', '%25' -replace "`r", '' -replace "`n", '%0A')"
if (!(Get-Process UniKeyNT -ErrorAction SilentlyContinue)) { throw 'UniKey is not running any more.' }
