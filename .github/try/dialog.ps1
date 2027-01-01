# Does with the folder dialog what a user would do, and tells what is on screen after each step.
param([string]$Keys = '', [string]$Button = '', [int]$BrowserId = 0)
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  public static List<string[]> All() {
    var all = new List<string[]>();
    EnumWindows((h, p) => {
      if (!IsWindowVisible(h)) return true;
      var c = new StringBuilder(200); GetClassName(h, c, 200);
      var t = new StringBuilder(300); GetWindowText(h, t, 300);
      all.Add(new[] { h.ToString(), c.ToString(), t.ToString() });
      return true;
    }, IntPtr.Zero);
    return all;
  }
}
'@
$AE = [System.Windows.Automation.AutomationElement]
$Scope = [System.Windows.Automation.TreeScope]::Descendants

function Dialogs { [Win]::All() | Where-Object { $_[1] -eq '#32770' } }
function Show-Dialogs {
  foreach ($d in Dialogs) {
    "  dialog '$($d[2])'"
    $root = $AE::FromHandle([IntPtr][long]$d[0])
    foreach ($type in 'Edit', 'Button', 'Text') {
      $is = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$type)
      foreach ($e in $root.FindAll($Scope, $is)) {
        if ($e.Current.IsOffscreen -or -not $e.Current.Name) { continue }
        $value = ''
        $p = $null
        if ($type -eq 'Edit' -and $e.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$p)) { $value = " = '$($p.Current.Value)'" }
        "    $type '$($e.Current.Name)'$value$(if ($e.Current.HasKeyboardFocus) { ' FOCUS' })"
      }
    }
  }
}

if ($Keys) {
  $d = Dialogs | Select-Object -First 1
  if ($d) { [void][Win]::SetForegroundWindow([IntPtr][long]$d[0]); Start-Sleep -Milliseconds 300 }
  [System.Windows.Forms.SendKeys]::SendWait($Keys)
  Start-Sleep -Milliseconds 1500
  "after ${Keys}:"
}
if ($Button) {
  foreach ($w in [Win]::All() | Where-Object { $_[1] -like 'Chrome_WidgetWin*' }) {
    $root = $AE::FromHandle([IntPtr][long]$w[0])
    $is = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    foreach ($e in $root.FindAll($Scope, $is)) {
      if ($e.Current.Name -ne $Button) { continue }
      "  pressing '$Button' in '$($w[2])'"
      $e.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      Start-Sleep -Milliseconds 800
      return
    }
  }
  "  no button '$Button'"
  return
}
"  windows: $(([Win]::All() | Where-Object { $_[2] } | ForEach-Object { "$($_[1]) '$($_[2])'" }) -join '; ')"
$f = $AE::FocusedElement
if ($f) { "  focus: $($f.Current.ControlType.ProgrammaticName) '$($f.Current.Name)' id=$($f.Current.AutomationId) class=$($f.Current.ClassName)" }
Show-Dialogs
# What the browser asks itself is a window of its own, or inside of the page's.
foreach ($w in [Win]::All() | Where-Object { $_[1] -like 'Chrome_WidgetWin*' }) {
  $root = $AE::FromHandle([IntPtr][long]$w[0])
  $names = foreach ($type in 'Button', 'Text') {
    $is = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$type)
    foreach ($e in $root.FindAll($Scope, $is)) { if ($e.Current.Name -match 'pload|trust|Cancel|files') { "$type '$($e.Current.Name)'" } }
  }
  if ($names) { "  in '$($w[2])': $($names -join '; ')" }
}
