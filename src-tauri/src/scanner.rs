use crate::fs_ops::{system_time_to_iso, FileEntry};
use rayon::prelude::*;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use walkdir::WalkDir;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchEntry {
    pub name: String,
    pub is_dir: bool,
    pub size: u64,
    pub mtime: u64,
    pub full_path: String,
    pub parent_dir: String,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct SmartScanOptions {
    pub max_results: Option<usize>,
    pub max_depth: Option<usize>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanResult {
    pub success: bool,
    pub count: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryStats {
    pub label: &'static str,
    pub count: usize,
    pub size: u64,
    pub icon: &'static str,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskCategories {
    pub images: CategoryStats,
    pub videos: CategoryStats,
    pub audio: CategoryStats,
    pub docs: CategoryStats,
    pub code: CategoryStats,
    pub archives: CategoryStats,
    pub other: CategoryStats,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskBreakdown {
    pub total_size: u64,
    pub file_count: usize,
    pub dir_count: usize,
    pub categories: DiskCategories,
}

fn system_time_ms(t: SystemTime) -> u64 {
    t.duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

pub fn search_sync(dir_path: &str, query: &str) -> Vec<SearchEntry> {
    let q = query.to_lowercase();
    let mut results = Vec::new();
    let walker = WalkDir::new(dir_path)
        .min_depth(1)
        .max_depth(6)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            name != "node_modules" && name != ".git"
        });

    for entry in walker.flatten() {
        if results.len() >= 200 {
            break;
        }
        let name = entry.file_name().to_string_lossy();
        if name.to_lowercase().contains(&q) {
            if let Ok(meta) = entry.metadata() {
                let parent_dir = entry
                    .path()
                    .parent()
                    .map(|p| p.to_string_lossy().into_owned())
                    .unwrap_or_default();
                results.push(SearchEntry {
                    name: name.into_owned(),
                    is_dir: meta.is_dir(),
                    size: meta.len(),
                    mtime: meta.modified().map(system_time_ms).unwrap_or(0),
                    full_path: entry.path().to_string_lossy().into_owned(),
                    parent_dir,
                });
            }
        }
    }

    results
}

pub fn smart_scan_sync(
    dir_path: &str,
    filter_type: &str,
    options: SmartScanOptions,
) -> Vec<FileEntry> {
    let max_results = options.max_results.unwrap_or(200);
    let max_depth = options.max_depth.unwrap_or(6);
    let now_ms = system_time_ms(SystemTime::now());
    let skip_dev_dirs = filter_type != "junk_folders";

    // Collect candidate paths quickly, then evaluate metadata in parallel using Rayon
    let paths: Vec<(PathBuf, bool, String)> = WalkDir::new(dir_path)
        .min_depth(1)
        .max_depth(max_depth)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            if !skip_dev_dirs {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            name != "node_modules" && name != ".git"
        })
        .flatten()
        .take(50_000)
        .map(|e| {
            let is_dir = e.file_type().is_dir();
            let name = e.file_name().to_string_lossy().into_owned();
            (e.into_path(), is_dir, name)
        })
        .collect();

    const JUNK_DIRS: [&str; 8] = [
        "node_modules",
        ".cache",
        ".npm",
        ".yarn",
        "Pods",
        ".gradle",
        "vendor",
        ".pytest_cache",
    ];

    let mut matched: Vec<(FileEntry, u64)> = paths
        .into_par_iter()
        .filter_map(|(path, is_dir, name)| {
            if filter_type == "empty_folders" {
                if !is_dir {
                    return None;
                }
                let mut rd = fs::read_dir(&path).ok()?;
                if rd.next().is_none() {
                    let mtime_sys = fs::metadata(&path)
                        .ok()
                        .and_then(|m| m.modified().ok())
                        .unwrap_or_else(SystemTime::now);
                    return Some((
                        FileEntry {
                            name,
                            full_path: path.to_string_lossy().into_owned(),
                            is_dir: true,
                            size: Some(0),
                            mtime: Some(system_time_to_iso(mtime_sys)),
                            birthtime: None,
                        },
                        system_time_ms(mtime_sys),
                    ));
                }
                return None;
            }

            if filter_type == "junk_folders" {
                if is_dir && JUNK_DIRS.contains(&name.as_str()) {
                    let meta = fs::metadata(&path).ok()?;
                    let mtime_sys = meta.modified().unwrap_or_else(|_| SystemTime::now());
                    return Some((
                        FileEntry {
                            name,
                            full_path: path.to_string_lossy().into_owned(),
                            is_dir: true,
                            size: Some(0),
                            mtime: Some(system_time_to_iso(mtime_sys)),
                            birthtime: None,
                        },
                        system_time_ms(mtime_sys),
                    ));
                }
                return None;
            }

            if is_dir {
                return None;
            }

            let meta = fs::metadata(&path).ok()?;
            let size = meta.len();
            let mtime_sys = meta.modified().ok()?;
            let mtime_ms = system_time_ms(mtime_sys);
            let age_ms = now_ms.saturating_sub(mtime_ms);

            let is_match = match filter_type {
                "large_1gb" => size >= 1024 * 1024 * 1024,
                "large_500mb" => size >= 500 * 1024 * 1024,
                "large_100mb" => size >= 100 * 1024 * 1024,
                "old_1year" => age_ms >= 365 * 24 * 3600 * 1000,
                "old_6months" => age_ms >= 180 * 24 * 3600 * 1000,
                "modified_today" => age_ms <= 24 * 3600 * 1000,
                "screenshots" => {
                    let lower = name.to_lowercase();
                    lower.starts_with("screenshot")
                        || lower.starts_with("captura de pantalla")
                        || lower.starts_with("screen shot")
                }
                "ds_store" => name == ".DS_Store",
                _ => false,
            };

            if is_match {
                let birthtime = meta.created().ok().map(system_time_to_iso);
                Some((
                    FileEntry {
                        name,
                        full_path: path.to_string_lossy().into_owned(),
                        is_dir: false,
                        size: Some(size),
                        mtime: Some(system_time_to_iso(mtime_sys)),
                        birthtime,
                    },
                    mtime_ms,
                ))
            } else {
                None
            }
        })
        .collect();

    if filter_type.starts_with("large") {
        matched.sort_by_key(|a| std::cmp::Reverse(a.0.size.unwrap_or(0)));
    } else if filter_type.starts_with("old") {
        matched.sort_by_key(|a| a.1);
    } else if filter_type == "modified_today" {
        matched.sort_by_key(|a| std::cmp::Reverse(a.1));
    }

    matched.truncate(max_results);
    matched.into_iter().map(|(entry, _)| entry).collect()
}

pub fn clean_ds_store_sync(dir_path: &str) -> CleanResult {
    let mut count = 0usize;
    let walker = WalkDir::new(dir_path)
        .min_depth(1)
        .max_depth(6)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            name != ".git" && name != "node_modules"
        });

    for entry in walker.flatten() {
        if entry.file_name() == ".DS_Store"
            && entry.file_type().is_file()
            && fs::remove_file(entry.path()).is_ok()
        {
            count += 1;
        }
    }

    CleanResult {
        success: true,
        count,
    }
}

fn classify_ext(ext: &str) -> &'static str {
    match ext {
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "svg" | "heic" | "bmp" | "tiff" | "ico" => {
            "images"
        }
        "mp4" | "mov" | "avi" | "mkv" | "webm" | "m4v" | "flv" | "wmv" => "videos",
        "mp3" | "wav" | "flac" | "aif" | "aiff" | "m4a" | "ogg" | "opus" | "aac" => "audio",
        "pdf" | "doc" | "docx" | "txt" | "md" | "xls" | "xlsx" | "csv" | "ppt" | "pptx" | "rtf" => {
            "docs"
        }
        "js" | "ts" | "jsx" | "tsx" | "py" | "rb" | "go" | "rs" | "java" | "c" | "cpp" | "html"
        | "css" | "json" | "sh" | "yaml" | "yml" | "toml" => "code",
        "zip" | "rar" | "tar" | "gz" | "7z" | "dmg" | "pkg" | "iso" | "bz2" => "archives",
        _ => "other",
    }
}

pub fn disk_breakdown_sync(dir_path: &str) -> DiskBreakdown {
    let mut categories = DiskCategories {
        images: CategoryStats {
            label: "Imágenes",
            count: 0,
            size: 0,
            icon: "🖼️",
        },
        videos: CategoryStats {
            label: "Videos",
            count: 0,
            size: 0,
            icon: "🎬",
        },
        audio: CategoryStats {
            label: "Audio",
            count: 0,
            size: 0,
            icon: "🎵",
        },
        docs: CategoryStats {
            label: "Documentos",
            count: 0,
            size: 0,
            icon: "📄",
        },
        code: CategoryStats {
            label: "Código",
            count: 0,
            size: 0,
            icon: "💻",
        },
        archives: CategoryStats {
            label: "Comprimidos",
            count: 0,
            size: 0,
            icon: "🗜️",
        },
        other: CategoryStats {
            label: "Otros",
            count: 0,
            size: 0,
            icon: "📦",
        },
    };

    let mut total_size = 0u64;
    let mut file_count = 0usize;
    let mut dir_count = 0usize;

    let walker = WalkDir::new(dir_path)
        .min_depth(1)
        .max_depth(6)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            let name = e.file_name().to_string_lossy();
            name != "node_modules" && name != ".git"
        });

    for entry in walker.flatten() {
        if file_count >= 12_000 {
            break;
        }
        if entry.file_type().is_dir() {
            dir_count += 1;
            continue;
        }
        if let Ok(meta) = entry.metadata() {
            let size = meta.len();
            total_size = total_size.saturating_add(size);
            file_count += 1;

            let ext = Path::new(entry.file_name())
                .extension()
                .map(|e| e.to_string_lossy().to_lowercase())
                .unwrap_or_default();

            let cat = match classify_ext(&ext) {
                "images" => &mut categories.images,
                "videos" => &mut categories.videos,
                "audio" => &mut categories.audio,
                "docs" => &mut categories.docs,
                "code" => &mut categories.code,
                "archives" => &mut categories.archives,
                _ => &mut categories.other,
            };
            cat.count += 1;
            cat.size = cat.size.saturating_add(size);
        }
    }

    DiskBreakdown {
        total_size,
        file_count,
        dir_count,
        categories,
    }
}

// ── Tauri Async Commands ─────────────────────────────────────────────────────

#[tauri::command]
pub async fn fs_search(dir_path: String, query: String) -> Result<Vec<SearchEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || search_sync(&dir_path, &query))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fs_smart_scan(
    dir_path: String,
    filter_type: String,
    options: Option<SmartScanOptions>,
) -> Result<Vec<FileEntry>, String> {
    let opts = options.unwrap_or_default();
    tauri::async_runtime::spawn_blocking(move || smart_scan_sync(&dir_path, &filter_type, opts))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fs_clean_ds_store(dir_path: String) -> Result<CleanResult, String> {
    tauri::async_runtime::spawn_blocking(move || clean_ds_store_sync(&dir_path))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn fs_disk_breakdown(dir_path: String) -> Result<DiskBreakdown, String> {
    tauri::async_runtime::spawn_blocking(move || disk_breakdown_sync(&dir_path))
        .await
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn smart_scan_finds_empty_folders_screenshots_and_today_files() {
        let dir = TempDir::new().unwrap();
        fs::create_dir(dir.path().join("empty_one")).unwrap();
        fs::write(dir.path().join("Screenshot 2026.png"), b"imgdata").unwrap();
        fs::write(dir.path().join("main.rs"), b"fn main() {}").unwrap();

        let empty = smart_scan_sync(
            dir.path().to_str().unwrap(),
            "empty_folders",
            SmartScanOptions::default(),
        );
        assert_eq!(empty.len(), 1);
        assert_eq!(empty[0].name, "empty_one");

        let shots = smart_scan_sync(
            dir.path().to_str().unwrap(),
            "screenshots",
            SmartScanOptions::default(),
        );
        assert_eq!(shots.len(), 1);
        assert_eq!(shots[0].name, "Screenshot 2026.png");

        let today = smart_scan_sync(
            dir.path().to_str().unwrap(),
            "modified_today",
            SmartScanOptions::default(),
        );
        assert_eq!(today.len(), 2);
    }

    #[test]
    fn clean_ds_store_removes_nested_ds_store_files() {
        let dir = TempDir::new().unwrap();
        let sub = dir.path().join("nested");
        fs::create_dir(&sub).unwrap();
        fs::write(dir.path().join(".DS_Store"), b"junk").unwrap();
        fs::write(sub.join(".DS_Store"), b"junk").unwrap();
        fs::write(sub.join("keep.txt"), b"keep").unwrap();

        let res = clean_ds_store_sync(dir.path().to_str().unwrap());
        assert!(res.success);
        assert_eq!(res.count, 2);
        assert!(sub.join("keep.txt").exists());
    }

    #[test]
    fn disk_breakdown_classifies_files_accurately() {
        let dir = TempDir::new().unwrap();
        fs::write(dir.path().join("photo.png"), vec![0u8; 100]).unwrap();
        fs::write(dir.path().join("lib.rs"), vec![0u8; 50]).unwrap();
        fs::write(dir.path().join("archive.zip"), vec![0u8; 200]).unwrap();

        let bd = disk_breakdown_sync(dir.path().to_str().unwrap());
        assert_eq!(bd.total_size, 350);
        assert_eq!(bd.file_count, 3);
        assert_eq!(bd.categories.images.count, 1);
        assert_eq!(bd.categories.images.size, 100);
        assert_eq!(bd.categories.code.count, 1);
        assert_eq!(bd.categories.archives.count, 1);
    }

    #[test]
    fn scans_inside_node_modules_and_git_when_targeted_directly() {
        let dir = TempDir::new().unwrap();
        let nm = dir.path().join("node_modules");
        let git = dir.path().join(".git");
        fs::create_dir(&nm).unwrap();
        fs::create_dir(&git).unwrap();
        fs::write(nm.join("index.js"), b"export const ok = true;").unwrap();
        fs::write(nm.join(".DS_Store"), b"junk").unwrap();
        fs::write(git.join("config"), b"[core]").unwrap();

        let search_nm = search_sync(nm.to_str().unwrap(), "index");
        assert_eq!(search_nm.len(), 1);
        assert_eq!(search_nm[0].name, "index.js");

        let today_nm = smart_scan_sync(
            nm.to_str().unwrap(),
            "modified_today",
            SmartScanOptions::default(),
        );
        assert!(today_nm.iter().any(|e| e.name == "index.js"));

        let bd_nm = disk_breakdown_sync(nm.to_str().unwrap());
        assert_eq!(bd_nm.file_count, 2);

        let cleaned = clean_ds_store_sync(nm.to_str().unwrap());
        assert_eq!(cleaned.count, 1);
        assert!(!nm.join(".DS_Store").exists());

        let search_git = search_sync(git.to_str().unwrap(), "config");
        assert_eq!(search_git.len(), 1);
        assert_eq!(search_git[0].name, "config");
    }
}
