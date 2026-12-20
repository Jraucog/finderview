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

</div>

---

## ⚡ Why FinderView? (FinderView vs. macOS Finder)

> **Supercharge your daily file management.** Designed from the ground up for developers, designers, and power users who love macOS but need more control, speed, and modern tools.

| Feature / Capability | 🍎 Apple Finder | 🚀 FinderView Pro |
| :--- | :---: | :---: |
| **Inline Folder Accordion Tree** | ❌ No (Clunky column view) | ✅ **Yes (VS Code–style inline expansion)** |
| **Dual-Pane Split View (`⌘D`)** | ❌ No (Requires multiple windows) | ✅ **Yes (Side-by-side in single window)** |
| **Multi-File Staging Dock (Drop Stack)** | ❌ No | ✅ **Yes (Accumulate files across folders)** |
| **Developer Command Palette (`⌘K`/`⌘P`)** | ❌ Basic Spotlight only | ✅ **Yes (Full actions & instant disk tools)** |
| **Reopen Closed Tabs (`⌘⇧T`)** | ❌ No (Once closed, history lost) | ✅ **Yes (Instant restore with history)** |
| **Smart Welcome Hub on Tab Close** | ❌ Abruptly closes window | ✅ **Yes (Fast folder launcher dashboard)** |
| **Built-in Giant/Old Files Cleaner** | ❌ Requires paid 3rd-party apps | ✅ **Yes (>500MB, >100MB, >1yr, empty dirs)** |
| **Dev Cache & `node_modules` Purger** | ❌ No | ✅ **Yes (Instant junk scan & cleanup)** |
| **Interactive Disk Space Visualizer** | ❌ Basic storage list in Settings | ✅ **Yes (Categorized visual storage bar)** |
| **In-App Persistent Audio Player & ID3** | ❌ Preview stops on click | ✅ **Yes (Background music + Album Art)** |
| **Built-in Code & Text Editor (`⌘S`)** | ❌ Opens external app | ✅ **Yes (Syntax-highlighted inline editor)** |
| **Custom UI Themes** | ❌ System Dark/Light only | ✅ **Yes (7 Themes: Cosmic, Goku, Pink...)** |
| **Multilingual Support (i18n)** | System language | ✅ **Yes (English / Spanish switchable)** |
| **Open Source & Extensible** | ❌ Proprietary | ✅ **Yes (MIT License)** |

---

## ✨ Features Overview

### 📑 Native Multi-Tabs & Smart Session Hub
- **Multi-Tab Workflow**: Open tabs with `⌘T`, close with `⌘W`, or click with mouse wheel.
- **Reopen Closed Tabs (`⌘⇧T`)**: Seamlessly restore closed tabs with full back/forward navigation history.
- **Welcome Hub Screen**: Closing all tabs reveals a sleek start dashboard with quick-access folders (`Home`, `Desktop`, `Downloads`, `Documents`, `iCloud`) rather than abruptly exiting.

### 🌲 VS Code–Style Accordion Tree & Flexible Views
- **Inline Folder Accordion**: Expand nested folders inline without losing your place.
- **Multiple Layout Modes**:
  - **List View (`⌘1`)**: Detailed metadata columns (Name, Size, Modified Date).
  - **Icon Grid View (`⌘2`)**: High-density visual layout with instant image thumbnails.
  - **Gallery View (`⌘3`)**: Carousel-style hero media browser.
- **Compact Density Modes**: Toggle compact spacing for maximum information density in both the sidebar and file grid.

### 🪟 Dual-Pane Split View (`⌘D`)
- Compare directories side-by-side.
- Drag and drop files effortlessly between primary and secondary panes.

### 🗂️ Drop Stack Multi-File Accumulator
- Pin files from disparate folders into a floating Drop Stack dock.
- Move, copy, or batch rename accumulated files in a single drag-and-drop action.

### ⚡ Command Palette & Disk Management Suite (`⌘K` / `⌘P`)
- **🐘 Giant Files Scanner**: Locate files > 500 MB to recover storage instantly.
- **📦 Large Files Scanner**: Find files > 100 MB.
- **⏳ Old Files Scanner**: Detect files untouched for > 365 days or > 180 days for archiving.
- **✨ Today's Activity**: Filter files created or edited in the last 24 hours.
- **📸 Screenshot Finder**: Quickly organize all system screenshots.
- **📁 Empty Folder Cleaner**: Detect empty directories.
- **💻 Dev Cache Finder**: Locate bulky `node_modules`, `.cache`, `.pytest_cache`, and `Pods`.
- **🧹 .DS_Store Purger**: Recursively clean macOS `.DS_Store` junk files.
- **📊 Disk Space Analyzer**: Visual storage breakdown with interactive category charts (Videos, Images, Audio, Docs, Code, Archives).

### 👁️ In-App Preview & Media Hub (`⌘⌥P` / `Spacebar`)
- **Quick Look (`Spacebar`)**: Instant full-screen floating preview.
- **Persistent Global Audio Player**: Play audio files continuously in the background with cover art extraction (ID3v2 synchsafe parser).
- **Code & Text Editor**: Syntax-highlighted viewer and inline text editor with direct save (`⌘S`).

### 🗑️ Native macOS Trash Integration
- **Sidebar Trash Section**: Quick access to macOS Trash with drag-and-drop deletion.
- **Shortcuts**: `⌘ + Delete` to Trash, `⌘ + ⌥ + Delete` to permanently remove with confirmation.

### 🎨 Beautiful Themes
- **Cosmic Antigravity** (Cyan & Indigo gradient accents)
- **macOS Dark & Light**
- **Goku Blue** (God Ki Azure)
- **Pink Pastel** (Sakura)
- **Cyberpunk Neon & Forest Emerald**

---

## ⌨️ Keyboard Shortcuts Reference

| Shortcut | Action |
| :--- | :--- |
| **`⌘ + T`** | Open new tab |
| **`⌘ + W`** | Close current tab (or window if in Welcome Hub) |
| **`⌘ + ⇧ + T`** | Reopen last closed tab with history |
| **`⌘ + K`** / **`⌘ + P`** | Open Command Palette & Disk Tools |
| **`⌘ + B`** | Toggle Left Sidebar |
| **`⌘ + ⌥ + P`** | Toggle Right Preview / Editor Panel |
| **`⌘ + D`** | Toggle Dual-Pane Split View |
| **`⌘ + 1`** / **`⌘ + 2`** / **`⌘ + 3`** | Switch View (List / Grid / Gallery) |
| **`⌘ + [`** / **`⌘ + ]`** | Navigate History (Back / Forward) |
| **`⌘ + ↑`** | Navigate to Parent Directory (Up) |
| **`⌘ + Delete`** | Move selected items to macOS Trash |
| **`⌘ + ⌥ + Delete`** | Permanently delete selected items |
| **`Spacebar`** | Open Quick Look preview |
| **`Enter`** | Rename selected item |
| **`⌘ + A`** | Select all items |
| **`⌘ + C`** / **`⌘ + V`** | Copy and Paste items |
| **`⌘ + ⌥ + C`** | Copy full file path to clipboard |
| **`⌘ + S`** | Save edited file in preview editor |

---

## 🚀 Installation & Local Development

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
# Builds optimized native FinderView.app in src-tauri/target/release/bundle/macos/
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
