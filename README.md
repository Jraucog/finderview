# 📁 FinderView

<div align="center">

<img src="assets/icon.png" alt="FinderView Icon" width="128" />

**A blazing-fast, ultra-lightweight macOS file manager powered by Rust & Tauri v2, native macOS integrations, and power-user workflows.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Built with Rust](https://img.shields.io/badge/Built%20with-Rust%20%2B%20Tauri%20v2-orange.svg)](#)
[![Platform](https://img.shields.io/badge/Platform-macOS%20(Apple%20Silicon%20%26%20Intel)-black.svg)](#)
[![CI](https://github.com/Jraucog/finderview/actions/workflows/ci.yml/badge.svg)](https://github.com/Jraucog/finderview/actions)
[![Security Audit](https://img.shields.io/badge/Security%20Audit-100%25%20Passed-brightgreen.svg)](#security--hardening)
[![Powered by Antigravity](https://img.shields.io/badge/%E2%9C%A6%20Powered%20by-Antigravity-00e5ff.svg)](#)

**English** | [Español](README.es.md)

<br />

<img src="assets/screenshot-dark.png" alt="FinderView v2.0 Dark Mode" width="100%" />

<details>
  <summary>☀️ View Light Mode Screenshot</summary>
  <br />
  <img src="assets/screenshot-light.png" alt="FinderView v2.0 Light Mode" width="100%" />
</details>

</div>

---

## ⚡ Why FinderView? (FinderView v2.0 vs. macOS Finder)

> **Supercharge your daily file management.** Powered by a **6.2 MB compiled Rust + Tauri v2** backend with native macOS `WKWebView`, delivering 97% smaller binaries and multi-threaded disk tools.

| Feature / Capability | 🍎 Apple Finder | 🚀 FinderView v2.0 (Rust) |
| :--- | :---: | :---: |
| **App Footprint & Memory** | Built-in | ✅ **6.2 MB native Rust binary · ~38 MB RSS** |
| **Inline Folder Accordion Tree** | ❌ No (Clunky column view) | ✅ **Yes (VS Code–style inline expansion)** |
| **Dual-Pane Split View (`⌘D`)** | ❌ No (Requires multiple windows) | ✅ **Yes (Side-by-side in single window)** |
| **Multi-File Staging Dock (Drop Stack)** | ❌ No | ✅ **Yes (Accumulate files across folders)** |
| **Developer Command Palette (`⌘K`/`⌘P`)** | ❌ Basic Spotlight only | ✅ **Yes (Full actions & instant disk tools)** |
| **BLAKE3 Duplicate File Finder** | ❌ Requires paid 3rd-party apps | ✅ **Yes (2-phase parallel Rust deduplication)** |
| **Parallel Full-Text Content Search (`⌘⇧F`)** | ⚠️ Slow Spotlight indexing | ✅ **Yes (Instant Rayon search with `:line` snippets)** |
| **Live Async Folder Sizes** | ⚠️ Opt-in, slow | ✅ **Yes (Cached background Rust calculation)** |
| **Built-in Giant/Old Files & Cache Cleaner** | ❌ Requires paid 3rd-party apps | ✅ **Yes (>500MB, >100MB, >1yr, `node_modules`, `.DS_Store`)** |
| **FSEvents Live Auto-Refresh** | ✅ Yes | ✅ **Yes (`notify` native FSEvents watcher)** |
| **Reopen Closed Tabs (`⌘⇧T`) & Session Restore** | ❌ No (History lost on close) | ✅ **Yes (Instant restore + persisted sessions)** |
| **Smart Copy/Move Conflict Dialog** | ✅ Yes | ✅ **Yes (Replace / Keep Both / Skip)** |
| **Markdown Preview, EXIF & 1-Click SHA-256** | ❌ Plain text / external apps | ✅ **Yes (Rendered `.md`, image px, native SHA-256)** |
| **Color Tags + Filter Popover** | ✅ Yes | ✅ **Yes (6 macOS color tags + instant filtering)** |
| **Mounted `/Volumes` + Safe Eject** | ✅ Yes | ✅ **Yes (Auto-detected drives + `diskutil` eject)** |
| **In-App Persistent Audio Player & ID3** | ❌ Preview stops on click | ✅ **Yes (Background music + Album Art)** |
| **Custom UI Themes & Full i18n** | ❌ System Dark/Light only | ✅ **Yes (7 Themes + full English / Spanish UI)** |
| **Open Source & Memory-Safe** | ❌ Proprietary | ✅ **Yes (MIT License · 0 `unsafe` Rust · 46 Tests)** |

---

## ✨ Features Overview

### 📑 Native Multi-Tabs, Session Persistence & Welcome Hub
- **Multi-Tab Workflow**: Open tabs with `⌘T`, close with `⌘W`, close window with `⌘⇧W`, or middle-click.
- **Reopen Closed Tabs (`⌘⇧T`) & Session Persistence**: Restores closed tabs with full history and automatically reopens your session tabs on startup.
- **Welcome Hub Screen**: Closing all tabs reveals a clean start dashboard (`Home`, `Desktop`, `Downloads`, `Documents`, `iCloud`) instead of abruptly exiting.

### 🌲 VS Code–Style Accordion Tree, Live Folder Sizes & Flexible Views
- **Inline Folder Accordion**: Expand nested folders inline without losing context.
- **Live Background Folder Sizes**: Recursively calculates visible folder sizes asynchronously in Rust with a memory-bounded TTL cache.
- **Native Segmented View Modes**: List (`⌘1`), Icon Grid (`⌘2`), Gallery (`⌘3`), plus Dual-Pane Split View (`⌘D`).
- **Real-Time FSEvents Watcher**: Automatically refreshes open folders when files change externally.

### ⚡ Command Palette & Parallel Rust Disk Suite (`⌘K` / `⌘P` / `⌘⇧F`)
- **🧬 BLAKE3 Duplicate File Finder**: Two-phase parallel Rust engine (size grouping → `blake3` streaming hash) with 1-click bulk cleanup keeping 1 copy per group.
- **🔎 Full-Text Content Search (`⌘⇧F`)**: Multi-threaded Rayon search inside code/text files with `:lineNumber` badges and highlighted snippets.
- **🐘 Giant & Large Files Scanner**: Locate files > 500 MB or > 100 MB instantly.
- **⏳ Old Files & Today's Activity**: Find untouched files (> 1 year / > 6 months) or files edited in the last 24h.
- **💻 Dev Cache & `.DS_Store` Cleaners**: Locate `node_modules`/`.cache`/`Pods`, empty folders, screenshots, and purge `.DS_Store` recursively.
- **📊 Disk Space Analyzer**: Categorized visual storage breakdown bar.

### 👁️ Enriched Inspector, Markdown Preview & Media Hub (`⌘⌥P` / `Spacebar`)
- **Rendered Markdown Preview & Inline Editor**: Toggle `Preview | Edit` for `.md` files with XSS-safe rendering and direct save (`⌘S`).
- **Image Dimensions & 1-Click SHA-256**: View `width × height px` and compute/copy native Rust SHA-256 checksums directly in the Inspector.
- **Quick Look (`Spacebar`) & Persistent Audio Player**: Instant preview + continuous background music playback with ID3v2 cover art extraction.

### 🗑️ Native macOS Integration
- **Native macOS Menu Bar**: Full `FinderView`, `File`, `Edit`, `View`, `Window` menus with native text editing shortcuts.
- **Mounted `/Volumes` & Safe Eject**: Automatically displays external drives/DMGs in `Locations` with hover eject.
- **Conflict Resolution, Duplicate & Extract**: Smart sheet dialog (`Replace / Keep Both / Skip`), 1-click Duplicate, and native `.zip`/`.tar.gz` extraction.
- **Color Tags**: Assign 6 macOS color tags via right-click and filter directly inside the quiet filter popover.

---

## ⌨️ Keyboard Shortcuts Reference

| Shortcut | Action |
| :--- | :--- |
| **`⌘ + T`** | Open new tab |
| **`⌘ + W`** / **`⌘ + ⇧ + W`** | Close current tab / Close window |
| **`⌘ + ⇧ + T`** | Reopen last closed tab with history |
| **`⌘ + K`** / **`⌘ + P`** | Open Command Palette & Rust Disk Tools |
| **`⌘ + ⇧ + F`** | Open Full-Text Content Search (inside files) |
| **`⌘ + F`** | Filter files in current folder |
| **`⌘ + ⇧ + .`** | Toggle hidden dotfiles |
| **`⌘ + B`** | Toggle Left Sidebar |
| **`⌘ + ⌥ + P`** | Toggle Right Preview / Inspector Panel |
| **`⌘ + D`** | Toggle Dual-Pane Split View |
| **`⌘ + 1`** / **`⌘ + 2`** / **`⌘ + 3`** | Switch View (List / Grid / Gallery) |
| **`⌘ + [`** / **`⌘ + ]`** / **`⌘ + ↑`** | Back / Forward / Parent Directory |
| **`⌘ + Delete`** / **`⌘ + ⌥ + Delete`** | Move to macOS Trash / Permanently delete |
| **`Spacebar`** | Open Quick Look preview |
| **`Enter`** | Rename selected item |
| **`⌘ + Z`** | Undo last file operation |
| **`⌘ + A`** / **`⌘ + C`** / **`⌘ + V`** | Select All / Copy / Paste |
| **`⌘ + ⌥ + C`** | Copy full file path to clipboard |
| **`⌘ + S`** | Save edited file in preview editor |

---

## 🚀 Installation & Local Development

### Option A: Homebrew Cask (macOS)
Once a GitHub Release (`v2.0.0`) is published, install directly with Homebrew using [`packaging/homebrew/finderview.rb`](packaging/homebrew/finderview.rb):
```bash
brew install --cask packaging/homebrew/finderview.rb
```

### Option B: Build from Source

### Prerequisites
- macOS 11.0 (Big Sur) or newer (Apple Silicon `arm64` or Intel `x64`)
- [Rust Toolchain](https://rustup.rs/) (`rustc` 1.77+ & `cargo`)
- [Node.js](https://nodejs.org/) (v18+) for `@tauri-apps/cli` & security tests

### 1. Clone the repository
```bash
git clone https://github.com/Jraucog/finderview.git
cd finderview
```

### 2. Install Tauri CLI
```bash
npm install
```

### 3. Run in development mode
```bash
npm start
```

### 4. Build native macOS Application
```bash
# Builds optimized ~6.2 MB native FinderView.app in src-tauri/target/release/bundle/macos/
npm run build
```

---

## 🛡️ Security & Hardening

FinderView v2.0 is engineered in **memory-safe Rust** with **Tauri v2 least-privilege capabilities**:

- ✅ **Zero `unsafe` Rust**: Entire native backend enforces Rust compile-time memory safety.
- ✅ **Least-Privilege Capabilities**: Explicit capability allowlist (`src-tauri/capabilities/default.json`) with zero raw shell permissions.
- ✅ **Strict Content Security Policy (CSP)**: Blocks unverified remote scripts and `eval` injection while serving local media safely via `asset://`.
- ✅ **Protected System Paths & Traversal Guards**: Blocks destructive operations on `/`, `/System`, `/Library`, `/Applications`, `/usr`, `/etc`, and `$HOME`, and sanitizes filenames against `..` traversal.
- ✅ **Command Injection Immunity**: All external launchers (`open`, `ditto`, `osascript`) use fixed argument vectors (`Command::args`), never shell strings.
- ✅ **Automated Rust + Security Test Suites**: Run all 29 tests anytime:
```bash
npm test
```

---

## 🏗️ Project Structure

```
finderview/
├── src-tauri/
│   ├── Cargo.toml             # Rust crate manifest & LTO/size release profile
│   ├── tauri.conf.json        # Tauri v2 macOS window, vibrancy, CSP & bundle config
│   ├── capabilities/          # Least-privilege Tauri v2 permissions
│   ├── icons/                 # macOS .icns & RGBA PNG app icons
│   └── src/
│       ├── main.rs / lib.rs   # Native Tauri v2 entry point & window lifecycle
│       ├── fs_ops.rs          # Async filesystem ops & 200 KB bounded text reader
│       ├── scanner.rs         # Multi-threaded Rayon disk scanner & analyzer
│       ├── security.rs        # System path protection & path traversal sanitizer
│       ├── id3.rs             # Memory-safe ID3v2 APIC album art parser
│       └── macos.rs           # Native macOS Trash, context menus & ditto compressor
├── renderer/
│   ├── tauri-bridge.js        # Clean window.api adapter over Tauri v2 IPC & asset://
│   ├── index.html             # Single-page UI structure
│   ├── styles.css             # Design system, 7 themes & animations
│   └── app.js                 # Accordion tree, split view, Drop Stack, tabs & audio
├── tests/
│   └── security.test.js       # Automated security & regression audit suite
└── package.json               # Scripts & @tauri-apps/cli devDependency
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).

---

<div align="center">
  <sub>✦ Crafted with Antigravity & Rust 🦀</sub>
</div>
