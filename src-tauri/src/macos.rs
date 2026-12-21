use crate::fs_ops::{CreatedResult, SuccessResult};
use crate::id3::extract_album_art_from_file;
use crate::security::{is_protected_system_path, normalize_lexical};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use tauri::menu::{CheckMenuItemBuilder, MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, WebviewWindow};

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeEntry {
    pub name: String,
    pub path: String,
    pub is_external: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CloudDriveEntry {
    pub name: String,
    pub path: String,
    pub provider: String,
}

pub(crate) fn get_cloud_drives_in(cloud_root: &Path) -> Vec<CloudDriveEntry> {
    let Ok(read) = fs::read_dir(cloud_root) else {
        return Vec::new();
    };

    let mut raw: Vec<(String, String, String)> = Vec::new();
    for entry in read.flatten() {
        let dir_name = entry.file_name().to_string_lossy().into_owned();
        if dir_name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        let is_dir = fs::metadata(&path).map(|m| m.is_dir()).unwrap_or(false);
        if !is_dir {
            continue;
        }
        let lower = dir_name.to_ascii_lowercase();
        let (provider, base_label) = if lower.starts_with("googledrive") {
            ("gdrive", "Google Drive")
        } else if lower.starts_with("onedrive") {
            ("onedrive", "OneDrive")
        } else if lower.starts_with("dropbox") {
            ("dropbox", "Dropbox")
        } else if lower.starts_with("box") {
            ("box", "Box")
        } else {
            ("cloud", dir_name.as_str())
        };
        raw.push((
            provider.to_string(),
            base_label.to_string(),
            path.to_string_lossy().into_owned(),
        ));
    }

    // Disambiguate if the user has multiple accounts for the same provider (e.g. 2 Google Drives)
    let mut counts = std::collections::HashMap::<String, usize>::new();
    for (provider, _, _) in &raw {
        *counts.entry(provider.clone()).or_insert(0) += 1;
    }

    let mut out: Vec<CloudDriveEntry> = raw
        .into_iter()
        .map(|(provider, base_label, path_str)| {
            let dup = counts.get(&provider).copied().unwrap_or(0) > 1;
            let name = if dup {
                let suffix = Path::new(&path_str)
                    .file_name()
                    .map(|n| n.to_string_lossy().into_owned())
                    .unwrap_or_default();
                if let Some((_, rest)) = suffix.split_once('-') {
                    format!("{base_label} ({rest})")
                } else {
                    base_label
                }
            } else {
                base_label
            };
            CloudDriveEntry {
                name,
                path: path_str,
                provider,
            }
        })
        .collect();

    out.sort_by_key(|c| c.name.to_lowercase());
    out
}

#[tauri::command]
pub async fn fs_get_cloud_drives() -> Result<Vec<CloudDriveEntry>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(home) = dirs::home_dir() else {
            return Vec::new();
        };
        let cloud_root = home.join("Library").join("CloudStorage");
        get_cloud_drives_in(&cloud_root)
    })
    .await
    .map_err(|e| e.to_string())
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuOpts {
    pub can_paste: bool,
    pub item_count: usize,
    #[serde(default)]
    pub lang: Option<String>,
    #[serde(default)]
    pub is_archive: Option<bool>,
    #[serde(default)]
    pub current_tag: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum ArchiveKind {
    Zip,
    Tar,
}

pub(crate) fn archive_kind_and_stem(file_name: &str) -> Option<(ArchiveKind, String)> {
    let lower = file_name.to_ascii_lowercase();
    let compound_tar = [".tar.gz", ".tar.bz2", ".tar.xz"];
    for ext in compound_tar {
        if lower.ends_with(ext) {
            let stem_len = file_name.len().saturating_sub(ext.len());
            let stem = file_name[..stem_len].to_string();
            let stem = if stem.is_empty() {
                "extracted".to_string()
            } else {
                stem
            };
            return Some((ArchiveKind::Tar, stem));
        }
    }

    if lower.ends_with(".zip") {
        let stem_len = file_name.len().saturating_sub(4);
        let stem = file_name[..stem_len].to_string();
        let stem = if stem.is_empty() {
            "extracted".to_string()
        } else {
            stem
        };
        return Some((ArchiveKind::Zip, stem));
    }

    for ext in [".tgz", ".tar"] {
        if lower.ends_with(ext) {
            let stem_len = file_name.len().saturating_sub(ext.len());
            let stem = file_name[..stem_len].to_string();
            let stem = if stem.is_empty() {
                "extracted".to_string()
            } else {
                stem
            };
            return Some((ArchiveKind::Tar, stem));
        }
    }

    None
}

pub(crate) fn unique_extract_dir(archive_path: &Path) -> Result<(ArchiveKind, PathBuf), String> {
    let parent = archive_path
        .parent()
        .ok_or_else(|| format!("Ruta padre inválida: {}", archive_path.display()))?;
    let file_name = archive_path
        .file_name()
        .ok_or_else(|| format!("Nombre de archivo inválido: {}", archive_path.display()))?
        .to_string_lossy();

    let (kind, stem) = archive_kind_and_stem(&file_name)
        .ok_or_else(|| format!("Formato de archivo no soportado: {file_name}"))?;

    let mut dest = parent.join(&stem);
    let mut idx = 1usize;
    while dest.exists() || dest.symlink_metadata().is_ok() {
        dest = parent.join(format!("{stem} {idx}"));
        idx += 1;
    }

    Ok((kind, dest))
}

pub(crate) fn validate_eject_volume_path(volume_path: &str) -> Result<(), String> {
    if volume_path.trim().is_empty() || volume_path.contains('\0') {
        return Err("Ruta de volumen inválida.".to_string());
    }
    if !volume_path.starts_with("/Volumes/") {
        return Err("Solo se pueden expulsar volúmenes montados en /Volumes/.".to_string());
    }
    let normalized = normalize_lexical(Path::new(volume_path));
    if normalized.parent() != Some(Path::new("/Volumes")) {
        return Err("Ruta de volumen inválida.".to_string());
    }
    if is_protected_system_path(volume_path) {
        return Err("Acceso denegado: no se puede expulsar un volumen del sistema.".to_string());
    }
    Ok(())
}

pub(crate) fn get_volumes_in(volumes_dir: &Path) -> Vec<VolumeEntry> {
    let Ok(entries) = fs::read_dir(volumes_dir) else {
        return Vec::new();
    };

    let root = Path::new("/");
    let mut volumes = Vec::new();

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        let path = entry.path();
        let Ok(canonical) = path.canonicalize() else {
            continue;
        };
        if canonical == root {
            continue;
        }
        if !fs::metadata(&path).map(|m| m.is_dir()).unwrap_or(false) {
            continue;
        }
        volumes.push(VolumeEntry {
            name,
            path: path.to_string_lossy().into_owned(),
            is_external: true,
        });
    }

    volumes.sort_by(|a, b| {
        a.name
            .to_lowercase()
            .cmp(&b.name.to_lowercase())
            .then_with(|| a.name.cmp(&b.name))
    });
    volumes
}

#[tauri::command]
pub async fn fs_get_volumes() -> Vec<VolumeEntry> {
    tauri::async_runtime::spawn_blocking(|| get_volumes_in(Path::new("/Volumes")))
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn fs_eject_volume(volume_path: String) -> Result<SuccessResult, String> {
    validate_eject_volume_path(&volume_path)?;

    tauri::async_runtime::spawn_blocking(move || {
        let output = Command::new("diskutil")
            .args(["eject", &volume_path])
            .output()
            .map_err(|e| e.to_string())?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let msg = if !stderr.is_empty() {
                stderr
            } else {
                let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
                if !stdout.is_empty() {
                    stdout
                } else {
                    format!("diskutil eject exited with status {}", output.status)
                }
            };
            return Err(msg);
        }

        Ok(SuccessResult { success: true })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_extract_archive(archive_path: String) -> Result<CreatedResult, String> {
    if is_protected_system_path(&archive_path) {
        return Err("Acceso denegado a ruta protegida del sistema.".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let path = Path::new(&archive_path);
        let meta = fs::metadata(path).map_err(|e| e.to_string())?;
        if !meta.is_file() {
            return Err("La ruta especificada no es un archivo comprimido válido.".to_string());
        }

        let (kind, dest_dir) = unique_extract_dir(path)?;
        let dest_str = dest_dir.to_string_lossy().into_owned();
        if is_protected_system_path(&dest_str) {
            return Err("Acceso denegado a ruta protegida del sistema.".to_string());
        }

        fs::create_dir_all(&dest_dir).map_err(|e| e.to_string())?;

        let output = match kind {
            ArchiveKind::Zip => Command::new("ditto")
                .args(["-x", "-k", &archive_path, &dest_str])
                .output()
                .map_err(|e| e.to_string())?,
            ArchiveKind::Tar => Command::new("tar")
                .args(["-xf", &archive_path, "-C", &dest_str])
                .output()
                .map_err(|e| e.to_string())?,
        };

        if !output.status.success() {
            let _ = fs::remove_dir(&dest_dir);
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            let msg = if !stderr.is_empty() {
                stderr
            } else {
                format!("Extraction failed with status {}", output.status)
            };
            return Err(msg);
        }

        Ok(CreatedResult {
            success: true,
            file_path: dest_str,
        })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_get_album_art(file_path: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || extract_album_art_from_file(Path::new(&file_path)))
        .await
        .ok()
        .flatten()
}

#[tauri::command]
pub async fn fs_trash_item(file_paths: Vec<String>) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        for p in &file_paths {
            if is_protected_system_path(p) {
                return Err(
                    "Acceso denegado: no se puede enviar un directorio crítico del sistema a la Papelera."
                        .to_string(),
                );
            }
        }
        trash::delete_all(&file_paths).map_err(|e| e.to_string())?;
        Ok(SuccessResult { success: true })
    })
    .await
    .map_err(|e| e.to_string())?
}

fn run_reaped_command(program: &str, args: &[&str]) -> Result<SuccessResult, String> {
    let output = Command::new(program)
        .args(args)
        .output()
        .map_err(|e| e.to_string())?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let msg = if !stderr.is_empty() {
            stderr
        } else {
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !stdout.is_empty() {
                stdout
            } else {
                format!("{program} exited with status {}", output.status)
            }
        };
        return Err(msg);
    }

    Ok(SuccessResult { success: true })
}

#[tauri::command]
pub async fn fs_open_trash() -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(|| {
        run_reaped_command(
            "osascript",
            &[
                "-e",
                "tell application \"Finder\" to open trash",
                "-e",
                "tell application \"Finder\" to activate",
            ],
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_empty_trash() -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(|| {
        run_reaped_command(
            "osascript",
            &["-e", "tell application \"Finder\" to empty trash"],
        )
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_open_file(file_path: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || run_reaped_command("open", &["--", &file_path]))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_open_terminal(dir_path: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_reaped_command("open", &["-a", "Terminal", "--", &dir_path])
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub async fn fs_open_editor(file_path: String) -> Result<SuccessResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        run_reaped_command("open", &["-a", "Visual Studio Code", "--", &file_path])
    })
    .await
    .map_err(|e| e.to_string())?
}

pub(crate) fn unique_zip_path(dir: &Path, base: &str) -> PathBuf {
    let mut candidate = dir.join(format!("{base}.zip"));
    let mut idx = 1usize;
    while candidate.exists() || candidate.symlink_metadata().is_ok() {
        candidate = dir.join(format!("{base} {idx}.zip"));
        idx += 1;
    }
    candidate
}

#[tauri::command]
pub async fn fs_compress_zip(source_paths: Vec<String>) -> Result<SuccessResult, String> {
    if source_paths.is_empty() {
        return Err("No items to compress".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        for src in source_paths {
            let src_path = Path::new(&src);
            let dir = src_path
                .parent()
                .ok_or_else(|| format!("Ruta inválida: {src}"))?;
            let base = src_path
                .file_name()
                .ok_or_else(|| format!("Nombre inválido: {src}"))?
                .to_string_lossy();
            let zip_path = unique_zip_path(dir, &base);

            let status = Command::new("ditto")
                .args([
                    "-c",
                    "-k",
                    "--sequesterRsrc",
                    &src,
                    &zip_path.to_string_lossy(),
                ])
                .status()
                .map_err(|e| e.to_string())?;

            if !status.success() {
                return Err(format!("ditto exited with status {status}"));
            }
        }
        Ok(SuccessResult { success: true })
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
pub fn show_context_menu(
    app: AppHandle,
    window: WebviewWindow,
    last_ctx: tauri::State<'_, crate::LastContextWindow>,
    opts: ContextMenuOpts,
) -> Result<(), String> {
    let is_en = opts
        .lang
        .as_deref()
        .is_some_and(|l| l.eq_ignore_ascii_case("en"));
    let t = |es: &'static str, en: &'static str| if is_en { en } else { es };

    let has_items = opts.item_count > 0;
    let rename_label = if opts.item_count > 1 {
        if is_en {
            format!("Rename {} items...", opts.item_count)
        } else {
            format!("Renombrar {} ítems...", opts.item_count)
        }
    } else {
        t("Renombrar", "Rename").to_string()
    };

    let item = |id: &str, label: &str, enabled: bool| {
        MenuItemBuilder::with_id(id, label)
            .enabled(enabled)
            .build(&app)
    };

    let current_tag = opts
        .current_tag
        .as_deref()
        .map(|s| s.trim().to_ascii_lowercase());

    let tag_item = |id: &str, tag_key: &str, label: &str| {
        let checked = current_tag.as_deref() == Some(tag_key);
        CheckMenuItemBuilder::with_id(id, label)
            .checked(checked)
            .enabled(has_items)
            .build(&app)
    };

    let mut builder = MenuBuilder::new(&app);
    builder =
        builder.item(&item("ctx:rename", &rename_label, has_items).map_err(|e| e.to_string())?);

    if opts.item_count > 1 {
        builder = builder.item(
            &item(
                "ctx:batch-rename",
                t("Renombrado Masivo (Batch)...", "Batch Rename..."),
                true,
            )
            .map_err(|e| e.to_string())?,
        );
    }

    let new_submenu = SubmenuBuilder::new(&app, t("Nuevo", "New"))
        .item(&item("ctx:new-folder", t("Carpeta", "Folder"), true).map_err(|e| e.to_string())?)
        .separator()
        .item(
            &item(
                "ctx:new-file-txt",
                t("Documento de texto (.txt)", "Text Document (.txt)"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:new-file-md",
                t("Documento Markdown (.md)", "Markdown Document (.md)"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:new-file-html",
                t("Archivo HTML (.html)", "HTML File (.html)"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:new-file-js",
                t("Archivo JavaScript (.js)", "JavaScript File (.js)"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .build()
        .map_err(|e| e.to_string())?;

    let tags_submenu = SubmenuBuilder::new(&app, t("Etiquetas", "Tags"))
        .enabled(has_items)
        .item(&tag_item("ctx:tag-red", "red", t("🔴 Rojo", "🔴 Red")).map_err(|e| e.to_string())?)
        .item(
            &tag_item("ctx:tag-orange", "orange", t("🟠 Naranja", "🟠 Orange"))
                .map_err(|e| e.to_string())?,
        )
        .item(
            &tag_item("ctx:tag-yellow", "yellow", t("🟡 Amarillo", "🟡 Yellow"))
                .map_err(|e| e.to_string())?,
        )
        .item(
            &tag_item("ctx:tag-green", "green", t("🟢 Verde", "🟢 Green"))
                .map_err(|e| e.to_string())?,
        )
        .item(
            &tag_item("ctx:tag-blue", "blue", t("🔵 Azul", "🔵 Blue"))
                .map_err(|e| e.to_string())?,
        )
        .item(
            &tag_item("ctx:tag-purple", "purple", t("🟣 Violeta", "🟣 Purple"))
                .map_err(|e| e.to_string())?,
        )
        .separator()
        .item(
            &item("ctx:tag-none", t("Quitar etiqueta", "Clear Tag"), has_items)
                .map_err(|e| e.to_string())?,
        )
        .build()
        .map_err(|e| e.to_string())?;

    builder = builder
        .item(
            &item("ctx:duplicate", t("Duplicar", "Duplicate"), has_items)
                .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:add-to-drop-stack",
                t("Añadir a Drop Stack", "Add to Drop Stack"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        )
        .separator()
        .item(&item("ctx:copy", t("Copiar", "Copy"), has_items).map_err(|e| e.to_string())?)
        .item(
            &item(
                "ctx:copy-path",
                t("Copiar ruta completa", "Copy Full Path"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(&item("ctx:paste", t("Pegar", "Paste"), opts.can_paste).map_err(|e| e.to_string())?)
        .separator()
        .item(&new_submenu)
        .item(&tags_submenu)
        .separator()
        .item(
            &item(
                "ctx:compress",
                t("Comprimir a .ZIP", "Compress to .ZIP"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        );

    if opts.is_archive.unwrap_or(false) {
        builder = builder.item(
            &item(
                "ctx:extract",
                t("Descomprimir aquí", "Extract Here"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        );
    }

    let menu = builder
        .separator()
        .item(
            &item(
                "ctx:open-terminal",
                t("Abrir en Terminal", "Open in Terminal"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:open-vscode",
                t("Abrir en VS Code", "Open in VS Code"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .separator()
        .item(
            &item(
                "ctx:new-tab",
                t("Abrir en nueva pestaña", "Open in New Tab"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:new-window",
                t("Abrir en nueva ventana", "Open in New Window"),
                true,
            )
            .map_err(|e| e.to_string())?,
        )
        .separator()
        .item(
            &item(
                "ctx:trash",
                t("Mover a la Papelera", "Move to Trash"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        )
        .item(
            &item(
                "ctx:delete",
                t("Eliminar permanentemente", "Delete Permanently"),
                has_items,
            )
            .map_err(|e| e.to_string())?,
        )
        .build()
        .map_err(|e| e.to_string())?;

    last_ctx.set(window.label().to_string());
    let res = window.popup_menu(&menu).map_err(|e| e.to_string());
    if res.is_err() {
        last_ctx.clear_if_matches(window.label());
    }
    res
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn archive_kind_and_stem_strips_supported_extensions() {
        assert_eq!(
            archive_kind_and_stem("project.zip"),
            Some((ArchiveKind::Zip, "project".to_string()))
        );
        assert_eq!(
            archive_kind_and_stem("backup.tar.gz"),
            Some((ArchiveKind::Tar, "backup".to_string()))
        );
        assert_eq!(
            archive_kind_and_stem("release.TGZ"),
            Some((ArchiveKind::Tar, "release".to_string()))
        );
        assert_eq!(
            archive_kind_and_stem("logs.tar"),
            Some((ArchiveKind::Tar, "logs".to_string()))
        );
        assert_eq!(
            archive_kind_and_stem("data.tar.bz2"),
            Some((ArchiveKind::Tar, "data".to_string()))
        );
        assert_eq!(
            archive_kind_and_stem("kernel.tar.xz"),
            Some((ArchiveKind::Tar, "kernel".to_string()))
        );
        assert_eq!(archive_kind_and_stem("notes.txt"), None);
    }

    #[test]
    fn unique_extract_dir_increments_on_existing_folders() {
        let dir = TempDir::new().unwrap();
        let archive = dir.path().join("bundle.tar.gz");
        fs::write(&archive, b"").unwrap();

        let (kind1, dest1) = unique_extract_dir(&archive).unwrap();
        assert_eq!(kind1, ArchiveKind::Tar);
        assert_eq!(dest1, dir.path().join("bundle"));

        fs::create_dir(&dest1).unwrap();
        let (_, dest2) = unique_extract_dir(&archive).unwrap();
        assert_eq!(dest2, dir.path().join("bundle 1"));

        fs::create_dir(&dest2).unwrap();
        let (_, dest3) = unique_extract_dir(&archive).unwrap();
        assert_eq!(dest3, dir.path().join("bundle 2"));
    }

    #[test]
    fn validate_eject_volume_path_enforces_volumes_boundary() {
        assert!(validate_eject_volume_path("/Volumes/ExternalSSD").is_ok());
        assert!(validate_eject_volume_path("/Volumes/My Drive/").is_ok());

        assert!(validate_eject_volume_path("/").is_err());
        assert!(validate_eject_volume_path("/System").is_err());
        assert!(validate_eject_volume_path("/Volumes").is_err());
        assert!(validate_eject_volume_path("/Volumes/").is_err());
        assert!(validate_eject_volume_path("/Volumes/../System").is_err());
        assert!(validate_eject_volume_path("/Volumes/Disk/Subfolder").is_err());
        assert!(validate_eject_volume_path("/Users/joe").is_err());
        assert!(validate_eject_volume_path("").is_err());
        assert!(validate_eject_volume_path("/Volumes/Bad\0Name").is_err());
    }

    #[test]
    fn get_volumes_in_filters_hidden_and_sorts_alphabetically() {
        let dir = TempDir::new().unwrap();
        fs::create_dir(dir.path().join("ZetaDrive")).unwrap();
        fs::create_dir(dir.path().join("alpha_usb")).unwrap();
        fs::create_dir(dir.path().join(".hidden_vol")).unwrap();
        fs::write(dir.path().join("regular_file"), "ignore").unwrap();

        let vols = get_volumes_in(dir.path());
        let names: Vec<&str> = vols.iter().map(|v| v.name.as_str()).collect();
        assert_eq!(names, vec!["alpha_usb", "ZetaDrive"]);
        assert!(vols.iter().all(|v| v.is_external));
    }

    #[test]
    fn context_menu_opts_preserves_backwards_compatibility() {
        let minimal: ContextMenuOpts =
            serde_json::from_str(r#"{"canPaste":true,"itemCount":2}"#).unwrap();
        assert!(minimal.can_paste);
        assert_eq!(minimal.item_count, 2);
        assert!(minimal.lang.is_none());
        assert!(minimal.is_archive.is_none());
        assert!(minimal.current_tag.is_none());

        let full: ContextMenuOpts = serde_json::from_str(
            r#"{"canPaste":false,"itemCount":1,"lang":"en","isArchive":true,"currentTag":"blue"}"#,
        )
        .unwrap();
        assert_eq!(full.lang.as_deref(), Some("en"));
        assert_eq!(full.is_archive, Some(true));
        assert_eq!(full.current_tag.as_deref(), Some("blue"));
    }

    #[test]
    fn unique_zip_path_increments_without_overwriting() {
        let dir = TempDir::new().unwrap();

        let p1 = unique_zip_path(dir.path(), "archive");
        assert_eq!(p1, dir.path().join("archive.zip"));

        fs::write(&p1, b"existing").unwrap();
        let p2 = unique_zip_path(dir.path(), "archive");
        assert_eq!(p2, dir.path().join("archive 1.zip"));

        fs::write(&p2, b"existing 1").unwrap();
        let p3 = unique_zip_path(dir.path(), "archive");
        assert_eq!(p3, dir.path().join("archive 2.zip"));
    }

    #[test]
    fn run_reaped_command_reaps_and_treats_double_dash_as_end_of_options() {
        let err = run_reaped_command("open", &["--", "-nonexistent_finderview_test"])
            .expect_err("nonexistent path should fail cleanly");
        assert!(
            err.contains("does not exist"),
            "expected file-not-found error instead of option parsing error, got: {err}"
        );
    }
}
