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
    pub default_root_dir: String,
    pub is_custom_path: bool,
    pub db_path: String,
    pub backups_dir: String,
    pub exports_dir: String,
    pub db_size_bytes: u64,
    pub backup_count: usize,
    pub engine: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StorageConfig {
    pub custom_root_dir: Option<String>,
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

fn default_plan_root_dir() -> Result<PathBuf, String> {
    let docs = dirs::document_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Не удалось определить папку Документы пользователя".to_string())?;
    Ok(docs.join("Plan"))
}

fn storage_config_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .or_else(dirs::home_dir)
        .ok_or_else(|| "Не удалось определить каталог конфигурации пользователя".to_string())?;
    Ok(base.join("PlanPro").join("storage_config.json"))
}

fn load_storage_config() -> StorageConfig {
    let Ok(cfg_path) = storage_config_path() else {
        return StorageConfig::default();
    };
    let Ok(text) = fs::read_to_string(&cfg_path) else {
        return StorageConfig::default();
    };
    serde_json::from_str::<StorageConfig>(&text).unwrap_or_default()
}

fn save_storage_config(cfg: &StorageConfig) -> Result<(), String> {
    let cfg_path = storage_config_path()?;
    if let Some(parent) = cfg_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Не удалось создать папку настроек: {}", e))?;
    }
    let json = serde_json::to_string_pretty(cfg)
        .map_err(|e| format!("Ошибка сериализации настроек пути: {}", e))?;
    fs::write(&cfg_path, json.as_bytes())
        .map_err(|e| format!("Не удалось сохранить путь хранения БД: {}", e))?;
    Ok(())
}

fn normalize_custom_root(raw: &str) -> Result<PathBuf, String> {
    let trimmed = raw.trim().trim_matches('"').trim();
    if trimmed.is_empty() {
        return Err("Укажите путь к папке хранения базы данных".to_string());
    }
    let mut path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err("Путь должен быть абсолютным (например, D:\\PlanData\\Plan)".to_string());
    }
    // If user pasted a direct path to planpro.db, unwrap to its root folder
    if let Some(fname) = path.file_name().and_then(|n| n.to_str()) {
        if fname.eq_ignore_ascii_case("planpro.db") {
            if let Some(parent) = path.parent() {
                path = parent.to_path_buf();
            }
        }
    }
    // If user selected the "Database" subfolder directly, unwrap one level to avoid Database\Database\planpro.db
    if let Some(fname) = path.file_name().and_then(|n| n.to_str()) {
        if fname.eq_ignore_ascii_case("database") {
            if let Some(parent) = path.parent() {
                path = parent.to_path_buf();
            }
        }
    }
    Ok(path)
}

fn plan_root_dir() -> Result<PathBuf, String> {
    let cfg = load_storage_config();
    if let Some(custom) = cfg.custom_root_dir {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            let p = PathBuf::from(trimmed);
            if p.is_absolute() {
                return Ok(p);
            }
        }
    }
    default_plan_root_dir()
}

fn ensure_folder_structure_at(root: &PathBuf) -> Result<(), String> {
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
            .map_err(|e| format!("Ошибка создания папки {} ({}): {}", sub, root.display(), e))?;
    }
    Ok(())
}

fn ensure_folder_structure() -> Result<PathBuf, String> {
    let root = plan_root_dir()?;
    ensure_folder_structure_at(&root)?;
    Ok(root)
}

fn open_db_at(root: &PathBuf) -> Result<(Connection, PathBuf), String> {
    ensure_folder_structure_at(root)?;
    let db_path = root.join("Database").join("planpro.db");
    let conn = Connection::open(&db_path)
        .map_err(|e| format!("Ошибка открытия SQLite planpro.db ({}): {}", db_path.display(), e))?;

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

fn open_db() -> Result<(Connection, PathBuf), String> {
    let root = plan_root_dir()?;
    open_db_at(&root)
}

fn copy_storage_contents(old_root: &PathBuf, new_root: &PathBuf) -> Result<(), String> {
    // Checkpoint WAL in old DB so planpro.db holds all committed writes
    let old_db_path = old_root.join("Database").join("planpro.db");
    if old_db_path.exists() {
        if let Ok(conn) = Connection::open(&old_db_path) {
            let _ = conn.execute_batch("PRAGMA wal_checkpoint(TRUNCATE);");
        }
        let new_db_path = new_root.join("Database").join("planpro.db");
        fs::copy(&old_db_path, &new_db_path)
            .map_err(|e| format!("Не удалось скопировать файл базы данных planpro.db: {}", e))?;
    }

    // Copy backup files if any exist
    let old_backups = old_root.join("Backups");
    let new_backups = new_root.join("Backups");
    if old_backups.is_dir() {
        fs::create_dir_all(&new_backups).map_err(|e| e.to_string())?;
        if let Ok(entries) = fs::read_dir(&old_backups) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_file() {
                    if let Some(name) = path.file_name() {
                        let _ = fs::copy(&path, new_backups.join(name));
                    }
                }
            }
        }
    }

    // Rewrite backup file_path entries inside the copied SQLite database to point at new_root/Backups
    let new_db_path = new_root.join("Database").join("planpro.db");
    if new_db_path.exists() {
        if let Ok(conn) = Connection::open(&new_db_path) {
            let mut rows_to_fix: Vec<(String, String)> = Vec::new();
            if let Ok(mut stmt) = conn.prepare("SELECT id, file_path FROM backups") {
                if let Ok(iter) = stmt.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))) {
                    for pair in iter.flatten() {
                        rows_to_fix.push(pair);
                    }
                }
            }
            for (id, old_fp) in rows_to_fix {
                let old_path = PathBuf::from(&old_fp);
                if let Some(fname) = old_path.file_name() {
                    let updated = new_backups.join(fname);
                    let _ = conn.execute(
                        "UPDATE backups SET file_path = ?1 WHERE id = ?2",
                        params![updated.to_string_lossy().to_string(), id],
                    );
                }
            }
        }
    }

    Ok(())
}

fn build_storage_info() -> Result<StorageInfo, String> {
    let default_root = default_plan_root_dir()?;
    let root = ensure_folder_structure()?;
    let is_custom_path = root != default_root;
    let (conn, db_path) = open_db_at(&root)?;
    let db_size_bytes = fs::metadata(&db_path).map(|m| m.len()).unwrap_or(0);
    let backup_count: usize = conn
        .query_row("SELECT COUNT(*) FROM backups", [], |row| row.get::<_, i64>(0))
        .unwrap_or(0) as usize;

    let engine = if cfg!(target_os = "macos") {
        "SQLite (WAL) · Локальная ФС macOS"
    } else if cfg!(target_os = "windows") {
        "SQLite (WAL) · Локальная ФС Windows"
    } else {
        "SQLite (WAL) · Локальная ФС"
    }
    .to_string();

    Ok(StorageInfo {
        root_dir: root.to_string_lossy().to_string(),
        default_root_dir: default_root.to_string_lossy().to_string(),
        is_custom_path,
        db_path: db_path.to_string_lossy().to_string(),
        backups_dir: root.join("Backups").to_string_lossy().to_string(),
        exports_dir: root.join("Exports").to_string_lossy().to_string(),
        db_size_bytes,
        backup_count,
        engine,
    })
}

#[tauri::command]
fn get_storage_info() -> Result<StorageInfo, String> {
    build_storage_info()
}

#[tauri::command]
fn pick_storage_folder() -> Result<Option<String>, String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        let current = plan_root_dir()
            .unwrap_or_else(|_| PathBuf::new())
            .to_string_lossy()
            .replace('\'', "''");
        let ps_script = format!(
            "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new(); \
             Add-Type -AssemblyName System.Windows.Forms; \
             $dlg = New-Object System.Windows.Forms.FolderBrowserDialog; \
             $dlg.Description = 'Выберите папку для хранения базы данных ПланПро'; \
             $dlg.ShowNewFolderButton = $true; \
             if ('{}' -and (Test-Path '{}')) {{ $dlg.SelectedPath = '{}' }}; \
             if ($dlg.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) {{ Write-Output $dlg.SelectedPath }}",
            current, current, current
        );
        let output = Command::new("powershell")
            .args(["-NoProfile", "-Sta", "-Command", &ps_script])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Не удалось открыть диалог выбора папки: {}", e))?;
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if selected.is_empty() {
            Ok(None)
        } else {
            Ok(Some(selected))
        }
    }
    #[cfg(target_os = "macos")]
    {
        let output = Command::new("osascript")
            .args([
                "-e",
                "POSIX path of (choose folder with prompt \"Выберите папку для хранения базы данных ПланПро\")",
            ])
            .output()
            .map_err(|e| format!("Не удалось открыть диалог выбора папки: {}", e))?;
        if !output.status.success() {
            return Ok(None);
        }
        let selected = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if selected.is_empty() {
            Ok(None)
        } else {
            Ok(Some(selected))
        }
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        Err("Нативный выбор папки доступен в Windows и macOS версиях приложения".to_string())
    }
}

#[tauri::command]
fn set_storage_root(new_root_dir: String, copy_existing: bool) -> Result<StorageInfo, String> {
    let old_root = plan_root_dir()?;
    let target_root = normalize_custom_root(&new_root_dir)?;
    ensure_folder_structure_at(&target_root)?;

    // Verify write permission inside target Database directory
    let probe = target_root.join("Database").join(".write_test");
    fs::write(&probe, b"ok")
        .map_err(|e| format!("Нет прав на запись в выбранную папку ({}): {}", target_root.display(), e))?;
    let _ = fs::remove_file(&probe);

    if copy_existing && old_root != target_root {
        copy_storage_contents(&old_root, &target_root)?;
    }

    // Verify SQLite opens cleanly at the new location before updating config pointer
    let _ = open_db_at(&target_root)?;

    let default_root = default_plan_root_dir()?;
    let cfg = StorageConfig {
        custom_root_dir: if target_root == default_root {
            None
        } else {
            Some(target_root.to_string_lossy().to_string())
        },
    };
    save_storage_config(&cfg)?;
    build_storage_info()
}

#[tauri::command]
fn reset_storage_root(copy_existing: bool) -> Result<StorageInfo, String> {
    let default_root = default_plan_root_dir()?;
    set_storage_root(default_root.to_string_lossy().to_string(), copy_existing)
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
            save_export_file,
            pick_storage_folder,
            set_storage_root,
            reset_storage_root
        ])
        .run(tauri::generate_context!())
        .expect("Ошибка запуска desktop-приложения ПланПро");
}
