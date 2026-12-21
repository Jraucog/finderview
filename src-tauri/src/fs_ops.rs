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
    let old = Path::new(old_path);
    let parent = old
        .parent()
        .ok_or_else(|| "Ruta padre inválida.".to_string())?;
    let new_path = parent.join(&safe_name);
    if path_exists_or_symlink(&new_path) && !same_path(old, &new_path) {
        return Err(format!("Ya existe un elemento llamado '{}'.", safe_name));
    }
    fs::rename(old, &new_path).map_err(|e| e.to_string())?;
    Ok(RenameResult {
        success: true,
        new_path: new_path.to_string_lossy().into_owned(),
    })
}

fn path_exists_or_symlink(path: &Path) -> bool {
    path.exists() || path.symlink_metadata().is_ok()
}

fn is_symlink(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .map(|m| m.file_type().is_symlink())
        .unwrap_or(false)
}

fn ensure_source_accessible(src_path: &Path, raw_src: &str) -> Result<(), String> {
    if !path_exists_or_symlink(src_path) {
        return Err(format!("Ruta origen no encontrada: {raw_src}"));
    }
    fs::symlink_metadata(src_path).map_err(|e| format!("No se pudo acceder a '{raw_src}': {e}"))?;
    Ok(())
}

fn same_path(a: &Path, b: &Path) -> bool {
    if is_symlink(a) || is_symlink(b) {
        return crate::security::normalize_lexical(a) == crate::security::normalize_lexical(b);
    }
    match (a.canonicalize(), b.canonicalize()) {
        (Ok(ca), Ok(cb)) => ca == cb,
        _ => crate::security::normalize_lexical(a) == crate::security::normalize_lexical(b),
    }
}

fn is_dir_self_nested(src: &Path, dst: &Path) -> bool {
    let is_dir = fs::symlink_metadata(src)
        .map(|m| m.is_dir())
        .unwrap_or(false);
    if !is_dir {
        return false;
    }
    if let (Ok(c_src), Ok(c_dst_parent)) = (
        src.canonicalize(),
        dst.parent().unwrap_or(dst).canonicalize(),
    ) {
        return c_dst_parent.starts_with(&c_src);
    }
    false
}

fn remove_existing_target(path: &Path) -> Result<(), String> {
    if is_protected_system_path(&path.to_string_lossy()) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }
    match fs::symlink_metadata(path) {
        Ok(meta) => {
            if meta.is_dir() {
                fs::remove_dir_all(path).map_err(|e| e.to_string())
            } else {
                fs::remove_file(path).map_err(|e| e.to_string())
            }
        }
        Err(_) => Ok(()),
    }
}

fn split_stem_and_ext(path: &Path, is_dir: bool) -> Result<(String, String), String> {
    let file_name = path
        .file_name()
        .ok_or_else(|| format!("Ruta origen inválida: {}", path.display()))?
        .to_string_lossy()
        .into_owned();

    if is_dir {
        return Ok((file_name, String::new()));
    }

    let stem = path
        .file_stem()
        .map(|s| s.to_string_lossy().into_owned())
        .unwrap_or(file_name);
    let ext = path
        .extension()
        .map(|e| format!(".{}", e.to_string_lossy()))
        .unwrap_or_default();
    Ok((stem, ext))
}

fn unique_keep_both_path(dest_root: &Path, src_path: &Path) -> Result<PathBuf, String> {
    let is_dir = fs::symlink_metadata(src_path)
        .map(|m| m.is_dir())
        .unwrap_or(false);
    let (stem, ext) = split_stem_and_ext(src_path, is_dir)?;
    let mut idx = 1usize;
    loop {
        let candidate = dest_root.join(format!("{stem} {idx}{ext}"));
        if !path_exists_or_symlink(&candidate) {
            return Ok(candidate);
        }
        idx += 1;
    }
}

fn unique_duplicate_path(src_path: &Path) -> Result<PathBuf, String> {
    let parent = src_path
        .parent()
        .ok_or_else(|| format!("Ruta padre inválida: {}", src_path.display()))?;
    let is_dir = fs::symlink_metadata(src_path)
        .map(|m| m.is_dir())
        .unwrap_or(false);
    let (stem, ext) = split_stem_and_ext(src_path, is_dir)?;

    let first = parent.join(format!("{stem} copy{ext}"));
    if !path_exists_or_symlink(&first) {
        return Ok(first);
    }

    let mut idx = 2usize;
    loop {
        let candidate = parent.join(format!("{stem} copy {idx}{ext}"));
        if !path_exists_or_symlink(&candidate) {
            return Ok(candidate);
        }
        idx += 1;
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ConflictPolicy {
    Replace,
    KeepBoth,
    Skip,
}

impl ConflictPolicy {
    pub fn parse(raw: Option<&str>) -> Result<Self, String> {
        match raw {
            None | Some("replace") => Ok(Self::Replace),
            Some("keep-both") => Ok(Self::KeepBoth),
            Some("skip") => Ok(Self::Skip),
            Some(other) => Err(format!("Política de conflicto desconocida: {other}")),
        }
    }
}

pub fn check_conflicts_sync(
    source_paths: &[String],
    dest_dir: &str,
) -> Result<Vec<String>, String> {
    let dest_root = Path::new(dest_dir);
    let mut conflicts = Vec::new();
    for src in source_paths {
        let src_path = Path::new(src);
        let file_name = src_path
            .file_name()
            .ok_or_else(|| format!("Ruta origen inválida: {src}"))?;
        let dest_path = dest_root.join(file_name);
        if path_exists_or_symlink(&dest_path) {
            conflicts.push(file_name.to_string_lossy().into_owned());
        }
    }
    Ok(conflicts)
}

fn copy_recursive(src: &Path, dst: &Path) -> Result<(), String> {
    let meta = fs::symlink_metadata(src).map_err(|e| e.to_string())?;
    if meta.file_type().is_symlink() {
        let target = fs::read_link(src).map_err(|e| e.to_string())?;
        if path_exists_or_symlink(dst) {
            remove_existing_target(dst)?;
        }
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(&target, dst).map_err(|e| e.to_string())?;
        }
        #[cfg(not(unix))]
        {
            let _ = target;
            return Err("Symlinks are not supported on this platform.".to_string());
        }
        return Ok(());
    }
    if meta.is_dir() {
        // Prevent copying a directory into itself
        if is_dir_self_nested(src, dst) {
            return Err("No se puede copiar una carpeta dentro de sí misma.".to_string());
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

pub fn copy_sync(
    source_paths: &[String],
    dest_dir: &str,
    conflict_policy: ConflictPolicy,
) -> Result<SuccessResult, String> {
    let dest_root = Path::new(dest_dir);
    for src in source_paths {
        let src_path = Path::new(src);
        let file_name = src_path
            .file_name()
            .ok_or_else(|| format!("Ruta origen inválida: {src}"))?;
        let mut dest_path = dest_root.join(file_name);

        if is_protected_system_path(&dest_path.to_string_lossy()) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }

        if path_exists_or_symlink(&dest_path) {
            match conflict_policy {
                ConflictPolicy::Skip => continue,
                ConflictPolicy::KeepBoth => {
                    dest_path = unique_keep_both_path(dest_root, src_path)?;
                }
                ConflictPolicy::Replace => {
                    ensure_source_accessible(src_path, src)?;
                    if same_path(src_path, &dest_path) {
                        continue;
                    }
                    if is_dir_self_nested(src_path, &dest_path) {
                        return Err(
                            "No se puede copiar una carpeta dentro de sí misma.".to_string()
                        );
                    }
                    remove_existing_target(&dest_path)?;
                }
            }
        }

        copy_recursive(src_path, &dest_path)?;
    }
    Ok(SuccessResult { success: true })
}

pub fn move_sync(
    source_paths: &[String],
    dest_dir: &str,
    conflict_policy: ConflictPolicy,
) -> Result<SuccessResult, String> {
    let dest_root = Path::new(dest_dir);
    for src in source_paths {
        if is_protected_system_path(src) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }
        let src_path = Path::new(src);
        let file_name = src_path
            .file_name()
            .ok_or_else(|| format!("Ruta origen inválida: {src}"))?;
        let mut dest_path = dest_root.join(file_name);

        if is_protected_system_path(&dest_path.to_string_lossy()) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }

        if same_path(src_path, &dest_path) {
            continue;
        }

        if is_dir_self_nested(src_path, &dest_path) {
            return Err("No se puede mover una carpeta dentro de sí misma.".to_string());
        }

        if path_exists_or_symlink(&dest_path) {
            match conflict_policy {
                ConflictPolicy::Skip => continue,
                ConflictPolicy::KeepBoth => {
                    dest_path = unique_keep_both_path(dest_root, src_path)?;
                }
                ConflictPolicy::Replace => {
                    ensure_source_accessible(src_path, src)?;
                    remove_existing_target(&dest_path)?;
                }
            }
        }

        if let Err(err) = fs::rename(src_path, &dest_path) {
            // Cross-device link (EXDEV = 18 on macOS/Linux): fallback to copy + remove
            if err.raw_os_error() == Some(18) {
                copy_recursive(src_path, &dest_path)?;
                let meta = fs::symlink_metadata(src_path).map_err(|e| e.to_string())?;
                if meta.file_type().is_symlink() || !meta.is_dir() {
                    fs::remove_file(src_path).map_err(|e| e.to_string())?;
                } else {
                    fs::remove_dir_all(src_path).map_err(|e| e.to_string())?;
                }
            } else {
                return Err(err.to_string());
            }
        }
    }
    Ok(SuccessResult { success: true })
}

pub fn duplicate_sync(source_paths: &[String]) -> Result<Vec<String>, String> {
    let mut created = Vec::with_capacity(source_paths.len());
    for src in source_paths {
        if is_protected_system_path(src) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }
        let src_path = Path::new(src);
        if !path_exists_or_symlink(src_path) {
            return Err(format!("Ruta origen no encontrada: {src}"));
        }
        let dest_path = unique_duplicate_path(src_path)?;
        if is_protected_system_path(&dest_path.to_string_lossy()) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }
        copy_recursive(src_path, &dest_path)?;
        created.push(dest_path.to_string_lossy().into_owned());
    }
    Ok(created)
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
    while path_exists_or_symlink(&final_path) {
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
    let trimmed = folder_path.trim_end_matches('/');
    let mut final_path = PathBuf::from(trimmed);
    let mut idx = 1usize;
    while path_exists_or_symlink(&final_path) {
        final_path = PathBuf::from(format!("{trimmed} {idx}"));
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
        match fs::symlink_metadata(path) {
            Ok(meta) => {
                if meta.file_type().is_symlink() || !meta.is_dir() {
                    fs::remove_file(path).map_err(|e| e.to_string())?;
                } else {
                    fs::remove_dir_all(path).map_err(|e| e.to_string())?;
                }
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {}
            Err(e) => return Err(e.to_string()),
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
pub async fn fs_check_conflicts(
    source_paths: Vec<String>,
    dest_dir: String,
) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || check_conflicts_sync(&source_paths, &dest_dir))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_copy(
    source_paths: Vec<String>,
    dest_dir: String,
    conflict_policy: Option<String>,
) -> Result<SuccessResult, String> {
    let policy = ConflictPolicy::parse(conflict_policy.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || copy_sync(&source_paths, &dest_dir, policy))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_move(
    source_paths: Vec<String>,
    dest_dir: String,
    conflict_policy: Option<String>,
) -> Result<SuccessResult, String> {
    let policy = ConflictPolicy::parse(conflict_policy.as_deref())?;
    tauri::async_runtime::spawn_blocking(move || move_sync(&source_paths, &dest_dir, policy))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_duplicate(source_paths: Vec<String>) -> Result<Vec<String>, String> {
    tauri::async_runtime::spawn_blocking(move || duplicate_sync(&source_paths))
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
            ConflictPolicy::Replace,
        )
        .unwrap();
        assert!(dst_dir.join("src_sub").join("hello.txt").exists());

        let dst_move = dir.path().join("moved");
        fs::create_dir(&dst_move).unwrap();
        move_sync(
            &[src_dir.to_string_lossy().into_owned()],
            dst_move.to_str().unwrap(),
            ConflictPolicy::Replace,
        )
        .unwrap();
        assert!(!src_dir.exists());
        assert!(dst_move.join("src_sub").join("hello.txt").exists());
    }

    #[test]
    fn check_conflicts_reports_existing_basenames_including_same_dir() {
        let dir = TempDir::new().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir(&src).unwrap();
        fs::create_dir(&dst).unwrap();

        let f1 = src.join("report.pdf");
        let f2 = src.join("fresh.txt");
        fs::write(&f1, "new").unwrap();
        fs::write(&f2, "fresh").unwrap();
        fs::write(dst.join("report.pdf"), "old").unwrap();

        let conflicts = check_conflicts_sync(
            &[
                f1.to_string_lossy().into_owned(),
                f2.to_string_lossy().into_owned(),
            ],
            dst.to_str().unwrap(),
        )
        .unwrap();
        assert_eq!(conflicts, vec!["report.pdf".to_string()]);

        // Same directory copy conflict IS reported
        let same_dir_conflicts =
            check_conflicts_sync(&[f1.to_string_lossy().into_owned()], src.to_str().unwrap())
                .unwrap();
        assert_eq!(same_dir_conflicts, vec!["report.pdf".to_string()]);
    }

    #[test]
    fn copy_honors_keep_both_skip_and_replace_policies() {
        let dir = TempDir::new().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir(&src).unwrap();
        fs::create_dir(&dst).unwrap();

        let src_file = src.join("doc.txt");
        let dst_file = dst.join("doc.txt");
        fs::write(&src_file, "source-v2").unwrap();
        fs::write(&dst_file, "dest-v1").unwrap();

        // Skip preserves destination content
        copy_sync(
            &[src_file.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Skip,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "dest-v1");
        assert!(!dst.join("doc 1.txt").exists());

        // KeepBoth creates numbered copy without clobbering original
        copy_sync(
            &[src_file.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::KeepBoth,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "dest-v1");
        assert_eq!(
            fs::read_to_string(dst.join("doc 1.txt")).unwrap(),
            "source-v2"
        );

        // Second KeepBoth increments to 2
        copy_sync(
            &[src_file.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::KeepBoth,
        )
        .unwrap();
        assert_eq!(
            fs::read_to_string(dst.join("doc 2.txt")).unwrap(),
            "source-v2"
        );

        // Replace overwrites destination
        copy_sync(
            &[src_file.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Replace,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "source-v2");

        // Replace onto same path is a safe no-op (never truncates source)
        copy_sync(
            &[src_file.to_string_lossy().into_owned()],
            src.to_str().unwrap(),
            ConflictPolicy::Replace,
        )
        .unwrap();
        assert_eq!(fs::read_to_string(&src_file).unwrap(), "source-v2");
    }

    #[test]
    fn move_honors_skip_keep_both_and_replace_policies() {
        let dir = TempDir::new().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir(&src).unwrap();
        fs::create_dir(&dst).unwrap();

        let src_a = src.join("item.txt");
        let dst_a = dst.join("item.txt");
        fs::write(&src_a, "from-src").unwrap();
        fs::write(&dst_a, "existing").unwrap();

        // Skip keeps both untouched
        move_sync(
            &[src_a.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Skip,
        )
        .unwrap();
        assert!(src_a.exists());
        assert_eq!(fs::read_to_string(&dst_a).unwrap(), "existing");

        // KeepBoth moves to "item 1.txt"
        move_sync(
            &[src_a.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::KeepBoth,
        )
        .unwrap();
        assert!(!src_a.exists());
        assert_eq!(fs::read_to_string(&dst_a).unwrap(), "existing");
        assert_eq!(
            fs::read_to_string(dst.join("item 1.txt")).unwrap(),
            "from-src"
        );

        // Replace overwrites destination
        fs::write(&src_a, "replacement").unwrap();
        move_sync(
            &[src_a.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Replace,
        )
        .unwrap();
        assert!(!src_a.exists());
        assert_eq!(fs::read_to_string(&dst_a).unwrap(), "replacement");
    }

    #[test]
    fn duplicate_creates_copy_and_numbered_copies_for_files_and_dirs() {
        let dir = TempDir::new().unwrap();
        let file = dir.path().join("photo.png");
        fs::write(&file, "pixels").unwrap();

        let d1 = duplicate_sync(&[file.to_string_lossy().into_owned()]).unwrap();
        assert_eq!(d1.len(), 1);
        assert!(d1[0].ends_with("photo copy.png"));
        assert_eq!(
            fs::read_to_string(dir.path().join("photo copy.png")).unwrap(),
            "pixels"
        );

        let d2 = duplicate_sync(&[file.to_string_lossy().into_owned()]).unwrap();
        assert!(d2[0].ends_with("photo copy 2.png"));

        let folder = dir.path().join("Assets");
        fs::create_dir(&folder).unwrap();
        fs::write(folder.join("icon.svg"), "<svg/>").unwrap();

        let fd1 = duplicate_sync(&[folder.to_string_lossy().into_owned()]).unwrap();
        assert!(fd1[0].ends_with("Assets copy"));
        assert!(dir.path().join("Assets copy").join("icon.svg").exists());

        let fd2 = duplicate_sync(&[folder.to_string_lossy().into_owned()]).unwrap();
        assert!(fd2[0].ends_with("Assets copy 2"));

        // Protected system paths must be rejected
        assert!(duplicate_sync(&["/System".to_string()]).is_err());
        assert!(duplicate_sync(&["/".to_string()]).is_err());
    }

    #[cfg(unix)]
    #[test]
    fn copy_and_delete_preserve_symlink_to_dir_and_broken_symlink() {
        use std::os::unix::fs::symlink;

        let dir = TempDir::new().unwrap();
        let target_dir = dir.path().join("real_dir");
        fs::create_dir(&target_dir).unwrap();
        let marker = target_dir.join("keep.txt");
        fs::write(&marker, "important").unwrap();

        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir(&src).unwrap();
        fs::create_dir(&dst).unwrap();

        // Symlink to a directory
        let dir_link = src.join("dir_link");
        symlink(&target_dir, &dir_link).unwrap();

        // Broken symlink
        let broken_target = dir.path().join("does_not_exist");
        let broken_link = src.join("broken_link");
        symlink(&broken_target, &broken_link).unwrap();

        // Copy both symlinks
        copy_sync(
            &[
                dir_link.to_string_lossy().into_owned(),
                broken_link.to_string_lossy().into_owned(),
            ],
            dst.to_str().unwrap(),
            ConflictPolicy::Replace,
        )
        .unwrap();

        let copied_dir_link = dst.join("dir_link");
        let copied_dir_meta = fs::symlink_metadata(&copied_dir_link).unwrap();
        assert!(copied_dir_meta.file_type().is_symlink());
        assert_eq!(fs::read_link(&copied_dir_link).unwrap(), target_dir);

        let copied_broken_link = dst.join("broken_link");
        let copied_broken_meta = fs::symlink_metadata(&copied_broken_link).unwrap();
        assert!(copied_broken_meta.file_type().is_symlink());
        assert_eq!(fs::read_link(&copied_broken_link).unwrap(), broken_target);

        // Delete both copied symlinks; target_dir and its contents must remain untouched
        delete_sync(&[
            copied_dir_link.to_string_lossy().into_owned(),
            copied_broken_link.to_string_lossy().into_owned(),
        ])
        .unwrap();

        assert!(fs::symlink_metadata(&copied_dir_link).is_err());
        assert!(fs::symlink_metadata(&copied_broken_link).is_err());
        assert!(target_dir.exists());
        assert_eq!(fs::read_to_string(&marker).unwrap(), "important");
    }

    #[test]
    fn replace_preserves_destination_when_source_missing() {
        let dir = TempDir::new().unwrap();
        let src = dir.path().join("src");
        let dst = dir.path().join("dst");
        fs::create_dir(&src).unwrap();
        fs::create_dir(&dst).unwrap();

        let missing_src = src.join("report.txt");
        let dst_file = dst.join("report.txt");
        fs::write(&dst_file, "precious-data").unwrap();

        let copy_res = copy_sync(
            &[missing_src.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Replace,
        );
        assert!(copy_res.is_err());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "precious-data");

        let move_res = move_sync(
            &[missing_src.to_string_lossy().into_owned()],
            dst.to_str().unwrap(),
            ConflictPolicy::Replace,
        );
        assert!(move_res.is_err());
        assert_eq!(fs::read_to_string(&dst_file).unwrap(), "precious-data");
    }

    #[cfg(unix)]
    #[test]
    fn same_path_distinguishes_distinct_symlinks_to_same_target() {
        use std::os::unix::fs::symlink;

        let dir = TempDir::new().unwrap();
        let real = dir.path().join("real.txt");
        fs::write(&real, "content").unwrap();

        let link1 = dir.path().join("link1");
        let link2 = dir.path().join("link2");
        symlink(&real, &link1).unwrap();
        symlink(&real, &link2).unwrap();

        assert!(!same_path(&link1, &link2));
        assert!(!same_path(&link1, &real));
        assert!(same_path(&link1, &link1));
        assert!(same_path(&link1, &dir.path().join(".").join("link1")));
    }

    #[cfg(unix)]
    #[test]
    fn create_file_and_folder_skip_broken_symlinks_and_trim_trailing_slash() {
        use std::os::unix::fs::symlink;

        let dir = TempDir::new().unwrap();
        let missing_target = dir.path().join("missing_target");

        let file_link = dir.path().join("note.txt");
        symlink(&missing_target, &file_link).unwrap();
        let created_file = create_file_sync(file_link.to_str().unwrap()).unwrap();
        assert_eq!(
            Path::new(&created_file.file_path),
            dir.path().join("note 1.txt")
        );
        assert!(!missing_target.exists());

        let folder_link = dir.path().join("Folder");
        symlink(&missing_target, &folder_link).unwrap();
        let with_slash = format!("{}/", folder_link.to_string_lossy());
        let created_folder = create_folder_sync(&with_slash).unwrap();
        assert_eq!(
            Path::new(&created_folder.file_path),
            dir.path().join("Folder 1")
        );
        assert!(!missing_target.exists());

        let fresh_with_slash = format!("{}/", dir.path().join("FreshDir").to_string_lossy());
        let created_fresh = create_folder_sync(&fresh_with_slash).unwrap();
        assert_eq!(
            Path::new(&created_fresh.file_path),
            dir.path().join("FreshDir")
        );
    }
}
