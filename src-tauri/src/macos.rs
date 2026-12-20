use crate::fs_ops::SuccessResult;
use crate::id3::extract_album_art_from_file;
use crate::security::is_protected_system_path;
use serde::Deserialize;
use std::path::Path;
use std::process::Command;
use tauri::menu::{MenuBuilder, MenuItemBuilder, SubmenuBuilder};
use tauri::{AppHandle, WebviewWindow};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextMenuOpts {
    pub can_paste: bool,
    pub item_count: usize,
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

#[tauri::command]
pub fn fs_open_trash() -> Result<SuccessResult, String> {
    Command::new("osascript")
        .args([
            "-e",
            "tell application \"Finder\" to open trash",
            "-e",
            "tell application \"Finder\" to activate",
        ])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
}

#[tauri::command]
pub fn fs_empty_trash() -> Result<SuccessResult, String> {
    Command::new("osascript")
        .args(["-e", "tell application \"Finder\" to empty trash"])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
}

#[tauri::command]
pub fn fs_open_file(file_path: String) -> Result<SuccessResult, String> {
    Command::new("open")
        .arg(&file_path)
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
}

#[tauri::command]
pub fn fs_open_terminal(dir_path: String) -> Result<SuccessResult, String> {
    Command::new("open")
        .args(["-a", "Terminal", &dir_path])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
}

#[tauri::command]
pub fn fs_open_editor(file_path: String) -> Result<SuccessResult, String> {
    Command::new("open")
        .args(["-a", "Visual Studio Code", &file_path])
        .spawn()
        .map_err(|e| e.to_string())?;
    Ok(SuccessResult { success: true })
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
            let zip_path = dir.join(format!("{base}.zip"));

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
    opts: ContextMenuOpts,
) -> Result<(), String> {
    let has_items = opts.item_count > 0;
    let rename_label = if opts.item_count > 1 {
        format!("Renombrar {} ítems...", opts.item_count)
    } else {
        "Renombrar".to_string()
    };

    let item = |id: &str, label: &str, enabled: bool| {
        MenuItemBuilder::with_id(id, label)
            .enabled(enabled)
            .build(&app)
    };

    let mut builder = MenuBuilder::new(&app);
    builder =
        builder.item(&item("ctx:rename", &rename_label, has_items).map_err(|e| e.to_string())?);

    if opts.item_count > 1 {
        builder = builder.item(
            &item("ctx:batch-rename", "Renombrado Masivo (Batch)...", true)
                .map_err(|e| e.to_string())?,
        );
    }

    let new_submenu = SubmenuBuilder::new(&app, "Nuevo")
        .item(&item("ctx:new-folder", "Carpeta", true).map_err(|e| e.to_string())?)
        .separator()
        .item(
            &item("ctx:new-file-txt", "Documento de texto (.txt)", true)
                .map_err(|e| e.to_string())?,
        )
        .item(
            &item("ctx:new-file-md", "Documento Markdown (.md)", true)
                .map_err(|e| e.to_string())?,
        )
        .item(&item("ctx:new-file-html", "Archivo HTML (.html)", true).map_err(|e| e.to_string())?)
        .item(
            &item("ctx:new-file-js", "Archivo JavaScript (.js)", true)
                .map_err(|e| e.to_string())?,
        )
        .build()
        .map_err(|e| e.to_string())?;

    let menu = builder
        .item(
            &item("ctx:add-to-drop-stack", "Añadir a Drop Stack", has_items)
                .map_err(|e| e.to_string())?,
        )
        .separator()
        .item(&item("ctx:copy", "Copiar", has_items).map_err(|e| e.to_string())?)
        .item(&item("ctx:copy-path", "Copiar ruta completa", has_items).map_err(|e| e.to_string())?)
        .item(&item("ctx:paste", "Pegar", opts.can_paste).map_err(|e| e.to_string())?)
        .separator()
        .item(&new_submenu)
        .separator()
        .item(&item("ctx:compress", "Comprimir a .ZIP", has_items).map_err(|e| e.to_string())?)
        .separator()
        .item(&item("ctx:open-terminal", "Abrir en Terminal", true).map_err(|e| e.to_string())?)
        .item(&item("ctx:open-vscode", "Abrir en VS Code", true).map_err(|e| e.to_string())?)
        .separator()
        .item(&item("ctx:new-tab", "Abrir en nueva pestaña", true).map_err(|e| e.to_string())?)
        .item(&item("ctx:new-window", "Abrir en nueva ventana", true).map_err(|e| e.to_string())?)
        .separator()
        .item(&item("ctx:trash", "Mover a la Papelera", has_items).map_err(|e| e.to_string())?)
        .item(
            &item("ctx:delete", "Eliminar permanentemente", has_items)
                .map_err(|e| e.to_string())?,
        )
        .build()
        .map_err(|e| e.to_string())?;

    window.popup_menu(&menu).map_err(|e| e.to_string())
}
