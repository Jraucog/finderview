use crate::fs_ops::system_time_to_iso;
use rayon::prelude::*;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::fmt::Write as _;
use std::fs::{self, File};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::State;
use walkdir::WalkDir;

const HASH_BUFFER_SIZE: usize = 64 * 1024;
const DEFAULT_MAX_DEPTH: usize = 6;
const MAX_DUPLICATE_SCAN_FILES: usize = 50_000;
const MAX_DUPLICATE_GROUPS: usize = 100;
const MAX_CONTENT_SEARCH_FILES: usize = 50_000;
const MAX_CONTENT_FILE_BYTES: u64 = 2 * 1024 * 1024;
const DEFAULT_CONTENT_MAX_RESULTS: usize = 100;
const MAX_SNIPPET_CHARS: usize = 160;
const FOLDER_SIZE_CACHE_TTL: Duration = Duration::from_secs(60);
const FOLDER_SIZE_CACHE_MAX_ENTRIES: usize = 500;
const FOLDER_SIZE_MAX_ENTRIES: usize = 50_000;
const MAX_SHA256_BYTES: u64 = 512 * 1024 * 1024;

const TEXT_EXTENSIONS: &[&str] = &[
    "txt", "md", "json", "csv", "js", "ts", "jsx", "tsx", "mjs", "cjs", "py", "rb", "go", "rs",
    "java", "c", "cpp", "h", "hpp", "html", "htm", "css", "scss", "yaml", "yml", "toml", "xml",
    "sql", "sh", "zsh", "bash", "swift", "kt", "log", "env", "ini", "conf", "cfg", "vue", "svelte",
];

// ── Public IPC Types ─────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateFile {
    pub name: String,
    pub full_path: String,
    pub mtime: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateGroup {
    pub hash: String,
    pub size: u64,
    pub wasted_bytes: u64,
    pub files: Vec<DuplicateFile>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DuplicateReport {
    pub groups: Vec<DuplicateGroup>,
    pub total_wasted_bytes: u64,
    pub total_duplicate_files: usize,
    pub scanned_files: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentMatch {
    pub name: String,
    pub full_path: String,
    pub parent_dir: String,
    pub line_number: usize,
    pub line_snippet: String,
    pub size: u64,
    pub mtime: Option<String>,
}

// ── Managed Folder Size Cache ────────────────────────────────────────────────

#[derive(Debug, Default)]
pub struct FolderSizeCache {
    entries: Mutex<HashMap<String, (u64, Instant)>>,
}

impl FolderSizeCache {
    pub fn get(&self, dir_path: &str) -> Option<u64> {
        let mut guard = self
            .entries
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some(&(size, inserted_at)) = guard.get(dir_path) {
            if inserted_at.elapsed() < FOLDER_SIZE_CACHE_TTL {
                return Some(size);
            }
            guard.remove(dir_path);
        }
        None
    }

    pub fn insert(&self, dir_path: String, size: u64) {
        let mut guard = self
            .entries
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if guard.len() >= FOLDER_SIZE_CACHE_MAX_ENTRIES {
            guard.retain(|_, (_, ts)| ts.elapsed() < FOLDER_SIZE_CACHE_TTL);
            if guard.len() >= FOLDER_SIZE_CACHE_MAX_ENTRIES {
                guard.clear();
            }
        }
        guard.insert(dir_path, (size, Instant::now()));
    }

    pub fn get_or_compute(&self, dir_path: &str) -> Result<u64, String> {
        if let Some(cached) = self.get(dir_path) {
            return Ok(cached);
        }
        let size = compute_folder_size_sync(dir_path)?;
        self.insert(dir_path.to_string(), size);
        Ok(size)
    }
}

// ── Internal Helpers ─────────────────────────────────────────────────────────

struct CandidateFile {
    path: PathBuf,
    name: String,
    mtime: Option<String>,
}

struct SearchCandidate {
    path: PathBuf,
    name: String,
    parent_dir: String,
    size: u64,
    mtime: Option<String>,
}

fn validate_dir_path(dir_path: &str) -> Result<&Path, String> {
    if dir_path.trim().is_empty() || dir_path.contains('\0') {
        return Err("Ruta de directorio inválida.".to_string());
    }
    let path = Path::new(dir_path);
    if !path.is_dir() {
        return Err("La ruta especificada no es un directorio válido.".to_string());
    }
    Ok(path)
}

fn hash_file_blake3(path: &Path) -> std::io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = blake3::Hasher::new();
    let mut buf = [0u8; HASH_BUFFER_SIZE];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(hasher.finalize().to_hex().to_string())
}

fn bytes_to_hex(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        let _ = write!(out, "{b:02x}");
    }
    out
}

fn is_searchable_text_file(path: &Path) -> bool {
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        let lower = ext.to_ascii_lowercase();
        if TEXT_EXTENSIONS.contains(&lower.as_str()) {
            return true;
        }
    }
    path.file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|n| n.eq_ignore_ascii_case(".env"))
}

// ── Synchronous Core Implementations ─────────────────────────────────────────

pub fn find_duplicates_sync(
    dir_path: &str,
    max_depth: Option<usize>,
) -> Result<DuplicateReport, String> {
    let root = validate_dir_path(dir_path)?;
    let depth = max_depth.unwrap_or(DEFAULT_MAX_DEPTH);

    let mut by_size: HashMap<u64, Vec<CandidateFile>> = HashMap::new();
    let mut scanned_files = 0usize;

    let walker = WalkDir::new(root)
        .min_depth(1)
        .max_depth(depth)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            if e.file_type().is_symlink() {
                return false;
            }
            if e.file_type().is_dir() {
                let name = e.file_name().to_string_lossy();
                return !matches!(name.as_ref(), ".git" | "node_modules" | "target");
            }
            true
        });

    // Phase 1: Walk files, group by size, skip 0-byte files and cap at 50,000 files.
    for entry in walker.flatten() {
        if !entry.file_type().is_file() {
            continue;
        }
        if scanned_files >= MAX_DUPLICATE_SCAN_FILES {
            break;
        }
        scanned_files += 1;

        let Ok(meta) = entry.metadata() else {
            continue;
        };
        let size = meta.len();
        if size == 0 {
            continue;
        }

        let name = entry.file_name().to_string_lossy().into_owned();
        let mtime = meta.modified().ok().map(system_time_to_iso);
        by_size.entry(size).or_default().push(CandidateFile {
            path: entry.into_path(),
            name,
            mtime,
        });
    }

    // Drop unique sizes before hashing.
    let candidates: Vec<(u64, CandidateFile)> = by_size
        .into_iter()
        .filter(|(_, files)| files.len() >= 2)
        .flat_map(|(size, files)| files.into_iter().map(move |file| (size, file)))
        .collect();

    // Phase 2: Parallel streaming BLAKE3 hashing of same-size candidates.
    let hashed: Vec<((u64, String), DuplicateFile)> = candidates
        .into_par_iter()
        .filter_map(|(size, cand)| {
            let hash = hash_file_blake3(&cand.path).ok()?;
            let dup_file = DuplicateFile {
                name: cand.name,
                full_path: cand.path.to_string_lossy().into_owned(),
                mtime: cand.mtime,
            };
            Some(((size, hash), dup_file))
        })
        .collect();

    let mut grouped: HashMap<(u64, String), Vec<DuplicateFile>> = HashMap::new();
    for (key, file) in hashed {
        grouped.entry(key).or_default().push(file);
    }

    let mut groups: Vec<DuplicateGroup> = grouped
        .into_iter()
        .filter(|(_, files)| files.len() >= 2)
        .map(|((size, hash), mut files)| {
            files.sort_by(|a, b| a.full_path.cmp(&b.full_path));
            let wasted_bytes = size.saturating_mul((files.len() as u64).saturating_sub(1));
            DuplicateGroup {
                hash,
                size,
                wasted_bytes,
                files,
            }
        })
        .collect();

    groups.sort_by(|a, b| {
        b.wasted_bytes
            .cmp(&a.wasted_bytes)
            .then_with(|| a.hash.cmp(&b.hash))
    });
    groups.truncate(MAX_DUPLICATE_GROUPS);

    let total_wasted_bytes = groups
        .iter()
        .fold(0u64, |acc, g| acc.saturating_add(g.wasted_bytes));
    let total_duplicate_files = groups.iter().map(|g| g.files.len().saturating_sub(1)).sum();

    Ok(DuplicateReport {
        groups,
        total_wasted_bytes,
        total_duplicate_files,
        scanned_files,
    })
}

pub fn content_search_sync(
    dir_path: &str,
    query: &str,
    max_results: Option<usize>,
) -> Result<Vec<ContentMatch>, String> {
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }

    let root = validate_dir_path(dir_path)?;
    let query_lower = query.to_lowercase();
    let limit = max_results.unwrap_or(DEFAULT_CONTENT_MAX_RESULTS);

    let walker = WalkDir::new(root)
        .min_depth(1)
        .max_depth(DEFAULT_MAX_DEPTH)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| {
            if e.depth() == 0 {
                return true;
            }
            if e.file_type().is_symlink() {
                return false;
            }
            if e.file_type().is_dir() {
                let name = e.file_name().to_string_lossy();
                return !matches!(name.as_ref(), ".git" | "node_modules" | "target" | "dist");
            }
            true
        });

    let mut candidates = Vec::new();
    for entry in walker.flatten() {
        if candidates.len() >= MAX_CONTENT_SEARCH_FILES {
            break;
        }
        if !entry.file_type().is_file() {
            continue;
        }
        if !is_searchable_text_file(entry.path()) {
            continue;
        }
        let Ok(meta) = entry.metadata() else {
            continue;
        };
        let size = meta.len();
        if size > MAX_CONTENT_FILE_BYTES {
            continue;
        }
        let name = entry.file_name().to_string_lossy().into_owned();
        let parent_dir = entry
            .path()
            .parent()
            .map(|p| p.to_string_lossy().into_owned())
            .unwrap_or_default();
        let mtime = meta.modified().ok().map(system_time_to_iso);
        candidates.push(SearchCandidate {
            path: entry.into_path(),
            name,
            parent_dir,
            size,
            mtime,
        });
    }

    let mut matches: Vec<ContentMatch> = candidates
        .into_par_iter()
        .filter_map(|cand| {
            let file = File::open(&cand.path).ok()?;
            let mut bytes = Vec::with_capacity(cand.size.min(MAX_CONTENT_FILE_BYTES) as usize);
            file.take(MAX_CONTENT_FILE_BYTES)
                .read_to_end(&mut bytes)
                .ok()?;
            if bytes.contains(&0) {
                return None;
            }
            let text = String::from_utf8_lossy(&bytes);
            for (idx, line) in text.lines().enumerate() {
                if line.to_lowercase().contains(&query_lower) {
                    let line_snippet: String =
                        line.trim().chars().take(MAX_SNIPPET_CHARS).collect();
                    return Some(ContentMatch {
                        name: cand.name,
                        full_path: cand.path.to_string_lossy().into_owned(),
                        parent_dir: cand.parent_dir,
                        line_number: idx + 1,
                        line_snippet,
                        size: cand.size,
                        mtime: cand.mtime,
                    });
                }
            }
            None
        })
        .collect();

    matches.sort_by(|a, b| a.full_path.cmp(&b.full_path));
    matches.truncate(limit);
    Ok(matches)
}

pub fn compute_folder_size_sync(dir_path: &str) -> Result<u64, String> {
    let root = validate_dir_path(dir_path)?;
    let mut total_size = 0u64;

    let walker = WalkDir::new(root)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| e.depth() == 0 || !e.file_type().is_symlink());

    for entry in walker.flatten().take(FOLDER_SIZE_MAX_ENTRIES) {
        if entry.file_type().is_file() {
            if let Ok(meta) = entry.metadata() {
                total_size = total_size.saturating_add(meta.len());
            }
        }
    }

    Ok(total_size)
}

pub fn file_sha256_sync(file_path: &str) -> Result<String, String> {
    if file_path.trim().is_empty() || file_path.contains('\0') {
        return Err("Ruta de archivo inválida.".to_string());
    }
    let meta = fs::metadata(file_path)
        .map_err(|e| format!("No se pudo acceder al archivo '{file_path}': {e}"))?;
    if !meta.is_file() {
        return Err("La ruta especificada no es un archivo regular.".to_string());
    }
    if meta.len() > MAX_SHA256_BYTES {
        return Err(
            "El archivo supera el límite máximo permitido de 512 MB para calcular SHA-256."
                .to_string(),
        );
    }

    let mut file = File::open(file_path)
        .map_err(|e| format!("No se pudo abrir el archivo '{file_path}': {e}"))?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; HASH_BUFFER_SIZE];
    loop {
        let n = file
            .read(&mut buf)
            .map_err(|e| format!("Error leyendo archivo para SHA-256: {e}"))?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    let digest = hasher.finalize();
    Ok(bytes_to_hex(&digest))
}

// ── Tauri Async Commands ─────────────────────────────────────────────────────

#[tauri::command]
pub async fn fs_find_duplicates(
    dir_path: String,
    max_depth: Option<usize>,
) -> Result<DuplicateReport, String> {
    tauri::async_runtime::spawn_blocking(move || find_duplicates_sync(&dir_path, max_depth))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_content_search(
    dir_path: String,
    query: String,
    max_results: Option<usize>,
) -> Result<Vec<ContentMatch>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        content_search_sync(&dir_path, &query, max_results)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_folder_size(
    state: State<'_, FolderSizeCache>,
    dir_path: String,
) -> Result<u64, String> {
    if let Some(cached) = state.get(&dir_path) {
        return Ok(cached);
    }

    let path_for_task = dir_path.clone();
    let size =
        tauri::async_runtime::spawn_blocking(move || compute_folder_size_sync(&path_for_task))
            .await
            .map_err(|e| e.to_string())??;

    state.insert(dir_path, size);
    Ok(size)
}

#[tauri::command]
pub async fn fs_file_sha256(file_path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || file_sha256_sync(&file_path))
        .await
        .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn find_duplicates_groups_exact_matches_ignores_same_size_diff_and_zero_byte() {
        let dir = TempDir::new().unwrap();
        let sub = dir.path().join("sub");
        fs::create_dir(&sub).unwrap();

        // Exact duplicate trio (3 copies of 10 bytes -> 20 wasted bytes)
        let payload_a = b"0123456789";
        fs::write(dir.path().join("a1.txt"), payload_a).unwrap();
        fs::write(dir.path().join("a2.txt"), payload_a).unwrap();
        fs::write(sub.join("a3.txt"), payload_a).unwrap();

        // Same size as payload_a (10 bytes) but different content -> not a duplicate
        fs::write(dir.path().join("different.txt"), b"abcdefghij").unwrap();

        // Another duplicate pair (2 copies of 25 bytes -> 25 wasted bytes, should sort first)
        let payload_b = b"twenty-five-byte-payload!";
        fs::write(dir.path().join("b1.bin"), payload_b).unwrap();
        fs::write(sub.join("b2.bin"), payload_b).unwrap();

        // Zero-byte files should be ignored even when multiple exist
        fs::write(dir.path().join("empty1.txt"), b"").unwrap();
        fs::write(dir.path().join("empty2.txt"), b"").unwrap();

        // Files inside skipped dirs (.git, node_modules, target) should be ignored
        let nm = dir.path().join("node_modules");
        fs::create_dir(&nm).unwrap();
        fs::write(nm.join("ignored.txt"), payload_a).unwrap();

        let report = find_duplicates_sync(dir.path().to_str().unwrap(), None).unwrap();

        assert_eq!(report.groups.len(), 2);
        // Sorted descending by wasted_bytes: 25 before 20
        assert_eq!(report.groups[0].size, 25);
        assert_eq!(report.groups[0].wasted_bytes, 25);
        assert_eq!(report.groups[0].files.len(), 2);

        assert_eq!(report.groups[1].size, 10);
        assert_eq!(report.groups[1].wasted_bytes, 20);
        assert_eq!(report.groups[1].files.len(), 3);

        assert_eq!(report.total_wasted_bytes, 45);
        assert_eq!(report.total_duplicate_files, 3);
        assert_eq!(report.scanned_files, 8);
    }

    #[test]
    fn content_search_matches_case_insensitive_utf8_safe_and_skips_binary() {
        let dir = TempDir::new().unwrap();
        let sub = dir.path().join("nested");
        fs::create_dir(&sub).unwrap();

        // Multi-line UTF-8 file with match on line 2 and long multibyte text (> 160 chars)
        let long_utf8 = format!("   hola FINDERVIEW {}   ", "🚀".repeat(200));
        let text_content = format!("first line\n{long_utf8}\nthird line also finderview\n");
        fs::write(sub.join("notes.md"), &text_content).unwrap();

        // Binary file with .txt extension containing a NUL byte -> must be skipped
        fs::write(dir.path().join("binary.txt"), b"hello \0 finderview binary").unwrap();

        // Non-text extension -> must be skipped
        fs::write(dir.path().join("image.png"), b"finderview inside png").unwrap();

        // Skipped directory -> must be skipped
        let dist = dir.path().join("dist");
        fs::create_dir(&dist).unwrap();
        fs::write(dist.join("bundle.js"), b"const x = 'finderview';").unwrap();

        let results =
            content_search_sync(dir.path().to_str().unwrap(), "FinderView", Some(50)).unwrap();

        assert_eq!(results.len(), 1);
        let m = &results[0];
        assert_eq!(m.name, "notes.md");
        assert_eq!(m.line_number, 2);
        assert_eq!(m.line_snippet.chars().count(), MAX_SNIPPET_CHARS);
        assert!(m.line_snippet.starts_with("hola FINDERVIEW"));
        assert_eq!(m.parent_dir, sub.to_string_lossy());

        // Blank query returns empty immediately
        let empty = content_search_sync(dir.path().to_str().unwrap(), "   ", None).unwrap();
        assert!(empty.is_empty());
    }

    #[test]
    fn folder_size_computes_nested_size_and_uses_cache() {
        let dir = TempDir::new().unwrap();
        let sub = dir.path().join("level1").join("level2");
        fs::create_dir_all(&sub).unwrap();

        fs::write(dir.path().join("root.bin"), vec![1u8; 120]).unwrap();
        fs::write(sub.join("deep.bin"), vec![2u8; 380]).unwrap();

        let cache = FolderSizeCache::default();
        let dir_str = dir.path().to_str().unwrap();

        // First call computes recursive size (120 + 380 = 500)
        let first = cache.get_or_compute(dir_str).unwrap();
        assert_eq!(first, 500);
        assert_eq!(cache.get(dir_str), Some(500));

        // Add another file; cached value should still be returned within TTL
        fs::write(dir.path().join("extra.bin"), vec![3u8; 250]).unwrap();
        let cached = cache.get_or_compute(dir_str).unwrap();
        assert_eq!(cached, 500);

        // Fresh computation without cache observes updated size (750)
        let fresh = compute_folder_size_sync(dir_str).unwrap();
        assert_eq!(fresh, 750);
    }

    #[test]
    fn folder_size_cache_evicts_at_capacity() {
        let cache = FolderSizeCache::default();
        for i in 0..FOLDER_SIZE_CACHE_MAX_ENTRIES {
            cache.insert(format!("/fake/dir/{i}"), i as u64);
        }
        cache.insert("/fake/dir/overflow".to_string(), 999);
        assert_eq!(cache.get("/fake/dir/overflow"), Some(999));
        // Old entries were cleared once cache reached 500 live entries
        assert_eq!(cache.get("/fake/dir/0"), None);
    }

    #[test]
    fn file_sha256_computes_known_digest_and_rejects_directories() {
        let dir = TempDir::new().unwrap();
        let file = dir.path().join("hello.txt");
        fs::write(&file, b"hello world").unwrap();

        let digest = file_sha256_sync(file.to_str().unwrap()).unwrap();
        assert_eq!(
            digest,
            "b94d27b9934d3e08a52e52d7da7dabfac484efe37a5380ee9088f7ace2efcde9"
        );
        assert_eq!(digest.len(), 64);

        // Rejects directories
        let dir_err = file_sha256_sync(dir.path().to_str().unwrap());
        assert!(dir_err.is_err());

        // Rejects missing files
        let missing_err = file_sha256_sync(dir.path().join("nope.txt").to_str().unwrap());
        assert!(missing_err.is_err());
    }
}
