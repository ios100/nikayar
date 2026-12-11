<div align="center">

<img src="docs/assets/logo.svg" width="100" alt="Nikayar logo" />

# Nikayar · نیکایار

### A little clarity for every day. / هر روز، کمی روشن‌تر

**A bilingual Windows workspace for projects, tasks, plans and reminders.**

Rust · Tauri 2 · React · TypeScript · SQLite

[راهنمای فارسی](docs/USER_GUIDE.fa.md) · [Architecture](docs/ARCHITECTURE.md) · [Build](docs/BUILD.md) · [Self-hosted sync](docs/SYNC.md) · [Changelog](CHANGELOG.md)

</div>

![Nikayar — Persian workspace](docs/assets/persian-dark.png)

## What is Nikayar?

Nikayar is a desktop task manager built around a simple idea: see the work across all your projects, then take the next useful step. It brings project cards, a unified due list, a calendar and configurable Windows reminders into one local workspace.

Persian and English are first-class interfaces. Switching language changes reading direction, date formatting and the default calendar. Your work stays in a transactional SQLite database on your computer. Sign in to an optional, self-hosted sync server when you want the same workspace on more than one device.

## Highlights

| Area       | Included                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------- |
| Projects   | Cards/list views, drag ordering, pinning in place, project icons/colors, progress and automatic completion of active projects |
| Tasks      | Independent copies across multiple projects, type, priority, notes, tags, subtasks and bulk actions                       |
| Planning   | Global overdue/today/next-seven-days/later/undated lists; calendar entries for tasks, appointments, events and occasions  |
| Calendars  | Persian/Jalali by default in Persian; Gregorian by default in English; selectable first day of week                       |
| Reminders  | Windows notifications, three embedded sounds, multiple advance offsets, repeat count/interval and per-entry overrides     |
| Scheduling | Multiple manual due dates or selected weekdays in a Jalali date range, with a preview and independent tasks per date      |
| Profile    | Local display name and photo, optional startup password and a greeting beside Search                                      |
| Reuse      | Save a project's task list as a template and start an independent project from it                                         |
| Data       | SQLite transactions, revision checks, 100 saved recovery revisions, daily JSON backup, JSON import/export and recycle bin |
| Export     | Outstanding project work as Markdown checklists; all tasks as CSV                                                         |
| Interface  | Persian RTL / English LTR, dark/light/system theme, embedded selectable fonts, country and time-zone settings             |
| Focus      | 25-minute focus timer, keyboard search, undo, completion and focus statistics                                             |
| Sync       | Account registration/sign-in, hashed passwords, revocable sessions, optimistic revisions and explicit conflict resolution |

## Download and run

Windows x64 installer, portable and source packages are available from the [latest release](https://github.com/ios100/nikayar/releases/latest).

1. Download the installer or portable ZIP and extract it into a folder of your choice.
2. Installer: run `Install-Nikayar.cmd` and choose your installation folder on any drive. Portable: run `Nikayar.exe` inside the extracted folder; installation is not required.
3. The WebView2 runtime is included. Node.js, Rust, Visual Studio and internet access are not needed to run the desktop application.
4. Your workspace is normally stored in `data/` beside the executable. If that location is not writable, the application uses `%LOCALAPPDATA%/Nikayar/data`. Settings → Data shows the active folder. Preserve your data folder when upgrading or moving the application.

The Windows installer accepts a folder on any drive and defaults to the current user’s application directory. It creates no Desktop or Start-menu shortcut and registers the uninstaller with Windows; the portable edition needs no installation. Windows notification sender identity is registered for the current user when the application runs.

**Notifications:** keep Nikayar open or running in the system tray. Closing the window keeps reminders active by default; use the tray's **Quit** command to exit completely. A date without a specific time uses **09:00 in the selected time zone**. Windows notification and sound settings still apply.

## Screenshots

| English workspace                                 | Persian calendar                                     |
| ------------------------------------------------- | ---------------------------------------------------- |
| ![English cards](docs/assets/english-dark.png)    | ![Jalali calendar](docs/assets/persian-calendar.png) |
| Light theme and settings                          | Unified task list                                    |
| ![Light settings](docs/assets/light-settings.png) | ![Global due list](docs/assets/all-tasks.png)        |

## Quick start for development

Use a current stable Rust MSVC toolchain, Microsoft C++ Build Tools/Windows SDK, and Node.js **26 or newer**. See the [complete build guide](docs/BUILD.md) for isolated caches, environment variables, packaging and prerequisites.

```powershell
npm ci
npm run dev
```

The Vite preview is useful for UI work; its localStorage persistence is separate from the desktop database.

```powershell
npm test
npm run test:server
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri build -- --no-bundle
```

To develop against the native Rust backend, run `npm run tauri dev`.

## How it fits together

```mermaid
flowchart LR
  UI[React + TypeScript\nPersian / English] -->|Tauri IPC| Native[Rust application]
  Native --> DB[(Local SQLite\nworkspace + revisions)]
  Native --> Reminders[Background reminder worker]
  Reminders --> Windows[Windows notification + WAV sound]
  Native -->|HTTPS + bearer session| Sync[Optional Node.js sync server]
  Sync --> Remote[(Account SQLite\nworkspaces + history)]
```

The frontend owns task and calendar transformations. Rust owns durable storage, file dialogs, reminder scheduling, notification delivery and the HTTPS bridge. The sync server keeps account workspaces separate and rejects stale writes. Read the [architecture and data model](docs/ARCHITECTURE.md) for invariants, tables and important tradeoffs.

## Self-hosted synchronization

```powershell
node sync-server/server.mjs
```

This starts a loopback server at `http://127.0.0.1:8787`. For multiple computers, deploy it behind an HTTPS reverse proxy and configure the same server URL on each device. The desktop client requires HTTPS for remote hosts. No public hosted sync service or account is provisioned by this repository. See [deployment, API and recovery details](docs/SYNC.md).

## Repository map

```text
src/                   React UI, domain rules, calendars and translations
src-tauri/             Rust backend, Tauri configuration, icons and capabilities
sync-server/           Optional account/sync service and API tests
tests/                 Browser and native integration scenarios
assets/                Embedded reminder sounds
scripts/               Configurable build environment, packaging and installer sources
docs/                  User, architecture, build, sync and test documentation
.github/               Issue forms, pull-request template and CI
```

## Quality and project practices

- Domain tests exercise independent task copies, recurring schedules, calendar boundaries, template cloning, progress and exports.
- Rust tests exercise storage transactions, stale-write rejection, history and reminder timing.
- API tests exercise account validation, sign-in, account isolation, conflict rejection and session revocation.
- Integration tests drive both the browser UI and the compiled Tauri application.
- Release evidence and scenario coverage are recorded in [TESTING.md](docs/TESTING.md) and [PHASES.md](docs/PHASES.md).

For a bug report, include your application version, Windows version, language, time zone and the smallest steps that reproduce it. Do not attach a real workspace backup containing private tasks. Use the repository's issue forms and read [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## فارسی

**نیکایار** نرم‌افزار مدیریت پروژه، کار و برنامهٔ روزانه برای ویندوز است؛ با رابط فارسی راست‌چین و انگلیسی چپ‌چین، تقویم شمسی و میلادی، پوستهٔ روشن و تیره و یادآوری صوتی ویندوز.

می‌توانید برای یک کار چند سررسید دستی ثبت کنید یا روزهای هفته و بازهٔ شمسی را برای برنامهٔ هفتگی انتخاب کنید. پیش‌نمایش، تاریخ‌های هر نوبت را پیش از ذخیره نشان می‌دهد. هر نوبت در هر پروژه کار مستقلی است و با تکمیل آن، یادآوری‌های همان کار متوقف می‌شوند. در تنظیمات ← پروفایل نیز می‌توانید نام، عکس و رمز ورود به برنامه تعیین کنید.

محل معمول ذخیرهٔ داده‌ها پوشهٔ `data` کنار فایل اجرایی است؛ اگر این محل قابل‌نوشتن نباشد، پوشهٔ دادهٔ حساب ویندوز استفاده می‌شود. مسیر فعال در تنظیمات ← داده‌ها قابل مشاهده است. نصب یا اجرای پرتابل به درایو مشخصی محدود نیست. نسخهٔ پرتابل همراه با موتور نمایش ارائه می‌شود و به نصب پیش‌نیاز نیاز ندارد. برای همگام‌سازی چند دستگاه، سرویس اختصاصی همراه سورس را روی یک سرور HTTPS راه‌اندازی کنید. [راهنمای کامل فارسی](docs/USER_GUIDE.fa.md) شامل نصب، تنظیمات، پشتیبان‌گیری، تقویم و یادآورهاست.

## Author

**مهدی کرمی · Mehdi Karami**

- Website: [mehdi-karami.ir](https://mehdi-karami.ir)
- Email: `solar_mehdi@yahoo.con`
- Phone: `09361619032` · `09351619033`

Copyright © 2026 Mehdi Karami. See [LICENSE](LICENSE) for source rights and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for dependency and runtime licenses.
