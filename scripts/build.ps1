param([switch]$SkipTests)
. "$PSScriptRoot\env.ps1"
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
  & npm.cmd ci --no-audit --no-fund
  if ($LASTEXITCODE) { throw 'npm ci failed' }
  if (!$SkipTests) {
    & npm.cmd test
    if ($LASTEXITCODE) { throw 'Domain tests failed' }
    & npm.cmd run test:server
    if ($LASTEXITCODE) { throw 'Sync server tests failed' }
    & cargo test --locked --manifest-path src-tauri\Cargo.toml
    if ($LASTEXITCODE) { throw 'Rust tests failed' }
  }
  & npm.cmd run tauri build -- --no-bundle
  if ($LASTEXITCODE) { throw 'Tauri build failed' }
  Write-Host "Built application: $(Join-Path $env:CARGO_TARGET_DIR 'release\nikayar.exe')"
} finally { Pop-Location }
