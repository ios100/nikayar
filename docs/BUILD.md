# Building and packaging

## Toolchain

The delivery was built for Windows x64 with Rust 1.100 MSVC, Node.js 26, Tauri 2 and Microsoft C++ Build Tools/Windows SDK. The exact npm and Cargo dependency versions are in the lockfiles. Windows 10/11 x64 is the supported desktop target.

Runtime users do not need the developer toolchain. The release includes a local WebView2 runtime. The Rust executable statically includes the application assets and bundled SQLite.

## D-drive delivery layout

```text
D:\nikayar\
  source\          Source code and documentation
  tools\           Rust, Cargo cache, Node, NSIS and WebView2 runtime
  cache\npm\       npm cache
  temp\            Build/test temporary files
  build\target\    Rust build output
  verification\    Test reports and screenshots
  releases\        Installer, portable and source ZIPs
  installed\       Default installer destination
```

Source `scripts/env.ps1` in each PowerShell build session. It sets `TEMP`, `TMP`, `CARGO_HOME`, `RUSTUP_HOME`, `CARGO_TARGET_DIR`, npm cache, Playwright browser location and Tauri bundler tools on D. Existing Microsoft compiler and SDK installations are used without reinstalling them.

```powershell
Set-Location D:\nikayar\source
. .\scripts\env.ps1
npm ci --no-audit --no-fund
npm run build
npm test
npm run test:server
cargo test --locked --manifest-path src-tauri\Cargo.toml
npm run tauri build -- --no-bundle
```

`scripts/build.ps1` performs dependency installation, unit/API/native tests and the release build. Check the exit status before packaging. Rust and Node from a normal developer installation also work when the environment script is omitted.

## UI and native integration checks

Run the development server with `npm run dev`. In another configured shell:

```powershell
npm run test:e2e
node tests/sync-e2e.mjs
```

The local browser test uses installed Chrome and writes under `D:\nikayar\verification`. It creates its own browser context; it does not use your signed-in browser profile.

To test the compiled Tauri app, start it with a disposable data directory and the opt-in integration-test debugging flag:

```powershell
$env:NIKAYAR_DATA_DIR = 'D:\nikayar\verification\native-data'
$env:NIKAYAR_E2E = '1'
$env:WEBVIEW2_BROWSER_EXECUTABLE_FOLDER = 'D:\nikayar\tools\webview2'
& D:\nikayar\build\target\release\nikayar.exe
```

From another shell, set `NIKAYAR_NATIVE=1` and run `npm run test:e2e`. The test flag exposes local WebView debugging port 9223 only for testing. Do not set it during normal operation or in user launchers.

## Packaging

The shipped installer is compiled from `scripts/installer.nsi` with official NSIS 3.11. Its delivery paths intentionally point to `D:\nikayar`; adjust those paths for another release workspace. Run from `source/scripts`:

```powershell
& D:\nikayar\tools\nsis\nsis-3.11\makensis.exe installer.nsi
```

The runtime source folder is copied into both the NSIS package and portable archive. Keep Microsoft's runtime license and other files intact. The source ZIP excludes toolchains, dependency directories, build caches, live databases and private browser profiles. It includes lockfiles, scripts, tests, documentation, icons, sounds and licensed font notices.

The installer wrapper sets temporary directories on D before launching the installer. A silent installation can be tested with `/S /D=D:\nikayar\verification\installed-smoke`; the `/D` option must be last. Verify the installed executable, bundled runtime and SQLite persistence after launch.

Check ZIP integrity and compare SHA-256 values against `SHA256SUMS.txt`. Version-one binaries are unsigned; certificate-based signing is a separate release-infrastructure task.

## Official references

- [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/)
- [Tauri Windows distribution](https://v2.tauri.app/distribute/windows-installer/)
- [Tauri configuration](https://v2.tauri.app/reference/config/)
- [Rust installation](https://www.rust-lang.org/tools/install)
- [Node.js](https://nodejs.org/)
- [Microsoft WebView2](https://developer.microsoft.com/microsoft-edge/webview2/)
