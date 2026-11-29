# Implementation phase ledger

Completion is recorded against implementation and verification evidence.

| Phase | Scope                                                                                                | Gate                                                      | Status   |
| ----- | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | -------- |
| 1     | Isolated build environment, Rust/Tauri shell, SQLite transactions, revision checks, recovery/backups | Storage tests and desktop persistence                     | Complete |
| 2     | Projects, independent task copies, subtasks, recurrence, due groups, templates, bin and exports      | 13 domain tests and UI scenarios                          | Complete |
| 3     | Cards/list/details/dialogs, Persian RTL/English LTR, themes, fonts, region, calendars and focus      | Browser/native scenarios and screenshot review            | Complete |
| 4     | Accounts, authenticated sync, conflict preservation; native scheduled reminders and sounds           | 4 API tests, 4 two-device scenarios, 3 reminder scenarios | Complete |
| 5     | Installer, portable, documentation and ZIP integrity                                                 | Installation/portable smoke and archive/hash evidence     | Complete |

Milestones are emitted in test output and accompanying reports.
