# Building and packaging

## Toolchain

Windows 10/11 x64 is the supported desktop target. Use a stable Rust MSVC toolchain, Microsoft C++ Build Tools/Windows SDK, Node.js 26+, Python 3.11+ for packaging and NSIS 3.11. The release was built with Rust 1.100 and Node.js 26. Exact dependency versions are in the npm and Cargo lockfiles.

Runtime users do not need these developer tools. Both desktop editions include the Microsoft Fixed Version WebView2 runtime, embedded fonts and bundled SQLite.

## Configurable workspace

Clone the repository into any development folder. With tools already available in `PATH`, run:

```powershell
npm ci --no-audit --no-fund
npm run build
npm test
npm run test:server
cargo test --locked --manifest-path src-tauri\Cargo.toml
npm run tauri build -- --no-bundle
```

For isolated tools, caches and temporary files, source `scripts/env.ps1`. Its default build root is `.local-build` inside the repository; choose another directory using `NIKAYAR_BUILD_ROOT` before sourcing it. The environment script selects tool folders under this root and retains existing tools in `PATH`. It does not install missing tools.

```powershell
$env:NIKAYAR_BUILD_ROOT = Join-Path $PWD '.local-build'
. .\scripts\env.ps1
```

```text
<build-root>/
  tools/node/          Optional isolated Node executable
  tools/rustup/        Isolated Rust toolchains
  tools/cargo/         Isolated Cargo cache and executables
  tools/webview2/      Official Fixed Version WebView2 runtime
  cache/npm/           npm cache
  temp/                Temporary files
  build/target/        Rust build output
  verification/        Test output
  releases/            Delivery archives
```

`scripts/build.ps1` installs locked npm dependencies, runs domain/API/Rust tests and builds the release executable. The environment script sets temporary locations, Cargo/Rustup homes, build output, npm cache, Playwright location and Tauri bundler tools. Install Rust into the configured homes if using this isolated layout. Existing compiler and SDK installations can be reused.

## Integration checks

Start `npm run dev`. In another shell run `npm run test:e2e` and `node tests/sync-e2e.mjs`. Tests use a separate headless Chrome context. Reports default to `test-results`, or `NIKAYAR_TEST_OUTPUT` when configured.

To exercise the compiled application, select a disposable data folder and enable its test-only debugging port:

```powershell
$env:NIKAYAR_DATA_DIR = Join-Path $PWD 'test-results\native-data'
$env:NIKAYAR_E2E = '1'
$env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = $env:NIKAYAR_WEBVIEW_RUNTIME
& (Join-Path $env:CARGO_TARGET_DIR 'release\nikayar.exe')
```

In another shell set `NIKAYAR_NATIVE=1` and run `npm run test:e2e`. `NIKAYAR_E2E` exposes loopback WebView debugging port 9223; leave it unset during normal use. Native reminder checks run with `node tests/reminder-native.mjs`.

## Packaging

Download an official x64 Fixed Version WebView2 runtime from Microsoft and extract its full contents. Keep its license intact. Configure source inputs without editing machine-specific paths into scripts:

```powershell
$env:NIKAYAR_WEBVIEW_RUNTIME = Join-Path $env:NIKAYAR_BUILD_ROOT 'tools\webview2'
$releaseDir = Join-Path $env:NIKAYAR_BUILD_ROOT 'releases'
New-Item -ItemType Directory -Force $releaseDir | Out-Null
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
$binary = Join-Path $env:CARGO_TARGET_DIR 'release\nikayar.exe'
$setup = Join-Path $releaseDir "Nikayar-$version-Setup.exe"
makensis "/DVERSION=$version" "/DAPP_BINARY=$binary" "/DWEBVIEW_RUNTIME=$env:NIKAYAR_WEBVIEW_RUNTIME" "/DOUTPUT_FILE=$setup" scripts\installer.nsi
python scripts\package-release.py all
```

If using the standard Cargo output instead, set `CARGO_TARGET_DIR` to the absolute `src-tauri/target` directory before packaging. `NIKAYAR_BUILD_ROOT` selects the release output root. `NIKAYAR_WEBVIEW_RUNTIME` selects the engine input. The packaging script reads the application version from `package.json`.

The installer defaults to `%LOCALAPPDATA%/Programs/Nikayar` and accepts another destination on any drive. The portable application runs directly from its extracted folder. Both prefer a sibling `data` folder, falling back to `%LOCALAPPDATA%/Nikayar/data` when that location cannot be written. An explicit `NIKAYAR_DATA_DIR` overrides this selection and must be writable. Windows filesystem permissions still apply.

Test installation into a fresh custom folder with:

```powershell
.\tests\install-location.ps1 -Installer $setup -Destination (Join-Path $PWD 'test-results\مسیر انتخابی\Nikayar custom location')
```

NSIS silent installation uses `/S /D=<destination>`; `/D` must be the last argument, and its remaining value may contain spaces. After launch, `node tests/package-smoke.mjs installer` exercises SQLite, backup and notification behavior. `NIKAYAR_EXPECTED_DATA` optionally verifies the exact active folder. Uninstall must preserve `data` while removing application/runtime files.

The source archive excludes tools, dependencies, build outputs, live databases and private profiles. Verify ZIP integrity and compare release SHA-256 values against `SHA256SUMS.txt`. Binaries are unsigned.

## Official references

- [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
- [Tauri Windows distribution](https://v2.tauri.app/distribute/windows-installer/)
- [Rust installation](https://www.rust-lang.org/tools/install)
- [Node.js](https://nodejs.org/)
- [Microsoft WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)
