# Verification

## Release 1.0.2

Verified on Windows x64 on **2026-12-12**.

| Layer | Passed | Coverage added in this release |
| --- | ---: | --- |
| Domain | 20 | No duplicate on completion, independent manual dates, weekly Jalali ranges, Nowruz and leap years, workspace capacity |
| Rust | 5 | Local profile password, startup lock and password changes, plus workspace and reminder checks |
| Sync API | 4 | Authentication, isolation, validation and revision conflicts |
| Browser UI | 25 | Project ordering, archive filtering, profile, manual dates and weekly scheduling |
| Packaged native UI | 25 | Windows WebView, SQLite persistence and the same project and scheduling flows |
| Two-device sync UI | 4 | Upload/download, conflict resolution, backups and sign-out |
| Native reminders | 3 | Due-time dispatch, duplicate suppression and WinRT delivery |

The packaged portable application also passed a full process restart with the app password set. The previous password was rejected and the new password unlocked the saved workspace. See the `release-verification.json` and `SHA256SUMS.txt` assets for package checks and digests.

## Release 1.0.1

Verification date: **2026-11-29**. Target: Windows x64, Rust/Tauri desktop, local SQLite and the optional self-hosted sync server.

| Layer | Coverage | Result |
| --- | --- | --- |
| Domain | 13 tests: independent copies, subtask progress, recurring/reset/series deduplication, month ends/leap years, due groups, templates, Markdown, backup validation, Jalali grids/year boundaries and time zones | Passed |
| Rust | 4 tests: schema/ID/reference rejection; transaction/revision/history/reopen; reminder offsets/repeats/completion exclusion; Unicode data paths, portable fallback and explicit data overrides | Passed |
| Sync API | 4 tests: health/authentication, registration, login, account isolation, revision conflicts, malformed payloads and session revocation | Passed |
| Browser UI | 13 scenario groups covering languages, themes, calendar entries, independent copies, subtasks, templates, persistence, search and recycle bin | Passed |
| Compiled native UI | 14 scenario groups including SQLite revision/history/native-command checks | Passed |
| Two-device sync UI | 4 scenarios: upload/download, concurrent-edit conflict, resolution with backup, sign-out retaining local work | Passed |
| Native reminders | 3 scenarios: persisted scheduled dispatch, duplicate suppression, WinRT notification history | Passed |

Release **1.0.1** also passed custom-folder installation, portable execution on an alternate volume with a Persian path containing spaces, fallback when sibling storage is unavailable, and uninstall data preservation.

The frontend production build and TypeScript typecheck also passed. All test data is synthetic and disposable. No user database or live account credential is included in the source/release archives.

## Native notification evidence

The reminder test writes a task due in the current minute into the application's SQLite database, waits for the Rust worker, reads `notification_log`, waits for another scan and verifies one occurrence key. It also sends a toast and queries Windows' notification history for Nikayar. Windows recorded the notification. Display/audio remain subject to Windows preferences and the selected sound output.

## Release checks

Installer/portable launch, persistence, uninstall data retention and archive/hash checks are recorded in the delivered `release-verification.json` and `SHA256SUMS.txt`. They use the same compiled application binary as the native tests.

## Reproducing

Read [BUILD.md](BUILD.md). Scenarios are in `src/domain.test.ts`, the Rust test module, `sync-server/server.test.mjs`, `tests/e2e.mjs`, `tests/sync-e2e.mjs` and `tests/reminder-native.mjs`. Screenshots in `docs/assets` come from the application with sample projects. The official bundled Fixed Version WebView2 engine was exercised in native testing.
