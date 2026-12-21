use crate::fs_ops::SuccessResult;
use notify::{Config, Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::Serialize;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{mpsc, Mutex};
use std::time::Duration;
use tauri::{Emitter, State, WebviewWindow};

const DEBOUNCE_DURATION: Duration = Duration::from_millis(250);

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FsChangedPayload {
    pub dir_path: String,
}

pub struct WatcherState {
    _watcher: RecommendedWatcher,
    dir_path: String,
}

pub type WatcherHandle = Mutex<HashMap<String, WatcherState>>;

pub(crate) fn is_relevant_event(kind: &EventKind) -> bool {
    !matches!(kind, EventKind::Access(_))
}

pub(crate) fn run_debounce_loop<F>(rx: mpsc::Receiver<()>, debounce: Duration, mut on_emit: F)
where
    F: FnMut(),
{
    while rx.recv().is_ok() {
        loop {
            match rx.recv_timeout(debounce) {
                Ok(()) => continue,
                Err(mpsc::RecvTimeoutError::Timeout) => break,
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
        }
        on_emit();
    }
}

#[tauri::command]
pub fn fs_watch_dir(
    window: WebviewWindow,
    state: State<'_, WatcherHandle>,
    dir_path: String,
) -> Result<SuccessResult, String> {
    let label = window.label().to_string();
    let mut guard = state
        .lock()
        .map_err(|_| "Watcher state lock poisoned".to_string())?;

    if dir_path.trim().is_empty() {
        guard.remove(&label);
        return Ok(SuccessResult { success: true });
    }

    if guard
        .get(&label)
        .is_some_and(|existing| existing.dir_path == dir_path)
    {
        return Ok(SuccessResult { success: true });
    }

    // Drop previous watcher for this window before creating the new one so
    // FSEvents stream closes and the previous debounce thread exits cleanly.
    guard.remove(&label);

    let path = Path::new(&dir_path);
    if !path.is_dir() {
        return Ok(SuccessResult { success: true });
    }

    let (tx, rx) = mpsc::channel::<()>();
    let mut watcher = match RecommendedWatcher::new(
        move |res: notify::Result<Event>| {
            if let Ok(event) = res {
                if is_relevant_event(&event.kind) {
                    let _ = tx.send(());
                }
            }
        },
        Config::default(),
    ) {
        Ok(w) => w,
        Err(_) => return Ok(SuccessResult { success: true }),
    };

    if watcher.watch(path, RecursiveMode::NonRecursive).is_err() {
        // Gracefully ignore permission errors (e.g. .Trash) without failing.
        return Ok(SuccessResult { success: true });
    }

    let watched_dir = dir_path.clone();
    std::thread::spawn(move || {
        run_debounce_loop(rx, DEBOUNCE_DURATION, || {
            let _ = window.emit(
                "fs-changed",
                FsChangedPayload {
                    dir_path: watched_dir.clone(),
                },
            );
        });
    });

    guard.insert(
        label,
        WatcherState {
            _watcher: watcher,
            dir_path,
        },
    );

    Ok(SuccessResult { success: true })
}

#[cfg(test)]
mod tests {
    use super::*;
    use notify::event::{AccessKind, CreateKind, ModifyKind, RemoveKind};
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    #[test]
    fn filters_out_access_events_but_keeps_mutations() {
        assert!(!is_relevant_event(&EventKind::Access(AccessKind::Any)));
        assert!(is_relevant_event(&EventKind::Create(CreateKind::File)));
        assert!(is_relevant_event(&EventKind::Modify(ModifyKind::Any)));
        assert!(is_relevant_event(&EventKind::Remove(RemoveKind::File)));
        assert!(is_relevant_event(&EventKind::Any));
    }

    #[test]
    fn debounce_coalesces_rapid_burst_into_single_emit() {
        let (tx, rx) = mpsc::channel::<()>();
        let emits = Arc::new(AtomicUsize::new(0));
        let emits_clone = Arc::clone(&emits);

        let handle = std::thread::spawn(move || {
            run_debounce_loop(rx, Duration::from_millis(40), || {
                emits_clone.fetch_add(1, Ordering::SeqCst);
            });
        });

        for _ in 0..10 {
            tx.send(()).unwrap();
            std::thread::sleep(Duration::from_millis(5));
        }

        // Wait past debounce window for the coalesced emission
        std::thread::sleep(Duration::from_millis(90));
        assert_eq!(emits.load(Ordering::SeqCst), 1);

        // Dropping sender stops the debounce loop cleanly
        drop(tx);
        handle.join().unwrap();
    }

    #[test]
    fn payload_serializes_with_camel_case_dir_path() {
        let payload = FsChangedPayload {
            dir_path: "/Users/test/Downloads".to_string(),
        };
        let json = serde_json::to_value(&payload).unwrap();
        assert_eq!(json["dirPath"], "/Users/test/Downloads");
    }
}
