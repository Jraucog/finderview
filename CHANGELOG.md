# Changelog

All notable changes to the **FinderView** project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.0.0] - 2026-12-20

### 🦀 Full Migration from Electron to Rust + Tauri v2

#### ⚡ Performance, Rust Tools & Memory Optimization
- Replaced Electron (Chromium + Node.js) with a compiled **Rust + Tauri v2** backend and macOS native `WKWebView`.
- Slashed app bundle size by **97%** (`198 MB` → `6.2 MB`) and lowered runtime memory to ~38 MB Rust RSS.
- Added 2-phase parallel **BLAKE3 Duplicate File Finder** (`fs_find_duplicates`) with 1-click safe cleanup keeping 1 copy per group.
- Added multi-threaded **Full-Text Content Search** (`⌘⇧F`, `fs_content_search`) with `:lineNumber` badges and highlighted snippets.
- Added **Async Background Folder Size Calculator** (`fs_folder_size`) with 60s TTL memory-bounded cache.
- Rewrote `fs_search`, `fs_smart_scan`, `fs_disk_breakdown`, and `fs_clean_ds_store` in multi-threaded Rust (`walkdir` + `rayon`).

#### 🍎 Native macOS Integration & Clean Finder UI
- Redesigned UI following native macOS Finder visual hierarchy (3 calm bars, native segmented view switcher, SF-Symbol–style sidebar SVGs, quiet filter popover, unified bottom bar).
- Added native macOS App Menu Bar, FSEvents live file watcher (`notify v7`), mounted `/Volumes` + safe `diskutil eject`, hidden files toggle (`⌘⇧.`), smart Copy/Move conflict sheet, Duplicate, and `.zip`/`.tar*` archive extraction.
- Enriched Inspector & Quick Look with XSS-safe **Markdown preview** (`Preview | Edit`), image pixel dimensions, and 1-click native **SHA-256** checksum.
- Added full ES/EN i18n, Color Tags, session persistence, native frosted-glass Toasts, HD Dark/Light README screenshots, and Homebrew Cask (`packaging/homebrew/finderview.rb`).

#### 🛡️ Security & Testing
- Zero `unsafe` blocks across the Rust backend; least-privilege Tauri v2 capabilities (`capabilities/default.json`).
- Protected system path guards, path traversal sanitization, 200 KB bounded streaming reads, and MIME-allowlisted ID3v2 album art parser.
- Expanded automated test suite to **46 tests** (**33 Rust** unit/integration tests + **13 Security Audit** tests).

---

## [1.0.0] - 2026-08-29

### 🎉 Initial Release of FinderView

#### ✨ Navigation & Workspace
- Multi-Tab management with instant restoration (`⌘⇧T`), hover-activated close buttons, and middle-click closing.
- Welcome Hub screen ("Selecciona una carpeta para comenzar") when closing all tabs.
- Accordion tree view with inline directory expansion.
- List, Grid, and Gallery view modes with compact density toggles.
- Dual-Pane split view (`⌘D`) for side-by-side file operations.
- Drop Stack floating dock for multi-file staging and batch actions.
- Full navigation history (`◀`, `▶`, `▲`) with `⌘[`, `⌘]`, and `⌘↑`.

#### ⚡ Command Palette & Disk Management (`⌘K` / `⌘P`)
- Search giant files (> 500 MB) and large files (> 100 MB).
- Search old files (> 365 days / > 180 days) and today's activity.
- Empty folders scanner and development cache cleaner (`node_modules`, `.cache`, `Pods`).
- Recursive `.DS_Store` purger.
- Interactive Disk Analyzer with categorized visual breakdown.

#### 👁️ Preview & Media Engine
- Quick Look modal preview (`Spacebar`).
- Persistent background audio player with playback controls and ID3v2 album art extractor.
- Inline code viewer and text editor with syntax highlighting and direct save (`⌘S`).
- Batch Renamer tool (Find & Replace, Prefix/Suffix, Auto-numbering).

#### 🛡️ Security & Performance
- Zero-trust Electron configuration (`contextIsolation: true`, `nodeIntegration: false`).
- Strict Content Security Policy (CSP).
- Command injection prevention via argument array parameterization.
- Automated security audit suite (`npm run test:security`) with 100% test coverage.

#### 🎨 Customization
- Built-in theme engine: Cosmic Antigravity, Goku Blue, Pink Pastel, Dark, Light, Cyberpunk, and Forest.
- Configurable sidebar sections with optional Recents and Most Frequent widgets.
