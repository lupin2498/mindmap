# What Windows knows about the app that opens .json files, and what happens if it opens one.
param([string]$File = '', [string]$Press = '')
. "$PSScriptRoot/win.ps1"
if ($Press) { Press $Press; return }
$classes = 'HKCU:\Software\Classes'
$ids = @()
if (Test-Path "$classes\.json\OpenWithProgids") { $ids = (Get-Item "$classes\.json\OpenWithProgids").Property }
"  OpenWithProgids: $($ids -join ', ')"
foreach ($id in $ids) {
  $key = "$classes\$id"
  if (-not (Test-Path "$key\shell\open\command")) { "  $id has no command"; continue }
  $command = (Get-ItemProperty "$key\shell\open\command").'(default)'
  $name = if (Test-Path "$key\Application") { (Get-ItemProperty "$key\Application").ApplicationName }
  "  $id '$name': $command"
  if ($File) {
    if ($command -notmatch '^"([^"]+)"\s*(.*)$') { "  cannot be read"; continue }
    $arguments = $Matches[2] -replace '%1', $File
    "  starting: $arguments"
    Start-Process -FilePath $Matches[1] -ArgumentList $arguments
    Start-Sleep -Seconds 4
  }
}
Show-Browser
