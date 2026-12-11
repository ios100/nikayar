#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use chrono::{NaiveDateTime, TimeZone};
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    time::Duration,
};
use tauri::{Manager, State};

mod profile;

fn show_notification(app: &tauri::AppHandle, title: &str, body: &str) -> Result<(), String> {
    let handle = app.clone();
    tauri_winrt_notification::Toast::new("ir.mehdi-karami.nikayar")
        .title(title)
        .text1(body)
        .sound(None)
        .on_activated(move |_| {
            if let Some(w) = handle.get_webview_window("main") {
                let _ = w.show();
                let _ = w.unminimize();
                let _ = w.set_focus();
            }
            Ok(())
        })
        .show()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn notification_history_count(db: State<Database>) -> Result<u32, String> {
    db.require_unlocked()?;
    let history = windows::UI::Notifications::ToastNotificationManager::History()
        .map_err(|e| e.to_string())?;
    history
        .GetHistoryWithId(&windows::core::HSTRING::from("ir.mehdi-karami.nikayar"))
        .map_err(|e| e.to_string())?
        .Size()
        .map_err(|e| e.to_string())
}

#[cfg(windows)]
#[link(name = "winmm")]
extern "system" {
    fn PlaySoundW(sound: *const u16, module: *mut std::ffi::c_void, flags: u32) -> i32;
}
fn play_sound(directory: &std::path::Path, sound: &str) {
    if !["chime", "bell", "soft"].contains(&sound) {
        return;
    }
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let path = directory.join("sounds").join(format!("{sound}.wav"));
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain(Some(0)).collect();
        unsafe {
            PlaySoundW(
                wide.as_ptr(),
                std::ptr::null_mut(),
                0x00020000 | 0x0001 | 0x0002,
            );
        }
    }
}
fn reminder_ticks(document: &Value, now: i64) -> Vec<(String, String, String, String)> {
    let zone: chrono_tz::Tz = document["settings"]["timeZone"]
        .as_str()
        .unwrap_or("Asia/Tehran")
        .parse()
        .unwrap_or(chrono_tz::Asia::Tehran);
    let mut items = vec![];
    if let Some(tasks) = document["tasks"].as_array() {
        for task in tasks {
            if task["done"] == true || task["deletedAt"].is_string() {
                continue;
            }
            let project = document["projects"]
                .as_array()
                .and_then(|ps| ps.iter().find(|p| p["id"] == task["projectId"]));
            if project
                .map(|p| p["deletedAt"].is_string() || p["status"] == "archived")
                .unwrap_or(true)
            {
                continue;
            }
            let reminder = if task["reminder"].is_object() {
                &task["reminder"]
            } else {
                &document["settings"]["reminder"]
            };
            if reminder["enabled"] != true {
                continue;
            }
            let day = task["dueDate"].as_str().unwrap_or("");
            let time = task["dueTime"]
                .as_str()
                .filter(|s| !s.is_empty())
                .unwrap_or("09:00");
            let Ok(local) =
                NaiveDateTime::parse_from_str(&format!("{day} {time}"), "%Y-%m-%d %H:%M")
            else {
                continue;
            };
            let Some(due) = zone.from_local_datetime(&local).earliest() else {
                continue;
            };
            let repeats = reminder["repeats"].as_i64().unwrap_or(1).clamp(1, 20);
            let interval = reminder["interval"].as_i64().unwrap_or(15).clamp(1, 10080) * 60;
            if let Some(offsets) = reminder["offsets"].as_array() {
                for offset in offsets.iter().take(20) {
                    let Some(offset) = offset.as_i64() else {
                        continue;
                    };
                    if !(0..=525600).contains(&offset) {
                        continue;
                    }
                    for i in 0..repeats {
                        let scheduled = due.timestamp() - offset * 60 + i * interval;
                        if scheduled <= now && scheduled > now - 120 {
                            items.push((
                                format!(
                                    "{}:{day}:{time}:{offset}:{i}",
                                    task["id"].as_str().unwrap_or("")
                                ),
                                task["title"].as_str().unwrap_or("Nikayar").to_owned(),
                                format!(
                                    "{} · {} {}",
                                    project
                                        .and_then(|p| p["name"].as_str())
                                        .unwrap_or("Nikayar"),
                                    day,
                                    time
                                ),
                                reminder["sound"].as_str().unwrap_or("chime").to_owned(),
                            ));
                        }
                    }
                }
            }
        }
    }
    items
}
fn start_reminders(app: tauri::AppHandle) {
    std::thread::spawn(move || loop {
        let _ = dispatch_reminders(&app, &app.state::<Database>());
        std::thread::sleep(Duration::from_secs(10));
    });
}

fn dispatch_reminders(app: &tauri::AppHandle, db: &Database) -> Result<(), String> {
    db.require_unlocked()?;
    // Keep completion writes and reminder dispatch ordered against the same snapshot.
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let Some(document) = read_snapshot(&conn, &db.directory)?.document else {
        return Ok(());
    };
    let now = chrono::Utc::now().timestamp();
    for (key, title, body, sound) in reminder_ticks(&document, now) {
        let inserted = conn
            .execute(
                "INSERT OR IGNORE INTO notification_log(key,created_at) VALUES(?1,?2)",
                params![key, now],
            )
            .map_err(|e| e.to_string())?;
        if inserted > 0 {
            if show_notification(app, &title, &body).is_ok() {
                play_sound(&db.directory, &sound);
            } else {
                let _ = conn.execute("DELETE FROM notification_log WHERE key=?1", [&key]);
            }
        }
    }
    Ok(())
}

struct Database {
    conn: Mutex<Connection>,
    directory: PathBuf,
    unlocked: AtomicBool,
}
impl Database {
    fn require_unlocked(&self) -> Result<(), String> {
        if self.unlocked.load(Ordering::Acquire) {
            Ok(())
        } else {
            Err("locked".into())
        }
    }
}
#[derive(Serialize)]
struct Snapshot {
    revision: i64,
    document: Option<Value>,
    directory: String,
}

fn validate(document: &Value) -> Result<(), String> {
    if document["schema"] != 1 {
        return Err("Unsupported backup schema".into());
    }
    if !document["settings"].is_object() {
        return Err("Missing settings".into());
    }
    let projects = document["projects"].as_array().ok_or("Missing projects")?;
    let tasks = document["tasks"].as_array().ok_or("Missing tasks")?;
    if projects.len() > 10000 || tasks.len() > 100000 {
        return Err("Workspace limit exceeded".into());
    }
    let mut ids = std::collections::HashSet::new();
    let mut project_ids = std::collections::HashSet::new();
    for p in projects {
        let id = p["id"].as_str().ok_or("Invalid project ID")?;
        if !ids.insert(id) || p["name"].as_str().unwrap_or("").trim().is_empty() {
            return Err("Invalid or duplicate project".into());
        }
        project_ids.insert(id);
    }
    for t in tasks {
        let id = t["id"].as_str().ok_or("Invalid task ID")?;
        if !ids.insert(id) || t["title"].as_str().unwrap_or("").trim().is_empty() {
            return Err("Invalid or duplicate task".into());
        }
        if !project_ids.contains(t["projectId"].as_str().ok_or("Missing project")?) {
            return Err("Task refers to missing project".into());
        }
        if let Some(subs) = t["subtasks"].as_array() {
            for s in subs {
                if !ids.insert(s["id"].as_str().ok_or("Invalid subtask ID")?) {
                    return Err("Duplicate subtask".into());
                }
            }
        }
    }
    if serde_json::to_vec(document)
        .map_err(|e| e.to_string())?
        .len()
        > 32 * 1024 * 1024
    {
        return Err("Backup larger than 32 MB".into());
    }
    Ok(())
}
fn open_database(directory: &std::path::Path) -> Result<Database, String> {
    fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let conn = Connection::open(directory.join("nikayar.sqlite3")).map_err(|e| e.to_string())?;
    conn.busy_timeout(Duration::from_secs(5))
        .map_err(|e| e.to_string())?;
    conn.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS workspace (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL, document TEXT NOT NULL, updated_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS history (revision INTEGER PRIMARY KEY, document TEXT NOT NULL, created_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS notification_log(key TEXT PRIMARY KEY,created_at INTEGER NOT NULL);").map_err(|e|e.to_string())?;
    let check: String = conn
        .query_row("PRAGMA quick_check", [], |r| r.get(0))
        .map_err(|e| e.to_string())?;
    if check != "ok" {
        return Err(format!("SQLite integrity check: {check}"));
    }
    let unlocked = profile::initialize(&conn)?;
    Ok(Database {
        conn: Mutex::new(conn),
        directory: directory.to_path_buf(),
        unlocked: AtomicBool::new(unlocked),
    })
}
fn read(db: &Database) -> Result<Snapshot, String> {
    db.require_unlocked()?;
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    read_snapshot(&conn, &db.directory)
}
fn read_snapshot(conn: &Connection, directory: &std::path::Path) -> Result<Snapshot, String> {
    let row = conn.query_row(
        "SELECT revision,document FROM workspace WHERE id=1",
        [],
        |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)),
    );
    match row {
        Ok((revision, json)) => Ok(Snapshot {
            revision,
            document: Some(serde_json::from_str(&json).map_err(|e| e.to_string())?),
            directory: directory.display().to_string(),
        }),
        Err(rusqlite::Error::QueryReturnedNoRows) => Ok(Snapshot {
            revision: 0,
            document: None,
            directory: directory.display().to_string(),
        }),
        Err(e) => Err(e.to_string()),
    }
}
fn write(db: &Database, document: Value, expected_revision: i64) -> Result<i64, String> {
    db.require_unlocked()?;
    validate(&document)?;
    let mut conn = db.conn.lock().map_err(|e| e.to_string())?;
    let tx = conn
        .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
        .map_err(|e| e.to_string())?;
    let revision: i64 = tx
        .query_row("SELECT revision FROM workspace WHERE id=1", [], |r| {
            r.get(0)
        })
        .unwrap_or(0);
    if revision != expected_revision {
        return Err("Workspace changed. Restart to reload before saving.".into());
    }
    let next = revision + 1;
    let now = chrono::Utc::now().to_rfc3339();
    tx.execute("INSERT OR IGNORE INTO history SELECT revision,document,updated_at FROM workspace WHERE id=1",[]).map_err(|e|e.to_string())?;
    tx.execute("INSERT INTO workspace VALUES(1,?1,?2,?3) ON CONFLICT(id) DO UPDATE SET revision=excluded.revision,document=excluded.document,updated_at=excluded.updated_at",params![next,document.to_string(),now]).map_err(|e|e.to_string())?;
    tx.execute("DELETE FROM history WHERE revision < ?1", [next - 100])
        .map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())?;
    drop(conn);
    let backups = db.directory.join("backups");
    if fs::create_dir_all(&backups).is_ok() {
        let path = backups.join(format!(
            "workspace-{}.json",
            chrono::Utc::now().format("%Y-%m-%d")
        ));
        let temporary = backups.join("workspace-pending.tmp");
        if fs::write(&temporary, document.to_string()).is_ok() {
            let _ = fs::rename(&temporary, &path);
        }
    }
    Ok(next)
}
#[tauri::command]
fn load_workspace(db: State<Database>) -> Result<Snapshot, String> {
    read(&db)
}
#[tauri::command]
fn save_workspace(
    db: State<Database>,
    document: Value,
    expected_revision: i64,
) -> Result<i64, String> {
    write(&db, document, expected_revision)
}
#[tauri::command]
async fn export_file(
    db: State<'_, Database>,
    content: String,
    name: String,
    extension: String,
) -> Result<bool, String> {
    db.require_unlocked()?;
    if content.len() > 40 * 1024 * 1024 || !["json", "md", "csv"].contains(&extension.as_str()) {
        return Err("Invalid export".into());
    }
    let destination = rfd::AsyncFileDialog::new()
        .set_file_name(&name)
        .add_filter("Nikayar", &[&extension])
        .save_file()
        .await;
    if let Some(file) = destination {
        fs::write(file.path(), content).map_err(|e| e.to_string())?;
        Ok(true)
    } else {
        Ok(false)
    }
}
#[tauri::command]
async fn import_file(db: State<'_, Database>) -> Result<Option<Value>, String> {
    db.require_unlocked()?;
    if let Some(file) = rfd::AsyncFileDialog::new()
        .add_filter("Nikayar backup", &["json"])
        .pick_file()
        .await
    {
        let metadata = fs::metadata(file.path()).map_err(|e| e.to_string())?;
        if metadata.len() > 32 * 1024 * 1024 {
            return Err("Backup larger than 32 MB".into());
        }
        let content = fs::read_to_string(file.path()).map_err(|e| e.to_string())?;
        let value: Value = serde_json::from_str(&content).map_err(|e| e.to_string())?;
        validate(&value)?;
        Ok(Some(value))
    } else {
        Ok(None)
    }
}
#[tauri::command]
fn open_data_folder(db: State<Database>) -> Result<(), String> {
    db.require_unlocked()?;
    std::process::Command::new("explorer.exe")
        .arg(&db.directory)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(())
}
#[tauri::command]
fn notify(
    app: tauri::AppHandle,
    db: State<Database>,
    title: String,
    body: String,
    sound: Option<String>,
) -> Result<(), String> {
    db.require_unlocked()?;
    show_notification(&app, &title, &body)?;
    play_sound(&db.directory, &sound.unwrap_or("chime".into()));
    Ok(())
}
#[tauri::command]
fn recover_history(db: State<Database>) -> Result<Vec<Value>, String> {
    db.require_unlocked()?;
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let mut statement = conn
        .prepare("SELECT revision,created_at FROM history ORDER BY revision DESC LIMIT 20")
        .map_err(|e| e.to_string())?;
    let rows = statement
        .query_map([], |r| {
            Ok(serde_json::json!({"revision":r.get::<_,i64>(0)?,"date":r.get::<_,String>(1)?}))
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())
}
#[tauri::command]
fn load_history(db: State<Database>, revision: i64) -> Result<Value, String> {
    db.require_unlocked()?;
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let json: String = conn
        .query_row(
            "SELECT document FROM history WHERE revision=?1",
            [revision],
            |r| r.get(0),
        )
        .map_err(|e| e.to_string())?;
    serde_json::from_str(&json).map_err(|e| e.to_string())
}
#[derive(Deserialize)]
struct NetworkRequest {
    url: String,
    method: String,
    token: Option<String>,
    body: Option<Value>,
}
#[derive(Serialize)]
struct NetworkResponse {
    status: u16,
    body: Value,
}
#[tauri::command]
async fn sync_request(
    db: State<'_, Database>,
    request: NetworkRequest,
) -> Result<NetworkResponse, String> {
    db.require_unlocked()?;
    tauri::async_runtime::spawn_blocking(move || {
        let url = reqwest::Url::parse(&request.url).map_err(|e| e.to_string())?;
        if url.scheme() != "https"
            && !(url.scheme() == "http"
                && ["localhost", "127.0.0.1", "[::1]"].contains(&url.host_str().unwrap_or("")))
        {
            return Err("HTTPS required for remote sync servers".into());
        }
        let client = reqwest::blocking::Client::builder()
            .timeout(Duration::from_secs(25))
            .redirect(reqwest::redirect::Policy::none())
            .build()
            .map_err(|e| e.to_string())?;
        let mut req = match request.method.as_str() {
            "GET" => client.get(url),
            "POST" => client.post(url),
            "PUT" => client.put(url),
            _ => return Err("Invalid method".into()),
        };
        if let Some(token) = request.token {
            req = req.bearer_auth(token);
        }
        if let Some(body) = request.body {
            req = req.json(&body);
        }
        let response = req.send().map_err(|e| e.to_string())?;
        let status = response.status().as_u16();
        let bytes = response.bytes().map_err(|e| e.to_string())?;
        if bytes.len() > 34 * 1024 * 1024 {
            return Err("Server response too large".into());
        }
        let body = serde_json::from_slice(&bytes).map_err(|e| e.to_string())?;
        Ok(NetworkResponse { status, body })
    })
    .await
    .map_err(|e| e.to_string())?
}
fn writable_directory(directory: &std::path::Path) -> Result<(), String> {
    fs::create_dir_all(directory).map_err(|e| e.to_string())?;
    let probe = directory.join(format!(
        ".nikayar-write-check-{}-{}",
        std::process::id(),
        chrono::Utc::now().timestamp_nanos_opt().unwrap_or(0)
    ));
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&probe)
        .map_err(|e| e.to_string())?;
    fs::remove_file(probe).map_err(|e| e.to_string())
}

fn resolve_data_directory(
    parent: &std::path::Path,
    explicit: Option<PathBuf>,
    local_app_data: Option<PathBuf>,
) -> Result<PathBuf, String> {
    if let Some(directory) = explicit {
        writable_directory(&directory)?;
        return Ok(directory);
    }
    let portable = parent.join("data");
    match writable_directory(&portable) {
        Ok(()) => Ok(portable),
        Err(error) => {
            let fallback = local_app_data
                .ok_or_else(|| format!("Cannot write application data: {error}"))?
                .join("Nikayar")
                .join("data");
            writable_directory(&fallback)?;
            Ok(fallback)
        }
    }
}

fn main() {
    let exe = std::env::current_exe().expect("Application path");
    let parent = exe.parent().unwrap();
    let directory = match resolve_data_directory(
        parent,
        std::env::var_os("NIKAYAR_DATA_DIR").map(PathBuf::from),
        std::env::var_os("LOCALAPPDATA").map(PathBuf::from),
    ) {
        Ok(directory) => directory,
        Err(error) => {
            rfd::MessageDialog::new().set_title("Nikayar — Data folder / پوشهٔ داده‌ها").set_description(format!("Unable to create writable application data. / امکان ذخیرهٔ داده‌ها وجود ندارد.\n{error}")).show();
            return;
        }
    };
    fs::create_dir_all(directory.join("temp")).expect("Data temp directory");
    fs::create_dir_all(directory.join("sounds")).expect("Sound directory");
    let icon = directory.join("notification-icon.png");
    let _ = fs::write(&icon, include_bytes!("../icons/icon.png"));
    if let Ok((key, _)) = winreg::RegKey::predef(winreg::enums::HKEY_CURRENT_USER)
        .create_subkey("Software\\Classes\\AppUserModelId\\ir.mehdi-karami.nikayar")
    {
        let _ = key.set_value("DisplayName", &"نیکایار | Nikayar");
        let _ = key.set_value("IconUri", &icon.to_string_lossy().to_string());
        let _ = key.set_value("ShowInSettings", &1u32);
    }
    for (name, bytes) in [
        ("chime", include_bytes!("../../assets/chime.wav").as_slice()),
        ("bell", include_bytes!("../../assets/bell.wav").as_slice()),
        ("soft", include_bytes!("../../assets/soft.wav").as_slice()),
    ] {
        let path = directory.join("sounds").join(format!("{name}.wav"));
        if !path.exists() {
            let _ = fs::write(path, bytes);
        }
    }
    std::env::set_var("TEMP", directory.join("temp"));
    std::env::set_var("TMP", directory.join("temp"));
    std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", directory.join("webview"));
    if parent.join("runtime/msedgewebview2.exe").exists() {
        std::env::set_var("WEBVIEW2_BROWSER_EXECUTABLE_FOLDER", parent.join("runtime"));
    }
    if std::env::var("NIKAYAR_E2E").is_ok() {
        std::env::set_var(
            "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS",
            "--remote-debugging-port=9223",
        );
    }
    let db = match open_database(&directory) {
        Ok(db) => db,
        Err(error) => {
            rfd::MessageDialog::new()
                .set_title("Nikayar — Database error")
                .set_description(&error)
                .show();
            return;
        }
    };
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_notification::init())
        .manage(db)
        .setup(move |app| {
            let window = tauri::WebviewWindowBuilder::new(
                app,
                "main",
                tauri::WebviewUrl::App("index.html".into()),
            )
            .title("نیکایار | Nikayar")
            .inner_size(1440.0, 920.0)
            .min_inner_size(860.0, 620.0)
            .data_directory(directory.join("webview"))
            .build()?;
            let _ = window.set_focus();
            let show = tauri::menu::MenuItem::with_id(
                app,
                "show",
                "نیکایار | Open Nikayar",
                true,
                None::<&str>,
            )?;
            let quit = tauri::menu::MenuItem::with_id(
                app,
                "quit",
                "خروج کامل | Quit",
                true,
                None::<&str>,
            )?;
            let menu = tauri::menu::Menu::with_items(app, &[&show, &quit])?;
            tauri::tray::TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("نیکایار | Nikayar")
                .menu(&menu)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.unminimize();
                            let _ = w.set_focus();
                        }
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;
            start_reminders(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let db = window.state::<Database>();
                let keep = read(&db)
                    .ok()
                    .and_then(|s| s.document)
                    .map(|d| d["settings"]["closeToTray"] != false)
                    .unwrap_or(true);
                if keep {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            profile::load_profile,
            profile::unlock_profile,
            profile::save_profile,
            load_workspace,
            save_workspace,
            export_file,
            import_file,
            open_data_folder,
            notify,
            notification_history_count,
            recover_history,
            load_history,
            sync_request
        ])
        .run(tauri::generate_context!())
        .expect("Nikayar runtime error");
}

#[cfg(test)]
mod tests {
    use super::*;
    fn sample() -> Value {
        serde_json::json!({"schema":1,"settings":{},"projects":[{"id":"p1","name":"Project"}],"tasks":[{"id":"t1","projectId":"p1","title":"Task","subtasks":[]}]})
    }
    #[test]
    fn validation_rejects_orphans_and_duplicates() {
        let mut value = sample();
        assert!(validate(&value).is_ok());
        value["tasks"][0]["projectId"] = Value::from("unknown");
        assert!(validate(&value).is_err());
        value = sample();
        value["tasks"][0]["id"] = Value::from("p1");
        assert!(validate(&value).is_err());
    }
    #[test]
    fn reminder_offsets_repeats_and_completed() {
        let mut d = sample();
        d["settings"] = serde_json::json!({"timeZone":"Asia/Tehran","reminder":{"enabled":true,"offsets":[60,0],"repeats":2,"interval":15,"sound":"bell"}});
        d["tasks"][0]["dueDate"] = Value::from("2026-11-29");
        d["tasks"][0]["dueTime"] = Value::from("12:00");
        let at = chrono::DateTime::parse_from_rfc3339("2026-11-29T11:00:05+03:30")
            .unwrap()
            .timestamp();
        assert_eq!(reminder_ticks(&d, at).len(), 1);
        assert_eq!(reminder_ticks(&d, at + 900).len(), 1);
        assert_eq!(reminder_ticks(&d, at + 400).len(), 0);
        for repeat in ["daily", "weekly", "monthly", "yearly"] {
            d["tasks"][0]["repeat"] = Value::from(repeat);
            d["tasks"][0]["done"] = Value::Bool(true);
            for offset in [0, 900, 3600, 4500] {
                assert!(reminder_ticks(&d, at + offset).is_empty());
            }
        }
    }
    #[test]
    fn portable_data_selection_uses_unicode_path_and_fallback() {
        let root = std::env::temp_dir().join(format!("nikayar-location-{}", std::process::id()));
        let parent = root.join("مسیر دلخواه with spaces");
        let local = root.join("user-profile");
        assert_eq!(
            resolve_data_directory(&parent, None, Some(local.clone())).unwrap(),
            parent.join("data")
        );
        fs::remove_dir(parent.join("data")).unwrap();
        fs::write(parent.join("data"), "blocks sibling storage").unwrap();
        assert_eq!(
            resolve_data_directory(&parent, None, Some(local.clone())).unwrap(),
            local.join("Nikayar/data")
        );
        let explicit = root.join("explicit workspace");
        assert_eq!(
            resolve_data_directory(&parent, Some(explicit.clone()), Some(local.clone())).unwrap(),
            explicit
        );
        assert!(resolve_data_directory(&parent, Some(parent.join("data")), Some(local)).is_err());
        fs::remove_dir_all(root).unwrap();
    }
    #[test]
    fn transaction_revision_history_and_reopen() {
        let path = std::env::temp_dir().join(format!("nikayar-test-{}", std::process::id()));
        let db = open_database(&path).unwrap();
        assert_eq!(read(&db).unwrap().revision, 0);
        assert_eq!(write(&db, sample(), 0).unwrap(), 1);
        assert!(write(&db, sample(), 0).is_err());
        assert_eq!(write(&db, sample(), 1).unwrap(), 2);
        drop(db);
        let db = open_database(&path).unwrap();
        assert_eq!(read(&db).unwrap().revision, 2);
        assert_eq!(
            db.conn
                .lock()
                .unwrap()
                .query_row("SELECT COUNT(*) FROM history", [], |r| r.get::<_, i64>(0))
                .unwrap(),
            1
        );
        drop(db);
        fs::remove_dir_all(path).unwrap();
    }
}
