# Third-party notices

Nikayar includes or depends on third-party software with its own licenses. This document is an overview; the collected source license texts are in `THIRD_PARTY_LICENSES.txt`, and exact dependency versions are in `package-lock.json` and `src-tauri/Cargo.lock`.

| Component | License / source |
| --- | --- |
| Tauri and Tauri plugins | MIT / Apache-2.0 — https://github.com/tauri-apps/tauri |
| React and React DOM | MIT — https://github.com/facebook/react |
| TypeScript | Apache-2.0 — https://github.com/microsoft/TypeScript |
| Vite / Vitest | MIT — https://github.com/vitejs/vite / https://github.com/vitest-dev/vitest |
| Lucide icons | ISC — https://github.com/lucide-icons/lucide |
| Rusqlite | MIT — https://github.com/rusqlite/rusqlite |
| SQLite | Public domain — https://sqlite.org/copyright.html |
| Reqwest / rustls / chrono / chrono-tz | Their published Rust package licenses; included in the collected notices |
| Vazirmatn | SIL Open Font License 1.1 — https://github.com/rastikerdar/vazirmatn |
| Inter | SIL Open Font License 1.1 — https://github.com/rsms/inter |
| Noto Sans Arabic / Noto Naskh Arabic | SIL Open Font License 1.1 — https://fonts.google.com/noto |
| Roboto | SIL Open Font License 1.1 for the bundled Fontsource variable font distribution |
| Node.js (development/server runtime) | Node.js license and its bundled third-party notices — https://nodejs.org/ |
| NSIS (build tool) | zlib/libpng and component licenses — https://nsis.sourceforge.io/ |

## Microsoft WebView2 runtime

The Windows installer and portable release contain **Microsoft WebView2 Fixed Version Runtime 157.0.4341.60 x64**, obtained from the official Microsoft WebView2 download page. It is a Microsoft component, not covered by Nikayar's source license. Microsoft's WebView2 runtime distribution terms and the runtime's third-party notices apply.

- Official download and terms: https://developer.microsoft.com/microsoft-edge/webview2/
- Runtime distribution information: https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution
- The runtime includes `show_third_party_software_licenses.bat` and an embedded credits view. Keep all vendor files intact.

The application icon and three reminder WAV files were generated specifically for Nikayar. The reference screenshots informed the visual layout; the repository contains the new application's screenshots and implementation.
