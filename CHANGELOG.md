# Changelog

## 1.0.2 — 2026-12-12

- Create a local profile with a display name, photo and optional app password. See the avatar and greeting beside Search, and change the app password from Settings.
- Add several manual due dates with start and end times in one task form, or schedule selected weekdays across a Jalali date range and preview the dates before saving.
- Each scheduled date creates a separate task in each selected project. Completing a task stops its reminders and no longer creates a duplicate.
- Browse more project icons and see archived projects in the All projects filter. Project cards show task information without the generic catch-up message.
- Pinned projects keep their position in My order. Drag other projects in the card or list view, with Name and Progress sorts available separately.
- Active projects move to Finished when all their tasks and subtasks are complete. You can still change their status and add work.
- Improved the project picker for Persian and English and clarified the task type labels.

## 1.0.1 — 2026-11-29

- Installer accepts a custom destination on any drive, including paths with spaces and Unicode.
- Portable launch uses the current user’s data directory when storage beside the executable is unavailable.
- Build, packaging, test scripts and public guides use configurable locations without machine-specific paths.
- Added custom-location installation and portable data-location regression coverage.

## 1.0.0 — 2026-11-29

- Introduced the Rust/Tauri Windows desktop application and transactional SQLite workspace.
- Added Persian RTL and English LTR interfaces, embedded fonts, dark/light/system themes and regional time settings.
- Added project cards/list views, independent multi-project task copies, subtasks, recurring work, templates and global due groups.
- Added Jalali/Gregorian calendars with tasks, events, appointments and occasions.
- Added native Windows reminders with multiple advance offsets, repeat schedules, custom sounds and system-tray operation.
- Added recycle bin, undo, revision recovery, daily JSON backups, Markdown checklist and CSV exports.
- Added an optional self-hosted account/sync service with hashed passwords, revocable sessions and conflict handling.
- Added unit, API and browser/native integration tests, developer/user documentation and Windows release packages.
