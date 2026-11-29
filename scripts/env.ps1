$ErrorActionPreference = 'Stop'
$base = if ($env:NIKAYAR_BUILD_ROOT) { [IO.Path]::GetFullPath($env:NIKAYAR_BUILD_ROOT) } else { Join-Path (Split-Path $PSScriptRoot -Parent) '.local-build' }
$env:NIKAYAR_BUILD_ROOT = $base
$env:TEMP = Join-Path $base 'temp'
$env:TMP = $env:TEMP
$env:CARGO_HOME = Join-Path $base 'tools\cargo'
$env:RUSTUP_HOME = Join-Path $base 'tools\rustup'
$env:CARGO_TARGET_DIR = Join-Path $base 'build\target'
$env:npm_config_cache = Join-Path $base 'cache\npm'
$env:PLAYWRIGHT_BROWSERS_PATH = Join-Path $base 'tools\playwright'
$env:TAURI_BUNDLER_TOOLS_DIR = Join-Path $base 'tools\tauri'
$env:NIKAYAR_TEST_OUTPUT = Join-Path $base 'verification'
$env:PATH = "$(Join-Path $base 'tools\node');$(Join-Path $base 'tools\rustup\toolchains\stable-x86_64-pc-windows-msvc\bin');$(Join-Path $base 'tools\cargo\bin');$env:PATH"
New-Item -ItemType Directory -Force $env:TEMP,$env:npm_config_cache,$env:PLAYWRIGHT_BROWSERS_PATH,$env:TAURI_BUNDLER_TOOLS_DIR | Out-Null
