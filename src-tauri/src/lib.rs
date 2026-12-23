use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageInfo {
    pub root_dir: String,
    pub db_path: String,
    pub backups_dir: String,
    pub exports_dir: String,
    pub db_size_bytes: u64,
    pub backup_count: usize,
    pub engine: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupMeta {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub size_bytes: u64,
    pub employee_count: usize,
    pub location_count: usize,
    pub object_count: usize,
}

fn plan_root_dir() -> Result<PathBuf, String> {
    let docs = dirs::document_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Не удалось определить папку Документы пользователя".to_string())?;
    Ok(docs.join("Plan"))
}

fn ensure_folder_structure() -> Result<PathBuf, String> {
    let root = plan_root_dir()?;
    let subdirs = [
        "Database",
        "Backups",
        "Imports",
        "Exports",
        "Attachments",
        "Plans",
        "Settings",
    ];
    for sub in subdirs {
        fs::create_dir_all(root.join(sub))
            .map_err(|e| format!("Ошибка создания папки {}: {}", sub, e))?;
    }
    Ok(root)
}

fn open_db() -> Result<(Connection, PathBuf), String> {
    let root = ensure_folder_structure()?;
    let db_path = root.join("Database").join("planpro.db");
    let conn = Connection::open(&db_path)
        .map_err(|e| format!("Ошибка открытия SQLite planpro.db: {}", e))?;

    // Crash-safe journaling and schema initialization
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = FULL;
        CREATE TABLE IF NOT EXISTS app_state (
            id TEXT PRIMARY KEY,
            payload TEXT NOT NULL,
            updated_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS backups (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            employee_count INTEGER NOT NULL,
            location_count INTEGER NOT NULL,
            object_count INTEGER NOT NULL,
            file_path TEXT NOT NULL
        );
        ",
    )
    .map_err(|e| format!("Ошибка инициализации схемы SQLite: {}", e))?;

    Ok((conn, db_path))
}

#[tauri::command]
fn get_storage_info() -> Result<StorageInfo, String> {
    let root = ensure_folder_structure()?;
    let (conn, db_path) = open_db()?;
    let db_size_bytes = fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);
    let backup_count: usize = conn
        .query_row("SELECT COUNT(*) FROM backups", [], |row| row.get::<_, i64>(0))
        .unwrap_or(0) as usize;

    Ok(StorageInfo {
        root_dir: root.to_string_lossy().to_string(),
        db_path: db_path.to_string_lossy().to_string(),
        backups_dir: root.join("Backups").to_string_lossy().to_string(),
        exports_dir: root.join("Exports").to_string_lossy().to_string(),
        db_size_bytes,
        backup_count,
        engine: "SQLite (WAL) · Локальная ФС Windows".to_string(),
    })
}

#[tauri::command]
fn load_db_state() -> Result<Option<String>, String> {
    let (conn, _) = open_db()?;
    let mut stmt = conn
        .prepare("SELECT payload FROM app_state WHERE id = 'main'")
        .map_err(|e| e.to_string())?;
    let mut rows = stmt.query([]).map_err(|e| e.to_string())?;
    if let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let payload: String = row.get(0).map_err(|e| e.to_string())?;
        Ok(Some(payload))
    } else {
        Ok(None)
    }
}

#[tauri::command]
fn save_db_state(payload: String) -> Result<(), String> {
    let (mut conn, _) = open_db()?;
    let now = Utc::now().to_rfc3339();
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO app_state (id, payload, updated_at) VALUES ('main', ?1, ?2)
         ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at",
        params![payload, now],
    )
    .map_err(|e| format!("Ошибка записи в SQLite: {}", e))?;
    tx.commit().map_err(|e| format!("Ошибка фиксации транзакции: {}", e))?;
    Ok(())
}

#[tauri::command]
fn create_backup(
    id: String,
    name: String,
    payload: String,
    employee_count: usize,
    location_count: usize,
    object_count: usize,
) -> Result<BackupMeta, String> {
    let root = ensure_folder_structure()?;
    let (conn, db_path) = open_db()?;
    let backups_dir = root.join("Backups");

    let json_path = backups_dir.join(format!("{}.json", id));
    fs::write(&json_path, payload.as_bytes())
        .map_err(|e| format!("Не удалось записать файл резервной копии: {}", e))?;

    // Also copy raw SQLite database file as safety snapshot
    let db_copy_path = backups_dir.join(format!("{}.db", id));
    let _ = fs::copy(&db_path, &db_copy_path);

    let size_bytes = payload.as_bytes().len() as u64;
    let created_at = Utc::now().to_rfc3339();

    conn.execute(
        "INSERT INTO backups (id, name, created_at, size_bytes, employee_count, location_count, object_count, file_path)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        params![
            id,
            name,
            created_at,
            size_bytes as i64,
            employee_count as i64,
            location_count as i64,
            object_count as i64,
            json_path.to_string_lossy().to_string()
        ],
    )
    .map_err(|e| format!("Ошибка регистрации копии в SQLite: {}", e))?;

    Ok(BackupMeta {
        id,
        name,
        created_at,
        size_bytes,
        employee_count,
        location_count,
        object_count,
    })
}

#[tauri::command]
fn list_backups() -> Result<Vec<BackupMeta>, String> {
    let (conn, _) = open_db()?;
    let mut stmt = conn
        .prepare(
            "SELECT id, name, created_at, size_bytes, employee_count, location_count, object_count
             FROM backups ORDER BY created_at DESC",
        )
        .map_err(|e| e.to_string())?;
    let iter = stmt
        .query_map([], |row| {
            Ok(BackupMeta {
                id: row.get(0)?,
                name: row.get(1)?,
                created_at: row.get(2)?,
                size_bytes: row.get::<_, i64>(3)? as u64,
                employee_count: row.get::<_, i64>(4)? as usize,
                location_count: row.get::<_, i64>(5)? as usize,
                object_count: row.get::<_, i64>(6)? as usize,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for item in iter.flatten() {
        out.push(item);
    }
    Ok(out)
}

#[tauri::command]
fn load_backup(id: String) -> Result<Option<String>, String> {
    let (conn, _) = open_db()?;
    let file_path: Result<String, _> = conn.query_row(
        "SELECT file_path FROM backups WHERE id = ?1",
        params![id],
        |row| row.get(0),
    );
    match file_path {
        Ok(p) => {
            let content = fs::read_to_string(&p)
                .map_err(|e| format!("Ошибка чтения резервной копии: {}", e))?;
            Ok(Some(content))
        }
        Err(_) => Ok(None),
    }
}

#[tauri::command]
fn delete_backup(id: String) -> Result<(), String> {
    let root = ensure_folder_structure()?;
    let (conn, _) = open_db()?;
    let backups_dir = root.join("Backups");
    let _ = fs::remove_file(backups_dir.join(format!("{}.json", id)));
    let _ = fs::remove_file(backups_dir.join(format!("{}.db", id)));
    conn.execute("DELETE FROM backups WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn open_storage_folder() -> Result<(), String> {
    let root = ensure_folder_structure()?;
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(&root)
            .spawn()
            .map_err(|e| format!("Не удалось открыть Проводник: {}", e))?;
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open").arg(&root).spawn().map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "linux")]
    {
        Command::new("xdg-open").arg(&root).spawn().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn sanitize_filename(raw: &str) -> Result<String, String> {
    let candidate = raw.rsplit(['/', '\\']).next().unwrap_or(raw).trim();
    if candidate.is_empty() || candidate == "." || candidate == ".." {
        return Err("Некорректное имя файла".to_string());
    }
    let cleaned: String = candidate
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || c.is_control() {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim().trim_end_matches('.');
    if trimmed.is_empty() {
        return Err("Некорректное имя файла".to_string());
    }
    Ok(trimmed.to_string())
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    fn val(b: u8) -> Option<u8> {
        match b {
            b'A'..=b'Z' => Some(b - b'A'),
            b'a'..=b'z' => Some(b - b'a' + 26),
            b'0'..=b'9' => Some(b - b'0' + 52),
            b'+' => Some(62),
            b'/' => Some(63),
            _ => None,
        }
    }

    let bytes: Vec<u8> = input
        .bytes()
        .filter(|b| !b.is_ascii_whitespace())
        .collect();
    if bytes.is_empty() {
        return Ok(Vec::new());
    }
    if bytes.len() % 4 != 0 {
        return Err("Некорректный формат base64".to_string());
    }

    let mut out = Vec::with_capacity((bytes.len() / 4) * 3);
    for chunk in bytes.chunks_exact(4) {
        let a = val(chunk[0]).ok_or_else(|| "Ошибка декодирования base64".to_string())?;
        let b = val(chunk[1]).ok_or_else(|| "Ошибка декодирования base64".to_string())?;
        out.push((a << 2) | (b >> 4));

        if chunk[2] != b'=' {
            let c = val(chunk[2]).ok_or_else(|| "Ошибка декодирования base64".to_string())?;
            out.push((b << 4) | (c >> 2));
            if chunk[3] != b'=' {
                let d = val(chunk[3]).ok_or_else(|| "Ошибка декодирования base64".to_string())?;
                out.push((c << 6) | d);
            }
        }
    }
    Ok(out)
}

#[tauri::command]
fn save_export_file(filename: String, base64_data: String) -> Result<String, String> {
    let safe_name = sanitize_filename(&filename)?;
    let bytes = decode_base64(&base64_data)?;

    let target_dir = match dirs::download_dir() {
        Some(dir) => dir,
        None => ensure_folder_structure()?.join("Exports"),
    };
    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Не удалось открыть папку сохранения: {}", e))?;

    let target_path = target_dir.join(&safe_name);
    fs::write(&target_path, &bytes)
        .map_err(|e| format!("Не удалось сохранить файл {}: {}", safe_name, e))?;

    Ok(target_path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Ensure Documents\Plan folder structure and SQLite database exist on first launch
    let _ = open_db();

    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            get_storage_info,
            load_db_state,
            save_db_state,
            create_backup,
            list_backups,
            load_backup,
            delete_backup,
            open_storage_folder,
            save_export_file
        ])
        .run(tauri::generate_context!())
        .expect("Ошибка запуска desktop-приложения ПланПро");
}
