# Contributing to FinderView

Thank you for your interest in improving **FinderView**! We welcome bug reports, feature requests, and pull requests.

---

## 🛠️ Development Setup

1. **Install Prerequisites:**
   - [Rust Toolchain](https://rustup.rs/) (`rustc` 1.77+, `cargo`, `clippy`, `rustfmt`)
   - [Node.js](https://nodejs.org/) (v18+) for `@tauri-apps/cli` & security tests
   - Xcode Command Line Tools (`xcode-select --install`)

2. **Fork and clone the repository:**
   ```bash
   git clone https://github.com/Jraucog/finderview.git
   cd finderview
   ```

3. **Install Tauri CLI:**
   ```bash
   npm install
   ```

4. **Start in development mode:**
   ```bash
   npm start
   ```

---

## 🧪 Testing & Quality Checks

Before submitting a pull request, ensure all Rust, formatting, lint, and security tests pass:

```bash
# Rust formatting & Clippy strict lints
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings

# Frontend syntax check
node -c renderer/tauri-bridge.js && node -c renderer/app.js

# Run full Rust unit/integration + Security Audit suites
npm test
```

---

## 🔒 Security Guidelines

When writing code for FinderView:
- **Zero `unsafe` Rust**: Keep the Rust backend 100% safe without `unsafe` blocks or `.unwrap()` in production paths.
- **Never invoke a raw shell (`sh -c`, `bash -c`)**: Always use `std::process::Command::new(...)` with fixed argument vectors (`.args([...])`).
- **Protect system directories & sanitize filenames**: Route destructive filesystem ops through `security::is_protected_system_path` and `security::sanitize_filename`.
- **Least-privilege Tauri v2 capabilities**: Only declare minimal permissions in `src-tauri/capabilities/default.json`.
- **Sanitize HTML strings**: Always pass user/filesystem text through `escapeHTML()` before interpolating into `innerHTML`.

---

## 📜 Pull Request Guidelines

1. Create a feature branch (`git checkout -b feat/your-feature`).
2. Make concise, conventional commits (`feat:`, `fix:`, `refactor:`, `security:`).
3. Verify that tests and native macOS build succeed (`npm test && npm run build`).
4. Submit a PR against the `main` branch with a clear description of your changes.
