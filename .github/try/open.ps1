# What Windows knows about the app that opens .json files, and what happens if it opens one like "Open with" does.
param([string]$File = '', [string]$Press = '')
. "$PSScriptRoot/win.ps1"
if ($Press) { Press $Press; Show-Browser; return }
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Shell {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
  struct Info {
    public int cbSize; public uint fMask; public IntPtr hwnd; public string lpVerb; public string lpFile; public string lpParameters;
    public string lpDirectory; public int nShow; public IntPtr hInstApp; public IntPtr lpIDList; public string lpClass;
    public IntPtr hkeyClass; public uint dwHotKey; public IntPtr hIcon; public IntPtr hProcess;
  }
  [DllImport("shell32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool ShellExecuteEx(ref Info info);
  public static string Open(string file, string id) {
    var info = new Info { fMask = 0x101, lpFile = file, lpClass = id, nShow = 1 };
    info.cbSize = Marshal.SizeOf(typeof(Info));
    return ShellExecuteEx(ref info) ? "opened" : "error " + Marshal.GetLastWin32Error();
  }
}
'@
$classes = 'HKCU:\Software\Classes'
$ids = @()
if (Test-Path "$classes\.json\OpenWithProgids") { $ids = (Get-Item "$classes\.json\OpenWithProgids").Property }
"  OpenWithProgids: $($ids -join ', ')"
foreach ($id in $ids) {
  $about = Get-ItemProperty "$classes\$id\Application" -ErrorAction SilentlyContinue
  "  $id '$($about.ApplicationName)' $($about.AppUserModelID)"
  if (-not $File) { continue }
  "  $([Shell]::Open($File, $id)) with $id"
  Start-Sleep -Seconds 5
}
Get-CimInstance Win32_Process -Filter "Name = 'msedge.exe' or Name = 'chrome.exe'" |
  Where-Object { $_.CommandLine -match 'app-id|single-argument' -and $_.CommandLine -notmatch '--type=' } |
  ForEach-Object { "  process: $($_.CommandLine)" }
Show-Browser
