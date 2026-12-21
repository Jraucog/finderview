/**
 * FinderView Tauri v2 Bridge
 * Exposes `window.api` using Tauri v2's Rust IPC (`__TAURI__.core.invoke`) and
 * native `asset://` media protocol so `renderer/app.js` runs directly on macOS WKWebView.
 */
(function initTauriBridge() {
  if (typeof window === 'undefined') return;
  // Do not clobber an existing preload bridge if running in a different host
  if (window.api) return;

  const tauri = window.__TAURI__;
  if (!tauri || !tauri.core) {
    console.error('[FinderView] Tauri runtime (__TAURI__) not found.');
    return;
  }

  const { invoke, convertFileSrc } = tauri.core;
  const listen = tauri.event?.listen;

  async function safeInvoke(cmd, args) {
    try {
      return await invoke(cmd, args);
    } catch (err) {
      return { error: typeof err === 'string' ? err : (err?.message || String(err)) };
    }
  }

  function toMediaUrl(fullPath) {
    if (!fullPath) return '';
    if (typeof convertFileSrc === 'function') {
      return convertFileSrc(fullPath);
    }
    return 'file://' + encodeURI(fullPath).replace(/#/g, '%23');
  }

  window.api = {
    // ── Search & Disk Tools (Parallel Rust) ──
    search:         (dirPath, query)               => safeInvoke('fs_search', { dirPath, query }),
    smartScan:      (dirPath, filterType, opts)    => safeInvoke('fs_smart_scan', { dirPath, filterType, options: opts || null }),
    cleanDsStore:   (dirPath)                      => safeInvoke('fs_clean_ds_store', { dirPath }),
    diskBreakdown:  (dirPath)                      => safeInvoke('fs_disk_breakdown', { dirPath }),
    findDuplicates: (dirPath, maxDepth)            => safeInvoke('fs_find_duplicates', { dirPath, maxDepth: maxDepth ?? null }),
    contentSearch:  (dirPath, query, maxResults)   => safeInvoke('fs_content_search', { dirPath, query, maxResults: maxResults ?? null }),
    folderSize:     (dirPath)                      => invoke('fs_folder_size', { dirPath }).catch(() => null),
    fileSha256:     (filePath)                     => safeInvoke('fs_file_sha256', { filePath }),

    // ── Filesystem Operations (Async Rust) ──
    readdir:       (dirPath, includeHidden)    => safeInvoke('fs_readdir', { dirPath, includeHidden: includeHidden ?? null }),
    subdirs:       (dirPath)                   => invoke('fs_subdirs', { dirPath }).catch(() => []),
    stat:          (filePath)                  => safeInvoke('fs_stat', { filePath }),
    readText:      (filePath)                  => safeInvoke('fs_read_text', { filePath }),
    writeFile:     (filePath, content)         => safeInvoke('fs_write_file', { filePath, content }),
    rename:        (oldPath, newName)          => safeInvoke('fs_rename', { oldPath, newName }),
    copy:          (sourcePaths, destDir, conflictPolicy) => safeInvoke('fs_copy', { sourcePaths: Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths], destDir, conflictPolicy: conflictPolicy || null }),
    move:          (sourcePaths, destDir, conflictPolicy) => safeInvoke('fs_move', { sourcePaths: Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths], destDir, conflictPolicy: conflictPolicy || null }),
    checkConflicts:(sourcePaths, destDir)      => invoke('fs_check_conflicts', { sourcePaths: Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths], destDir }).catch(() => []),
    duplicate:     (sourcePaths)               => safeInvoke('fs_duplicate', { sourcePaths: Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths] }),
    extractArchive:(archivePath)               => safeInvoke('fs_extract_archive', { archivePath }),
    createFile:    (filePath)                  => safeInvoke('fs_create_file', { filePath }),
    createFolder:  (folderPath)                => safeInvoke('fs_create_folder', { folderPath }),
    delete:        (targetPaths)               => safeInvoke('fs_delete', { targetPaths: Array.isArray(targetPaths) ? targetPaths : [targetPaths] }),
    watchDir:      (dirPath)                   => safeInvoke('fs_watch_dir', { dirPath }),

    // ── macOS Native Actions ──
    trashItem:     (filePaths)                 => safeInvoke('fs_trash_item', { filePaths: Array.isArray(filePaths) ? filePaths : [filePaths] }),
    openTrash:     ()                          => safeInvoke('fs_open_trash'),
    emptyTrash:    ()                          => safeInvoke('fs_empty_trash'),
    openTerminal:  (dirPath)                   => safeInvoke('fs_open_terminal', { dirPath }),
    openEditor:    (filePath)                  => safeInvoke('fs_open_editor', { filePath }),
    compressZip:   (sourcePaths)               => safeInvoke('fs_compress_zip', { sourcePaths: Array.isArray(sourcePaths) ? sourcePaths : [sourcePaths] }),
    copyToClipboard: (text)                    => invoke('clipboard_write', { text }).catch(() => false),
    openFile:      (filePath)                  => safeInvoke('fs_open_file', { filePath }),
    getAlbumArt:   (filePath)                  => invoke('fs_get_album_art', { filePath }).catch(() => null),
    getHomeDirs:   ()                          => invoke('fs_get_home_dirs'),
    getiCloudPath: ()                          => invoke('fs_get_icloud_path').catch(() => null),
    getVolumes:    ()                          => invoke('fs_get_volumes').catch(() => []),
    getCloudDrives:()                          => invoke('fs_get_cloud_drives').catch(() => []),
    ejectVolume:   (volumePath)                => safeInvoke('fs_eject_volume', { volumePath }),
    openFolderDialog: ()                       => invoke('open_folder_dialog').catch(() => null),

    // ── Media Protocol & Path Helpers ──
    toMediaUrl,
    pathJoin:      (...args)                   => args.join('/').replace(/\/+/g, '/'),
    basename:      (p)                         => {
      const clean = String(p || '').replace(/\/+$/, '');
      if (!clean) return '';
      return clean.split('/').pop() || '';
    },
    dirname:       (p)                         => {
      const clean = String(p || '').replace(/\/+$/, '');
      if (!clean || !clean.includes('/')) return '/';
      const parts = clean.split('/');
      parts.pop();
      return parts.join('/') || '/';
    },

    // ── Windows & Native Menus ──
    newWindow:     (startPath)                 => invoke('new_window', { startPath: startPath || null }).catch(() => {}),
    closeWindow:   ()                          => invoke('close_window').catch(() => {}),
    showContextMenu: (opts)                    => invoke('show_context_menu', {
      opts: {
        canPaste: !!(opts && opts.canPaste),
        itemCount: Number(opts?.itemCount || 0),
        lang: opts?.lang || 'es',
        isArchive: !!opts?.isArchive,
        currentTag: opts?.currentTag || null,
      },
    }).catch(() => {}),

    // ── Events ──
    onNavigateTo: (callback) => {
      if (listen) listen('navigate-to', (ev) => callback(ev.payload));
    },
    onContextAction: (callback) => {
      if (listen) listen('context-menu-action', (ev) => callback(ev.payload));
    },
    onFsChanged: (callback) => {
      if (listen) listen('fs-changed', (ev) => callback(ev.payload));
    },
    onAppMenuAction: (callback) => {
      if (listen) listen('app-menu-action', (ev) => callback(ev.payload));
    },
    onNativeFileDrop: (callback) => {
      const webview = tauri.webview?.getCurrentWebview?.();
      if (webview && typeof webview.onDragDropEvent === 'function') {
        webview.onDragDropEvent((ev) => {
          if (ev?.payload?.type === 'drop' && Array.isArray(ev.payload.paths) && ev.payload.paths.length > 0) {
            callback(ev.payload.paths, ev.payload.position);
          }
        });
      }
    },
  };
})();
