pub mod fs_ops;
pub mod id3;
pub mod macos;
pub mod scanner;
pub mod security;
pub mod tools;
pub mod watcher;

use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;

static WINDOW_COUNTER: AtomicU64 = AtomicU64::new(1);

#[derive(Default)]
pub struct LastContextWindow(Mutex<Option<String>>);

impl LastContextWindow {
    pub fn set(&self, label: String) {
        let mut guard = self.0.lock().unwrap_or_else(|p| p.into_inner());
        *guard = Some(label);
    }

    pub fn take(&self) -> Option<String> {
        let mut guard = self.0.lock().unwrap_or_else(|p| p.into_inner());
        guard.take()
    }

    pub fn clear_if_matches(&self, label: &str) {
        let mut guard = self.0.lock().unwrap_or_else(|p| p.into_inner());
        if guard.as_deref() == Some(label) {
            *guard = None;
        }
    }
}

#[tauri::command]
async fn open_folder_dialog(app: AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = std::sync::mpsc::channel();
    app.dialog()
        .file()
        .set_title("Agregar carpeta a Favoritos")
        .pick_folder(move |folder| {
            let _ = tx.send(folder.map(|f| f.to_string()));
        });

    tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or(None))
        .await
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn clipboard_write(app: AppHandle, text: String) -> Result<bool, String> {
    app.clipboard()
        .write_text(text)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
fn new_window(app: AppHandle, start_path: Option<String>) -> Result<(), String> {
    let id = WINDOW_COUNTER.fetch_add(1, Ordering::Relaxed);
    let label = format!("win-{id}");

    let url = match start_path {
        Some(ref p) if !p.is_empty() => {
            let encoded = encode_uri_component(p);
            WebviewUrl::App(format!("index.html?startPath={encoded}").into())
        }
        _ => WebviewUrl::App("index.html".into()),
    };

    #[allow(unused_mut)]
    let mut builder = WebviewWindowBuilder::new(&app, label, url)
        .title("FinderView")
        .inner_size(1200.0, 720.0)
        .min_inner_size(800.0, 500.0);

    #[cfg(target_os = "macos")]
    {
        use tauri::window::{Effect, EffectState, EffectsBuilder};
        use tauri::TitleBarStyle;
        builder = builder
            .title_bar_style(TitleBarStyle::Overlay)
            .hidden_title(true)
            .transparent(true)
            .effects(
                EffectsBuilder::new()
                    .effect(Effect::Sidebar)
                    .state(EffectState::Active)
                    .build(),
            );
    }

    builder.build().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn close_window(window: WebviewWindow) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}

fn encode_uri_component(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for byte in input.as_bytes() {
        match *byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(*byte as char);
            }
            b => {
                out.push_str(&format!("%{b:02X}"));
            }
        }
    }
    out
}

fn find_focused_window(app: &AppHandle) -> Option<WebviewWindow> {
    app.webview_windows()
        .into_values()
        .find(|w| w.is_focused().unwrap_or(false))
}

fn emit_to_context_window(app: &AppHandle, event_name: &str, payload: &str) {
    let origin_label = app
        .try_state::<LastContextWindow>()
        .and_then(|state| state.take());
    let target = origin_label
        .as_deref()
        .and_then(|label| app.get_webview_window(label))
        .or_else(|| find_focused_window(app));
    if let Some(win) = target {
        let _ = win.emit(event_name, payload);
    }
}

fn emit_to_focused_or_main_window(app: &AppHandle, event_name: &str, payload: &str) {
    let target = find_focused_window(app).or_else(|| app.get_webview_window("main"));
    if let Some(win) = target {
        let _ = win.emit(event_name, payload);
    }
}

fn build_app_menu(app: &tauri::App) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let app_submenu = SubmenuBuilder::new(app, "FinderView")
        .item(&PredefinedMenuItem::about(app, None, None)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, None)?)
        .item(&PredefinedMenuItem::hide_others(app, None)?)
        .item(&PredefinedMenuItem::show_all(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, None)?)
        .build()?;

    let new_tab = MenuItemBuilder::with_id("app:new-tab", "New Tab")
        .accelerator("CmdOrCtrl+T")
        .build(app)?;
    let new_win = MenuItemBuilder::with_id("app:new-window", "New Window")
        .accelerator("CmdOrCtrl+N")
        .build(app)?;
    let close_tab = MenuItemBuilder::with_id("app:close-tab", "Close Tab")
        .accelerator("CmdOrCtrl+W")
        .build(app)?;

    let file_submenu = SubmenuBuilder::new(app, "File")
        .item(&new_tab)
        .item(&new_win)
        .separator()
        .item(&close_tab)
        .build()?;

    let edit_submenu = SubmenuBuilder::new(app, "Edit")
        .item(&PredefinedMenuItem::undo(app, None)?)
        .item(&PredefinedMenuItem::redo(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, None)?)
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&PredefinedMenuItem::select_all(app, None)?)
        .build()?;

    let toggle_sidebar = MenuItemBuilder::with_id("app:toggle-sidebar", "Toggle Sidebar")
        .accelerator("CmdOrCtrl+B")
        .build(app)?;
    let toggle_hidden = MenuItemBuilder::with_id("app:toggle-hidden", "Toggle Hidden Files")
        .accelerator("CmdOrCtrl+Shift+.")
        .build(app)?;

    let view_submenu = SubmenuBuilder::new(app, "View")
        .item(&toggle_sidebar)
        .item(&toggle_hidden)
        .build()?;

    let close_win = MenuItemBuilder::with_id("app:close-window", "Close Window")
        .accelerator("CmdOrCtrl+Shift+W")
        .build(app)?;

    let window_submenu = SubmenuBuilder::new(app, "Window")
        .item(&PredefinedMenuItem::minimize(app, None)?)
        .item(&PredefinedMenuItem::maximize(app, Some("Zoom"))?)
        .separator()
        .item(&close_win)
        .build()?;

    MenuBuilder::new(app)
        .item(&app_submenu)
        .item(&file_submenu)
        .item(&edit_submenu)
        .item(&view_submenu)
        .item(&window_submenu)
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .setup(|app| {
            app.manage(watcher::WatcherHandle::default());
            app.manage(tools::FolderSizeCache::default());
            app.manage(LastContextWindow::default());
            let menu = build_app_menu(app)?;
            app.set_menu(menu)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let label = window.label();
                if let Some(watchers) = window.try_state::<watcher::WatcherHandle>() {
                    watcher::remove_watcher_for_window(&watchers, label);
                }
                if let Some(last_ctx) = window.try_state::<LastContextWindow>() {
                    last_ctx.clear_if_matches(label);
                }
            }
        })
        .on_menu_event(|app, event| {
            let id = event.id().as_ref();
            if id == "app:close-window" {
                if let Some(win) = find_focused_window(app) {
                    let _ = win.close();
                }
            } else if let Some(action) = id.strip_prefix("ctx:") {
                emit_to_context_window(app, "context-menu-action", action);
            } else if let Some(action) = id.strip_prefix("app:") {
                emit_to_focused_or_main_window(app, "app-menu-action", action);
            }
        })
        .invoke_handler(tauri::generate_handler![
            fs_ops::fs_readdir,
            fs_ops::fs_subdirs,
            fs_ops::fs_stat,
            fs_ops::fs_read_text,
            fs_ops::fs_write_file,
            fs_ops::fs_rename,
            fs_ops::fs_check_conflicts,
            fs_ops::fs_copy,
            fs_ops::fs_move,
            fs_ops::fs_duplicate,
            fs_ops::fs_create_file,
            fs_ops::fs_create_folder,
            fs_ops::fs_delete,
            fs_ops::fs_get_home_dirs,
            fs_ops::fs_get_icloud_path,
            scanner::fs_search,
            scanner::fs_smart_scan,
            scanner::fs_clean_ds_store,
            scanner::fs_disk_breakdown,
            tools::fs_find_duplicates,
            tools::fs_content_search,
            tools::fs_folder_size,
            tools::fs_file_sha256,
            macos::fs_get_album_art,
            macos::fs_trash_item,
            macos::fs_open_trash,
            macos::fs_empty_trash,
            macos::fs_open_file,
            macos::fs_open_terminal,
            macos::fs_open_editor,
            macos::fs_compress_zip,
            macos::fs_extract_archive,
            macos::fs_get_volumes,
            macos::fs_get_cloud_drives,
            macos::fs_eject_volume,
            macos::show_context_menu,
            watcher::fs_watch_dir,
            open_folder_dialog,
            clipboard_write,
            new_window,
            close_window,
        ])
        .run(tauri::generate_context!())
        .expect("error while running FinderView Tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn last_context_window_tracks_and_clears_origin_label() {
        let state = LastContextWindow::default();
        assert_eq!(state.take(), None);

        state.set("win-2".to_string());
        state.clear_if_matches("win-1");
        assert_eq!(state.take().as_deref(), Some("win-2"));
        assert_eq!(state.take(), None);

        state.set("win-3".to_string());
        state.clear_if_matches("win-3");
        assert_eq!(state.take(), None);
    }
}
