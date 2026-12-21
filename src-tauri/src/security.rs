use std::path::{Component, Path, PathBuf};
use thiserror::Error;

#[derive(Debug, Error)]
pub enum SecurityError {
    #[error("Acceso denegado a ruta protegida del sistema.")]
    ProtectedPath,
    #[error("Nombre de archivo inválido.")]
    InvalidFilename,
}

/// Normalizes lexical path components (`..`, `.`) without requiring the path to exist on disk.
pub fn normalize_lexical(path: &Path) -> PathBuf {
    let mut out = PathBuf::new();
    for comp in path.components() {
        match comp {
            Component::Prefix(p) => out.push(p.as_os_str()),
            Component::RootDir => out.push(comp.as_os_str()),
            Component::CurDir => {}
            Component::ParentDir => {
                out.pop();
            }
            Component::Normal(c) => out.push(c),
        }
    }
    if out.as_os_str().is_empty() {
        PathBuf::from(".")
    } else {
        out
    }
}

/// Returns `true` if `raw_path` targets a critical macOS system directory, root, or the user's home root.
pub fn is_protected_system_path(raw_path: &str) -> bool {
    if raw_path.trim().is_empty() || raw_path.contains('\0') {
        return true;
    }

    let path = Path::new(raw_path);
    let resolved = path
        .canonicalize()
        .unwrap_or_else(|_| normalize_lexical(path));

    if resolved.parent().is_none() {
        return true;
    }

    let protected_static: [&str; 14] = [
        "/",
        "/System",
        "/Library",
        "/Applications",
        "/usr",
        "/bin",
        "/sbin",
        "/etc",
        "/var",
        "/private",
        "/private/etc",
        "/private/var",
        "/Users",
        "/Volumes",
    ];

    if let Some(s) = resolved.to_str() {
        if protected_static.contains(&s) {
            return true;
        }
    }

    if let Some(home) = dirs::home_dir() {
        let home_resolved = home.canonicalize().unwrap_or(home);
        if resolved == home_resolved {
            return true;
        }
    }

    false
}

/// Validates and extracts a safe single path component (no traversal, separators, or NUL bytes).
pub fn sanitize_filename(name: &str) -> Result<String, SecurityError> {
    if name.is_empty() || name.contains('\0') {
        return Err(SecurityError::InvalidFilename);
    }

    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(SecurityError::InvalidFilename);
    }

    // Reject path separators explicitly to prevent path traversal attempts
    if trimmed.contains('/') || trimmed.contains('\\') {
        return Err(SecurityError::InvalidFilename);
    }

    Ok(trimmed.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protects_critical_macos_directories() {
        assert!(is_protected_system_path("/"));
        assert!(is_protected_system_path("/System"));
        assert!(is_protected_system_path("/Applications"));
        assert!(is_protected_system_path("/Library"));
        assert!(is_protected_system_path("/usr"));
        assert!(is_protected_system_path("/etc"));
        assert!(is_protected_system_path("/System/.."));
        assert!(is_protected_system_path(""));
        assert!(is_protected_system_path("/tmp/foo\0bar"));
    }

    #[test]
    fn protects_var_private_var_and_users_roots() {
        assert!(is_protected_system_path("/var"));
        assert!(is_protected_system_path("/private/var"));
        assert!(is_protected_system_path("/Users"));
        assert!(is_protected_system_path("/Users/"));
        assert!(is_protected_system_path("/private/var/"));
    }

    #[test]
    fn protects_user_home_root() {
        if let Some(home) = dirs::home_dir() {
            assert!(is_protected_system_path(&home.to_string_lossy()));
        }
    }

    #[test]
    fn allows_normal_user_subpaths() {
        assert!(!is_protected_system_path(
            "/tmp/finderview_test_dir/file.txt"
        ));
        if let Some(home) = dirs::home_dir() {
            let sub = home.join("Downloads").join("example.txt");
            assert!(!is_protected_system_path(&sub.to_string_lossy()));
        }
    }

    #[test]
    fn sanitize_filename_blocks_traversal() {
        assert!(sanitize_filename("../evil.txt").is_err());
        assert!(sanitize_filename("..").is_err());
        assert!(sanitize_filename(".").is_err());
        assert!(sanitize_filename("sub/file.txt").is_err());
        assert!(sanitize_filename("sub\\file.txt").is_err());
        assert!(sanitize_filename("bad\0name").is_err());
        assert!(sanitize_filename("   ").is_err());
    }

    #[test]
    fn sanitize_filename_accepts_valid_names() {
        assert_eq!(
            sanitize_filename("report 2026.pdf").unwrap(),
            "report 2026.pdf"
        );
        assert_eq!(sanitize_filename("  notes.md  ").unwrap(), "notes.md");
    }
}
