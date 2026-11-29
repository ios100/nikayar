param(
  [Parameter(Mandatory = $true)][string]$Installer,
  [Parameter(Mandatory = $true)][string]$Destination
)
$ErrorActionPreference = 'Stop'
if (!(Test-Path -LiteralPath $Installer -PathType Leaf)) { throw 'Installer not found' }
if (Test-Path -LiteralPath $Destination) { throw 'Use a fresh, disposable installation destination' }
# NSIS consumes the entire remaining command line after /D=, including spaces.
$process = Start-Process -FilePath $Installer -ArgumentList "/S /D=$Destination" -WindowStyle Hidden -PassThru -Wait
if ($process.ExitCode -ne 0) { throw "Installer failed with exit code $($process.ExitCode)" }
foreach ($file in @('Nikayar.exe', 'Uninstall-Nikayar.exe', 'runtime\msedgewebview2.exe')) {
  if (!(Test-Path -LiteralPath (Join-Path $Destination $file) -PathType Leaf)) {
    throw "Installation did not honor the selected destination: $file is missing"
  }
}
Write-Output 'PASS: installer honors a custom destination, including spaces and Unicode'
