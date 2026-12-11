# Architecture

Nikayar is a local desktop application with an optional account synchronization service. The UI is a React/TypeScript application embedded in a Tauri 2 Windows WebView. The native process is Rust. Both desktop and server use SQLite, with separate databases and responsibilities.

## Boundaries

```mermaid
flowchart TB
  subgraph Desktop
    Views[Views / Editors / Settings] --> Domain[Pure domain transformations]
    Domain --> Workspace[Workspace snapshot]
    Workspace --> Queue[Serialized save queue]
    Queue --> IPC[Tauri command boundary]
    IPC --> SQLite[(SQLite WAL)]
    IPC --> Files[Native file dialogs / JSON / Markdown / CSV]
    SQLite --> Worker[10-second Rust reminder worker]
    Worker --> Toast[Windows toast API]
    Worker --> Audio[WinMM WAV playback]
    SQLite --> Backups[Daily JSON backups]
  end
  Views --> SyncState[Client sync state machine]
  SyncState --> Bridge[Rust HTTPS request bridge]
  Bridge --> Server[Optional Node HTTP service]
  Server --> Accounts[(Accounts / sessions / remote revisions)]
```

## Workspace model

The canonical workspace has `schema: 1`, project, task and template collections, settings, focus minutes and an update timestamp. Task copies have independent IDs and independent subtask IDs. The frontend uses immutable transformations and `structuredClone`; saving to multiple projects never shares mutable task objects.

Dates are ISO `YYYY-MM-DD` Gregorian keys. Times are wall-clock `HH:mm` strings. Display uses `Intl.DateTimeFormat` with the chosen calendar, language and time zone. Jalali calendar grids are derived from `Intl` calendar parts; the stored key remains Gregorian. Rust uses `chrono-tz` for notification scheduling.

An item with no explicit time is scheduled at 09:00. A nonexistent local time during a daylight-saving jump has no occurrence for that date. An ambiguous time during a fall-back uses its earlier occurrence. Changing the workspace time zone intentionally changes the scheduling interpretation of wall-clock entries.

### Task invariants

- A task belongs to exactly one existing project; multi-project creation creates copies.
- A parent task and each subtask contribute one progress unit.
- Completing a parent completes its subtasks. A subtask alone does not complete its parent.
- Manual dates and weekly Jalali ranges are expanded at creation time. The weekly preview and save operation use the same inclusive date list. Each date and project pair has a separate task and subtask IDs.
- Completing a task updates that task and its subtasks in place. The reminder worker excludes completed tasks.
- Deleted or archived projects are excluded from the working task views and reminder worker.

## Desktop persistence

SQLite tables:

| Table              | Purpose                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------- |
| `workspace`        | Current JSON document, monotonically increasing revision, UTC update time; a single row with ID 1 |
| `history`          | Up to 100 previous workspace documents, indexed by revision                                       |
| `notification_log` | Persistent unique occurrence keys and dispatch timestamps                                         |
| `profile`          | One local display name, optional photo and optional salted password hash                           |

The document is stored as a snapshot rather than normalized project/task rows. This keeps backup, undo and cross-device transfer atomic and makes version-one migrations straightforward. The tradeoff is whole-document write cost; version one limits a workspace to 10,000 projects, 100,000 tasks and a 32 MB backup. Larger multi-user workloads would need a different storage and merge model.

Saves run in a serialized frontend queue. Rust validates basic schema/IDs/references, opens an immediate transaction, checks the caller's expected revision, moves the old snapshot into history, writes the new snapshot and commits. WAL mode, `synchronous=FULL`, a busy timeout and a startup integrity check are enabled. A stale revision is rejected rather than silently overwriting newer data.

After a committed save, a daily JSON copy is written via a temporary file into `data/backups`. SQLite remains authoritative. Backup-write failures do not roll back an already committed database transaction. A daily backup is recovery assistance; it is not an off-device backup.

Local undo retains 30 in-memory snapshots. Durable recovery history survives restarts. Deletion normally sets `deletedAt`; explicit permanent deletion removes records and project descendants.

## Reminders

Each task inherits the workspace reminder or supplies its own configuration: enabled flag, up to 20 minute offsets before the due instant, 1–20 notifications per offset, repeat interval and sound. An offset of zero means at the due time. Repeats advance forward from each offset.

The worker reads the latest database snapshot every ten seconds. It selects scheduled instants in the last 120 seconds. Before sending, it inserts a unique key `(task ID, date, time, offset, repeat index)`. Duplicate inserts are ignored. Dispatch errors remove the key for retry within the active window. Successful dispatches remain recorded across restarts.

The worker lives in Rust, so changing views, hiding the window or using the tray does not stop it. It requires the process and computer to be running and waits for unlock when an app password is set. Windows policies may suppress notification display. The application uses a registered current-user sender identity, direct WinRT toast delivery and embedded WAV sounds through WinMM. Toast audio is silenced so the selected custom sound is played once. Clicking a visible toast opens the app.

## Local profile and startup lock

The local profile is stored in its own SQLite table and stays outside the workspace document used by JSON backups and sync. The optional app password uses salted PBKDF2-HMAC-SHA256. At process startup a profile with a password requires authentication before workspace commands and reminders are enabled. Password changes require the current password. The lock controls app access while the SQLite workspace and JSON backups use their existing unencrypted format.

## Synchronization

The account service is optional. It uses Node's built-in HTTP, SQLite and crypto APIs. Passwords use scrypt with per-user salts; only hashes are stored. Random bearer sessions are stored as SHA-256 hashes, expire after 30 days and are revoked on sign-out.

The client stores its last synchronized revision and content signature locally. It keeps the bearer token only in memory. Sign-in after restart is intentional. A polling sync runs once per minute while signed in; manual sync is also available.

```mermaid
stateDiagram-v2
  [*] --> Offline
  Offline --> Compare: Sign in
  Compare --> Upload: Server empty / local-only change
  Compare --> Download: Remote-only change / local empty
  Compare --> Synced: Equal content
  Compare --> Conflict: Both changed
  Upload --> Synced: Expected remote revision accepted
  Upload --> Conflict: Revision conflict
  Download --> Synced
  Conflict --> Upload: Keep device + export local backup
  Conflict --> Download: Keep server + export local backup
  Synced --> Compare: Manual sync / 60-second poll
  Synced --> Offline: Sign out / connection loss
```

The protocol synchronizes whole workspaces. It does not claim real-time collaboration or automatic field-level merging. Conflicting edits require an explicit choice. Both server and desktop keep revision history; the resolution flow also exports a local JSON backup. Remote URLs must use HTTPS; loopback HTTP is allowed for development. Redirects are disabled in the native network bridge.

## Filesystem and packaging

The runtime uses an explicit `NIKAYAR_DATA_DIR` when supplied. Otherwise it probes `data/` beside the executable and falls back to `%LOCALAPPDATA%/Nikayar/data` if the sibling folder cannot be written. An explicit invalid override reports an error instead of silently choosing another workspace. The active directory is returned by `load_workspace` and shown in Settings → Data. WebView user data, temporary files, audio and backups share that location. A `runtime/` sibling supplies the packaged WebView2 engine. Build scripts isolate tools, caches and temporary files under the configurable `NIKAYAR_BUILD_ROOT`.

The custom NSIS installer accepts user-selected destinations on any drive, defaults to the current user’s application directory, includes the executable and runtime, creates a Windows uninstall entry, and preserves `data/` during uninstall. No user task database or sign-in token is distributed with the release. The portable ZIP contains the same application binary and runtime with an initially absent data directory.

## Security and limits

The WebView loads local bundled scripts under a restrictive CSP. Sensitive native operations are explicit commands; arbitrary shell execution is not exposed. Imported backups and incoming sync documents are validated before entering the workspace. Exported CSV cells escape spreadsheet formula prefixes. External sync payloads have size limits, authentication and revision checks.

Local database and JSON backups are not encrypted. The server's administrator can read synchronized workspaces. The client does not implement end-to-end encryption, multi-user project sharing or attachments in this version. See [SECURITY.md](../SECURITY.md).
