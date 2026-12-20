# Security Policy

The **FinderView** team takes application security and local system integrity seriously.

## Supported Versions

| Version | Supported          |
| ------- | ------------------ |
| 2.0.x (Rust + Tauri v2) | :white_check_mark: |
| 1.0.x (Electron legacy) | :x: |

## Reporting a Vulnerability

If you discover a security vulnerability within FinderView, please do **NOT** disclose it publicly via a GitHub issue.

Instead, please report the vulnerability privately:
1. Use GitHub's [Private Vulnerability Reporting](https://github.com/Jraucog/finderview/security/advisories/new) feature on this repository.
2. Or contact the maintainers directly with details, steps to reproduce, and potential impact.

### Security Architecture Principles
FinderView v2.0 enforces:
- Memory-safe **Rust** backend with **zero `unsafe` blocks**.
- Least-privilege **Tauri v2 capabilities** (`src-tauri/capabilities/default.json`) with no arbitrary shell permissions.
- Strict Content Security Policy (`CSP`) and safe `asset://` local media protocol.
- Protected system path guards and path traversal sanitization (`src-tauri/src/security.rs`).
- Parameterized process execution (`std::process::Command::args`) preventing command injection.
- Automated Rust + Security audit test suite on every commit (`npm test`).
