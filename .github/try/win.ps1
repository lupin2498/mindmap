Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
Add-Type @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class Win {
  delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll")] static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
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
function Of([string]$type, $window) {
  $is = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::$type)
  $AE::FromHandle([IntPtr][long]$window[0]).FindAll([System.Windows.Automation.TreeScope]::Descendants, $is)
}
function Browser-Windows { [Win]::All() | Where-Object { $_[1] -like 'Chrome_WidgetWin*' } }
function Show-Browser {
  foreach ($w in Browser-Windows) {
    $texts = foreach ($e in Of 'Text' $w) { if ($e.Current.Name) { "'$($e.Current.Name)'" } }
    $buttons = @(Of 'Button' $w | Where-Object { $_.Current.Name -match 'Open|Allow|Undo|Hoàn tác' } | ForEach-Object { $_.Current.Name })
    $line = "  window '$($w[2])': $(($texts | Select-Object -First 12) -join ' ')"
    "$($line.Substring(0, [Math]::Min(260, $line.Length))) [$($buttons -join ', ')]"
  }
}
function Press([string]$name) {
  foreach ($w in Browser-Windows) {
    foreach ($e in Of 'Button' $w) {
      if ($e.Current.Name -ne $name) { continue }
      "  pressing '$name' in '$($w[2])'"
      $e.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
      Start-Sleep -Seconds 2
      return
    }
  }
  "  no button '$name'"
}
