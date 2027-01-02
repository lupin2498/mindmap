# Starts UniKey, sets "Always use clipboard for unicode" in its own dialog, and shows what it saves.
param([string]$Exe, [string]$Clipboard = 'Off')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$A = [System.Windows.Automation.AutomationElement]
$everything = [System.Windows.Automation.Condition]::TrueCondition
$settings = 'HKCU:\Software\PkLong\UniKey'
function Note($text) { "::notice title=UniKey set to $Clipboard::$($text -replace '%', '%25' -replace "`r", '' -replace "`n", '%0A')" }

Get-Process UniKeyNT -ErrorAction SilentlyContinue | Stop-Process -Force
Start-Sleep 1
New-Item $settings -Force | Out-Null
Set-ItemProperty $settings ShowDlg 1 -Type DWord
$process = Start-Process $Exe -PassThru
Start-Sleep 4

function Parts {
  $own = New-Object System.Windows.Automation.PropertyCondition($A::ProcessIdProperty, $process.Id)
  foreach ($window in $A::RootElement.FindAll('Children', $own)) {
    $window
    foreach ($part in $window.FindAll('Descendants', $everything)) { $part }
  }
}
function Show($parts) {
  ($parts | ForEach-Object {
    $state = $null
    if ($_.TryGetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern, [ref]$state)) { $state = $state.Current.ToggleState }
    "$($_.Current.ControlType.ProgrammaticName -replace 'ControlType\.') `"$($_.Current.Name)`" $($_.Current.AutomationId) $state"
  }) -join "`n"
}
function Push($name) {
  $button = Parts | Where-Object { $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' -and $_.Current.Name -match $name } | Select-Object -First 1
  if (!$button) { return $false }
  $button.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke()
  Start-Sleep 1
  $true
}

$option = Parts | Where-Object { $_.Current.Name -match 'lipboard' } | Select-Object -First 1
if (!$option) {
  Note "No such option at first:`n$(Show (Parts))"
  "expanded: $(Push '>>|M. r.ng|Expand|More')"
  $option = Parts | Where-Object { $_.Current.Name -match 'lipboard' } | Select-Object -First 1
}
if ($option) {
  $toggle = $option.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern)
  if ("$($toggle.Current.ToggleState)" -ne $Clipboard) { $toggle.Toggle(); Start-Sleep 1 }
}
$shown = Show (Parts)
$closed = Push '^&?(Close|OK|.{1,4}ng|T.skbar)$'
$saved = (Get-ItemProperty $settings).PSObject.Properties | Where-Object Name -notlike 'PS*' | ForEach-Object { "$($_.Name)=$($_.Value)" }
Note "closed: $closed; saved: $($saved -join ', ')`n$shown"
if (!(Get-Process UniKeyNT -ErrorAction SilentlyContinue)) { throw 'UniKey is not running any more.' }
