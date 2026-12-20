use crate::security::{is_protected_system_path, sanitize_filename};
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

const MAX_TEXT_READ_BYTES: u64 = 200_000;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub full_path: String,
    pub is_dir: bool,
    pub size: Option<u64>,
    pub mtime: Option<String>,
    pub birthtime: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SubdirEntry {
    pub name: String,
    pub full_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileStat {
    pub size: u64,
    pub mtime: Option<String>,
    pub birthtime: Option<String>,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReadTextResult {
    pub content: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuccessResult {
    pub success: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RenameResult {
    pub success: bool,
    pub new_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreatedResult {
    pub success: bool,
    pub file_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HomeDirs {
    pub home: String,
    pub desktop: String,
    pub downloads: String,
    pub documents: String,
    pub applications: String,
    pub pictures: String,
    pub music: String,
    pub movies: String,
    pub trash: String,
}

pub fn system_time_to_iso(t: SystemTime) -> String {
    let dt: DateTime<Utc> = t.into();
    dt.to_rfc3339()
}

pub fn readdir_sync(dir_path: &str, include_hidden: bool) -> Result<Vec<FileEntry>, String> {
    let read = fs::read_dir(dir_path).map_err(|e| e.to_string())?;
    let mut entries = Vec::new();

    for item in read.flatten() {
        let name = item.file_name().to_string_lossy().into_owned();
        if !include_hidden && name.starts_with('.') {
            continue;
        }
        let full_path = item.path();
        let meta = fs::metadata(&full_path).ok();
        let is_dir = meta
            .as_ref()
            .map(|m| m.is_dir())
            .unwrap_or_else(|| item.file_type().map(|ft| ft.is_dir()).unwrap_or(false));

        let size = meta.as_ref().map(|m| m.len());
        let mtime = meta
            .as_ref()
            .and_then(|m| m.modified().ok())
            .map(system_time_to_iso);
        let birthtime = meta
            .as_ref()
            .and_then(|m| m.created().ok())
            .map(system_time_to_iso);

        entries.push(FileEntry {
            name,
            full_path: full_path.to_string_lossy().into_owned(),
            is_dir,
            size,
            mtime,
            birthtime,
        });
    }

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(entries)
}

pub fn subdirs_sync(dir_path: &str) -> Vec<SubdirEntry> {
    let Ok(read) = fs::read_dir(dir_path) else {
        return Vec::new();
    };
    let mut dirs_out = Vec::new();
    for item in read.flatten() {
        let name = item.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let is_dir = item.file_type().map(|ft| ft.is_dir()).unwrap_or(false);
        if is_dir {
            dirs_out.push(SubdirEntry {
                name,
                full_path: item.path().to_string_lossy().into_owned(),
            });
        }
    }
    dirs_out.sort_by_key(|a| a.name.to_lowercase());
    dirs_out
}

pub fn stat_sync(file_path: &str) -> Result<FileStat, String> {
    let meta = fs::metadata(file_path).map_err(|e| e.to_string())?;
    Ok(FileStat {
        size: meta.len(),
        mtime: meta.modified().ok().map(system_time_to_iso),
        birthtime: meta.created().ok().map(system_time_to_iso),
        is_dir: meta.is_dir(),
    })
}

/// Reads up to `MAX_TEXT_READ_BYTES` (200 KB) from a regular file without loading huge files into RAM.
pub fn read_text_bounded(file_path: &str) -> Result<ReadTextResult, String> {
    let meta = fs::metadata(file_path).map_err(|e| e.to_string())?;
    if !meta.is_file() {
        return Err("Not a regular file".to_string());
    }
    let file = File::open(file_path).map_err(|e| e.to_string())?;
    let mut bytes = Vec::with_capacity(meta.len().min(MAX_TEXT_READ_BYTES) as usize);
    file.take(MAX_TEXT_READ_BYTES)
        .read_to_end(&mut bytes)
        .map_err(|e| e.to_string())?;

    let content = String::from_utf8_lossy(&bytes).into_owned();
    Ok(ReadTextResult { content })
}

pub fn write_file_sync(file_path: &str, content: &str) -> Result<SuccessResult, String> {
    if is_protected_system_path(file_path) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }
    fs::write(file_path, content.as_bytes()).map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
}

pub fn rename_sync(old_path: &str, new_name: &str) -> Result<RenameResult, String> {
    if is_protected_system_path(old_path) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }
    let safe_name = sanitize_filename(new_name).map_err(|e| e.to_string())?;
    let parent = Path::new(old_path)
        .parent()
        .ok_or_else(|| "Ruta padre inválida.".to_string())?;
    let new_path = parent.join(safe_name);
    fs::rename(old_path, &new_path).map_err(|e| e.to_string())?;
    Ok(RenameResult {
        success: true,
        new_path: new_path.to_string_lossy().into_owned(),
    })
}

fn copy_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    let meta = fs::symlink_metadata(src).map_err(|e| e.to_string())?;
    if meta.is_dir() {
        // Prevent copying a directory into itself
        if let (Ok(c_src), Ok(c_dst_parent)) = (
            src.canonicalize(),
            dst.parent().unwrap_or(dst).canonicalize(),
        ) {
            if c_dst_parent.starts_with(&c_src) {
                return Err("No se puede copiar una carpeta dentro de sí misma.".to_string());
            }
        }
        fs::create_dir_all(dst).map_err(|e| e.to_string())?;
        for entry in fs::read_dir(src).map_err(|e| e.to_string())? {
            let entry = entry.map_err(|e| e.to_string())?;
            copy_recursive(&entry.path(), &dst.join(entry.file_name()))?;
        }
    } else {
        fs::copy(src, dst).map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub fn copy_sync(source_paths: &[String], dest_dir: &str) -> Result<SuccessResult, String> {
    let dest_root = Path::new(dest_dir);
    for src in source_paths {
        let src_path = Path::new(src);
        let file_name = src_path
            .file_name()
            .ok_or_else(|| format!("Ruta origen inválida: {src}"))?;
        let dest_path = dest_root.join(file_name);
        copy_recursive(src_path, &dest_path)?;
    }
    Ok(SuccessResult { success: true })
}

pub fn move_sync(source_paths: &[String], dest_dir: &str) -> Result<SuccessResult, String> {
    let dest_root = Path::new(dest_dir);
    for src in source_paths {
        if is_protected_system_path(src) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }
        let src_path = Path::new(src);
        let file_name = src_path
            .file_name()
            .ok_or_else(|| format!("Ruta origen inválida: {src}"))?;
        let dest_path = dest_root.join(file_name);

        if let Err(err) = fs::rename(src_path, &dest_path) {
            // Cross-device link (EXDEV = 18 on macOS/Linux): fallback to copy + remove
            if err.raw_os_error() == Some(18) {
                copy_recursive(src_path, &dest_path)?;
                if src_path.is_dir() {
                    fs::remove_dir_all(src_path).map_err(|e| e.to_string())?;
                } else {
                    fs::remove_file(src_path).map_err(|e| e.to_string())?;
                }
            } else {
                return Err(err.to_string());
            }
        }
    }
    Ok(SuccessResult { success: true })
}

pub fn create_file_sync(file_path: &str) -> Result<CreatedResult, String> {
    if is_protected_system_path(file_path) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }
    let path = Path::new(file_path);
    let parent = path
        .parent()
        .ok_or_else(|| "Ruta padre inválida.".to_string())?;
    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or_else(|| "Nuevo_Archivo".to_string());
    let ext = path
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();

    let mut final_path: PathBuf = path.to_path_buf();
    let mut idx = 1usize;
    while final_path.exists() {
        final_path = parent.join(format!("{stem} {idx}{ext}"));
        idx += 1;
    }

    fs::write(&final_path, b"").map_err(|e| e.to_string())?;
    Ok(CreatedResult {
        success: true,
        file_path: final_path.to_string_lossy().into_owned(),
    })
}

pub fn create_folder_sync(folder_path: &str) -> Result<CreatedResult, String> {
    if is_protected_system_path(folder_path) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }
    let mut final_path = PathBuf::from(folder_path);
    let mut idx = 1usize;
    while final_path.exists() {
        final_path = PathBuf::from(format!("{folder_path} {idx}"));
        idx += 1;
    }

    fs::create_dir(&final_path).map_err(|e| e.to_string())?;
    Ok(CreatedResult {
        success: true,
        file_path: final_path.to_string_lossy().into_owned(),
    })
}

pub fn delete_sync(target_paths: &[String]) -> Result<SuccessResult, String> {
    for p in target_paths {
        if is_protected_system_path(p) {
            return Err(
                "Acceso denegado: no se puede eliminar un directorio crítico del sistema."
                    .to_string(),
            );
        }
        let path = Path::new(p);
        if path.is_dir() {
            fs::remove_dir_all(path).map_err(|e| e.to_string())?;
        } else if path.exists() || path.symlink_metadata().is_ok() {
            fs::remove_file(path).map_err(|e| e.to_string())?;
        }
    }
    Ok(SuccessResult { success: true })
}

pub fn get_home_dirs_sync() -> HomeDirs {
    let home = dirs::home_dir().unwrap_or_else(|| PathBuf::from("/"));
    let join = |sub: &str| home.join(sub).to_string_lossy().into_owned();
    HomeDirs {
        home: home.to_string_lossy().into_owned(),
        desktop: join("Desktop"),
        downloads: join("Downloads"),
        documents: join("Documents"),
        applications: "/Applications".to_string(),
        pictures: join("Pictures"),
        music: join("Music"),
        movies: join("Movies"),
        trash: join(".Trash"),
    }
}

pub fn get_icloud_path_sync() -> Option<String> {
    let drive = dirs::home_dir()?
        .join("Library")
        .join("Mobile Documents")
        .join("com~apple~CloudDocs");
    drive.exists().then(|| drive.to_string_lossy().into_owned())
}

// ── Tauri Async Commands ─────────────────────────────────────────────────────

#[tauri::command]
pub async fn fs_readdir(
    dir_path: String,
    include_hidden: Option<bool>,
) -> Result<Vec<FileEntry>, String> {
    let hidden = include_hidden.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || readdir_sync(&dir_path, hidden))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_subdirs(dir_path: String) -> Result<Vec<SubdirEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || subdirs_sync(&dir_path))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fs_stat(file_path: String) -> Result<FileStat, String> {
    tauri::async_runtime::spawn_blocking(move || stat_sync(&file_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_read_text(file_path: String) -> Result<ReadTextResult, String> {
    tauri::async_runtime::spawn_blocking(move || read_text_bounded(&file_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_write_file(file_path: String, content: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || write_file_sync(&file_path, &content))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_rename(old_path: String, new_name: String) -> Result<RenameResult, String> {
    tauri::async_runtime::spawn_blocking(move || rename_sync(&old_path, &new_name))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_copy(source_paths: Vec<String>, dest_dir: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || copy_sync(&source_paths, &dest_dir))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_move(source_paths: Vec<String>, dest_dir: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || move_sync(&source_paths, &dest_dir))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_create_file(file_path: String) -> Result<CreatedResult, String> {
    tauri::async_runtime::spawn_blocking(move || create_file_sync(&file_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_create_folder(folder_path: String) -> Result<CreatedResult, String> {
    tauri::async_runtime::spawn_blocking(move || create_folder_sync(&folder_path))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_delete(target_paths: Vec<String>) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || delete_sync(&target_paths))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn fs_get_home_dirs() -> HomeDirs {
    get_home_dirs_sync()
}

#[tauri::command]
pub fn fs_get_icloud_path() -> Option<String> {
    get_icloud_path_sync()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn readdir_sorts_dirs_first_and_filters_hidden() {
        let dir = TempDir::new().unwrap();
        fs::write(dir.path().join("zebra.txt"), "hello").unwrap();
        fs::write(dir.path().join(".secret"), "hidden").unwrap();
        fs::create_dir(dir.path().join("alpha_dir")).unwrap();

        let entries = readdir_sync(dir.path().to_str().unwrap(), false).unwrap();
        assert_eq!(entries.len(), 2);
        assert_eq!(entries[0].name, "alpha_dir");
        assert!(entries[0].is_dir);
        assert_eq!(entries[1].name, "zebra.txt");
        assert!(!entries[1].is_dir);
    }

    #[test]
    fn read_text_enforces_200kb_memory_bound() {
        let dir = TempDir::new().unwrap();
        let big_file = dir.path().join("huge.txt");
        let data = "a".repeat(300_000);
        fs::write(&big_file, &data).unwrap();

        let res = read_text_bounded(big_file.to_str().unwrap()).unwrap();
        assert_eq!(res.content.len(), 200_000);
    }

    #[test]
    fn create_file_and_folder_auto_increment_names() {
        let dir = TempDir::new().unwrap();
        let fp = dir.path().join("note.txt");
        let r1 = create_file_sync(fp.to_str().unwrap()).unwrap();
        let r2 = create_file_sync(fp.to_str().unwrap()).unwrap();
        assert!(r1.file_path.ends_with("note.txt"));
        assert!(r2.file_path.ends_with("note 1.txt"));

        let dp = dir.path().join("Folder");
        let d1 = create_folder_sync(dp.to_str().unwrap()).unwrap();
        let d2 = create_folder_sync(dp.to_str().unwrap()).unwrap();
        assert!(d1.file_path.ends_with("Folder"));
        assert!(d2.file_path.ends_with("Folder 1"));
    }

    #[test]
    fn rename_blocks_path_traversal_and_delete_blocks_root() {
        let dir = TempDir::new().unwrap();
        let fp = dir.path().join("a.txt");
        fs::write(&fp, "ok").unwrap();

        assert!(rename_sync(fp.to_str().unwrap(), "../escape.txt").is_err());
        assert!(delete_sync(&["/".to_string()]).is_err());
        assert!(delete_sync(&["/System".to_string()]).is_err());
    }

    #[test]
    fn copy_and_move_work_recursively() {
        let dir = TempDir::new().unwrap();
        let src_dir = dir.path().join("src_sub");
        let dst_dir = dir.path().join("dst_sub");
        fs::create_dir(&src_dir).unwrap();
        fs::create_dir(&dst_dir).unwrap();
        fs::write(src_dir.join("hello.txt"), "world").unwrap();

        copy_sync(
            &[src_dir.to_string_lossy().into_owned()],
            dst_dir.to_str().unwrap(),
        )
        .unwrap();
        assert!(dst_dir.join("src_sub").join("hello.txt").exists());

        let dst_move = dir.path().join("moved");
        fs::create_dir(&dst_move).unwrap();
        move_sync(
            &[src_dir.to_string_lossy().into_owned()],
            dst_move.to_str().unwrap(),
        )
        .unwrap();
        assert!(!src_dir.exists());
        assert!(dst_move.join("src_sub").join("hello.txt").exists());
    }
}
