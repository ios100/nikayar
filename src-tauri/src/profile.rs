use crate::Database;
use ring::{
    pbkdf2,
    rand::{SecureRandom, SystemRandom},
};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{num::NonZeroU32, sync::atomic::Ordering};
use tauri::{Manager, State};

const ITERATIONS: NonZeroU32 = NonZeroU32::new(600_000).unwrap();

#[derive(Deserialize, Serialize)]
struct Credential {
    salt: [u8; 16],
    digest: [u8; 32],
}

impl Credential {
    fn new(password: &str) -> Result<Self, String> {
        let mut salt = [0; 16];
        SystemRandom::new()
            .fill(&mut salt)
            .map_err(|e| e.to_string())?;
        let mut digest = [0; 32];
        pbkdf2::derive(
            pbkdf2::PBKDF2_HMAC_SHA256,
            ITERATIONS,
            &salt,
            password.as_bytes(),
            &mut digest,
        );
        Ok(Self { salt, digest })
    }

    fn verify(&self, password: &str) -> Result<(), String> {
        if password.chars().count() > 256 {
            return Err("wrong_password".into());
        }
        pbkdf2::verify(
            pbkdf2::PBKDF2_HMAC_SHA256,
            ITERATIONS,
            &self.salt,
            password.as_bytes(),
            &self.digest,
        )
        .map_err(|_| "wrong_password".into())
    }
}

#[derive(Default)]
struct StoredProfile {
    name: String,
    photo: Option<String>,
    credential: Option<Credential>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    name: String,
    photo: Option<String>,
    has_password: bool,
}

impl From<StoredProfile> for Profile {
    fn from(profile: StoredProfile) -> Self {
        Self {
            name: profile.name,
            photo: profile.photo,
            has_password: profile.credential.is_some(),
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileUpdate {
    name: String,
    photo: Option<String>,
    current_password: String,
    new_password: String,
}

pub fn initialize(conn: &Connection) -> Result<bool, String> {
    conn.execute_batch("CREATE TABLE IF NOT EXISTS profile (id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, photo TEXT, credential TEXT);")
        .map_err(|e| e.to_string())?;
    let has_password = conn
        .query_row(
            "SELECT credential IS NOT NULL FROM profile WHERE id=1",
            [],
            |row| row.get::<_, bool>(0),
        )
        .optional()
        .map_err(|e| e.to_string())?
        .unwrap_or(false);
    Ok(!has_password)
}

fn read(conn: &Connection) -> Result<StoredProfile, String> {
    let row = conn
        .query_row(
            "SELECT name, photo, credential FROM profile WHERE id=1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get::<_, Option<String>>(2)?)),
        )
        .optional()
        .map_err(|e| e.to_string())?;
    let Some((name, photo, credential)) = row else {
        return Ok(StoredProfile::default());
    };
    let credential = credential
        .as_deref()
        .map(serde_json::from_str)
        .transpose()
        .map_err(|e| e.to_string())?;
    Ok(StoredProfile {
        name,
        photo,
        credential,
    })
}

#[tauri::command]
pub fn load_profile(db: State<Database>) -> Result<Option<Profile>, String> {
    if db.require_unlocked().is_err() {
        return Ok(None);
    }
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    read(&conn).map(|stored| Some(stored.into()))
}

fn unlock(db: &Database, password: &str) -> Result<Profile, String> {
    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let stored = read(&conn)?;
    if let Some(credential) = &stored.credential {
        credential.verify(password)?;
    }
    db.unlocked.store(true, Ordering::Release);
    Ok(stored.into())
}

#[tauri::command]
pub async fn unlock_profile(app: tauri::AppHandle, password: String) -> Result<Profile, String> {
    tauri::async_runtime::spawn_blocking(move || unlock(&app.state::<Database>(), &password))
        .await
        .map_err(|e| e.to_string())?
}

fn update_profile(db: &Database, update: ProfileUpdate) -> Result<Profile, String> {
    db.require_unlocked()?;
    let name = update.name.trim();
    if name.chars().count() > 100 {
        return Err("Invalid profile name".into());
    }
    if let Some(photo) = &update.photo {
        let valid = photo.len() <= 150_000
            && photo
                .strip_prefix("data:image/jpeg;base64,")
                .is_some_and(|encoded| {
                    encoded.starts_with("/9j/")
                        && encoded
                            .bytes()
                            .all(|c| c.is_ascii_alphanumeric() || b"+/=".contains(&c))
                });
        if !valid {
            return Err("Invalid profile photo".into());
        }
    }

    let conn = db.conn.lock().map_err(|e| e.to_string())?;
    let mut stored = read(&conn)?;
    if !update.new_password.is_empty() {
        if update.new_password.trim().is_empty() || update.new_password.chars().count() > 256 {
            return Err("Invalid password".into());
        }
        if let Some(credential) = &stored.credential {
            credential.verify(&update.current_password)?;
        }
        stored.credential = Some(Credential::new(&update.new_password)?);
    }
    stored.name = name.to_owned();
    stored.photo = update.photo;
    let credential = stored
        .credential
        .as_ref()
        .map(serde_json::to_string)
        .transpose()
        .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO profile VALUES (1,?1,?2,?3) ON CONFLICT(id) DO UPDATE SET name=excluded.name,photo=excluded.photo,credential=excluded.credential",
        params![stored.name, stored.photo, credential],
    ).map_err(|e| e.to_string())?;
    Ok(stored.into())
}

#[tauri::command]
pub async fn save_profile(app: tauri::AppHandle, update: ProfileUpdate) -> Result<Profile, String> {
    tauri::async_runtime::spawn_blocking(move || update_profile(&app.state::<Database>(), update))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_existing_workspace_across_restarts_and_changes_password() {
        let directory =
            std::env::temp_dir().join(format!("nikayar-profile-{}", std::process::id()));
        let db = crate::open_database(&directory).unwrap();
        let document = serde_json::json!({"schema":1,"settings":{},"projects":[],"tasks":[]});
        crate::write(&db, document.clone(), 0).unwrap();

        let update = |current: &str, new: &str| ProfileUpdate {
            name: "کاربر آزمایشی".into(),
            photo: None,
            current_password: current.into(),
            new_password: new.into(),
        };
        assert!(
            update_profile(&db, update("", "test-first"))
                .unwrap()
                .has_password
        );
        drop(db);

        let db = crate::open_database(&directory).unwrap();
        assert!(crate::read(&db).is_err());
        assert!(crate::write(&db, document.clone(), 1).is_err());
        assert!(update_profile(&db, update("test-first", "test-next")).is_err());
        assert!(unlock(&db, "wrong").is_err());
        assert!(crate::read(&db).is_err());
        assert_eq!(unlock(&db, "test-first").unwrap().name, "کاربر آزمایشی");
        assert_eq!(crate::read(&db).unwrap().document, Some(document));
        assert!(update_profile(&db, update("wrong", "test-next")).is_err());
        assert!(
            update_profile(&db, update("test-first", "test-next"))
                .unwrap()
                .has_password
        );
        let stored: String = db
            .conn
            .lock()
            .unwrap()
            .query_row("SELECT credential FROM profile WHERE id=1", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert!(!stored.contains("test-first") && !stored.contains("test-next"));
        drop(db);

        let db = crate::open_database(&directory).unwrap();
        assert!(unlock(&db, "test-first").is_err());
        assert!(unlock(&db, "test-next").is_ok());
        drop(db);
        std::fs::remove_dir_all(directory).unwrap();
    }
}
