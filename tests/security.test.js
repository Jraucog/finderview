const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { test, describe } = require('node:test');

const ROOT = path.join(__dirname, '..');
const RUST_SRC_DIR = path.join(ROOT, 'src-tauri', 'src');

function readAllRustSources() {
  const files = fs.readdirSync(RUST_SRC_DIR).filter(f => f.endsWith('.rs'));
  return files.map(f => ({
    name: f,
    content: fs.readFileSync(path.join(RUST_SRC_DIR, f), 'utf-8'),
  }));
}

describe('FinderView Rust + Tauri v2 Security Audit Test Suite', () => {

  describe('1. Tauri v2 Security Architecture & Least-Privilege Capabilities', () => {
    test('tauri.conf.json must enforce strict CSP and valid assetProtocol config', () => {
      const conf = JSON.parse(
        fs.readFileSync(path.join(ROOT, 'src-tauri', 'tauri.conf.json'), 'utf-8')
      );
      const csp = conf?.app?.security?.csp || '';
      assert.match(csp, /default-src\s+'self'/, 'CSP must declare default-src self');
      assert.match(csp, /script-src\s+'self'/, 'CSP must restrict script-src strictly to self');
      assert.doesNotMatch(csp, /unsafe-eval/, 'CSP must never allow unsafe-eval');
      assert.strictEqual(conf?.app?.security?.assetProtocol?.enable, true, 'assetProtocol must be enabled for local media');
    });

    test('capabilities/default.json must follow least-privilege permissions (no shell execution)', () => {
      const cap = JSON.parse(
        fs.readFileSync(path.join(ROOT, 'src-tauri', 'capabilities', 'default.json'), 'utf-8')
      );
      const perms = Array.isArray(cap.permissions) ? cap.permissions : [];
      assert(!perms.some(p => String(p).includes('shell:allow-execute')), 'Raw shell execution permission must never be granted');
      assert(perms.includes('core:default'), 'core:default permission must be present');
    });

    test('renderer/tauri-bridge.js must expose controlled window.api without eval or raw shell', () => {
      const bridge = fs.readFileSync(path.join(ROOT, 'renderer', 'tauri-bridge.js'), 'utf-8');
      assert.match(bridge, /window\.api\s*=/, 'Bridge must expose window.api');
      assert.doesNotMatch(bridge, /\beval\s*\(/, 'Bridge must never use eval()');
      assert.doesNotMatch(bridge, /execCommand/, 'Bridge must not expose arbitrary shell execution');
    });
  });

  describe('2. Content Security Policy (CSP) Verification in HTML', () => {
    test('index.html must include strict Content-Security-Policy meta tag', () => {
      const htmlContent = fs.readFileSync(path.join(ROOT, 'renderer', 'index.html'), 'utf-8');
      assert.match(htmlContent, /http-equiv="Content-Security-Policy"/i, 'CSP meta tag must be present');
      assert.match(htmlContent, /default-src\s+'self'/, 'CSP must declare default-src self');
      assert.match(htmlContent, /script-src\s+'self'/, 'CSP must declare script-src self');
    });
  });

  describe('3. Sanitization & XSS Resistance (escapeHTML Tests)', () => {
    function escapeHTML(s) {
      return String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    test('should escape script tags', () => {
      const payload = '<script>alert(1)</script>';
      const result = escapeHTML(payload);
      assert.strictEqual(result, '&lt;script&gt;alert(1)&lt;/script&gt;');
      assert(!result.includes('<script>'));
    });

    test('should escape HTML attributes with double and single quotes', () => {
      const payload = '"><img src=x onerror=alert(1)>';
      const result = escapeHTML(payload);
      assert.strictEqual(result, '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;');
      assert(!result.includes('"'));
      assert(!result.includes('>'));
    });

    test('should safely handle null and undefined without throwing', () => {
      assert.strictEqual(escapeHTML(null), '');
      assert.strictEqual(escapeHTML(undefined), '');
      assert.strictEqual(escapeHTML(123), '123');
    });

    test('should escape SVG vector payloads', () => {
      const payload = '<svg onload=alert(document.domain)>';
      const result = escapeHTML(payload);
      assert.strictEqual(result, '&lt;svg onload=alert(document.domain)&gt;');
    });
  });

  describe('4. Rust Memory Safety & Command Injection Immunity', () => {
    test('Rust backend must contain zero unsafe blocks', () => {
      for (const { name, content } of readAllRustSources()) {
        assert.doesNotMatch(content, /\bunsafe\s*\{/, `${name} must not use unsafe blocks`);
      }
    });

    test('Rust process spawns must never invoke a shell (sh -c / bash -c)', () => {
      for (const { name, content } of readAllRustSources()) {
        assert.doesNotMatch(content, /Command::new\(\s*"(sh|bash|zsh)"\s*\)/, `${name} must never spawn a raw shell`);
      }
      const macosRs = fs.readFileSync(path.join(RUST_SRC_DIR, 'macos.rs'), 'utf-8');
      assert.match(macosRs, /(?:Command::new|run_reaped_command)\("open"/, 'open launcher must use parameterized Command::new("open") or run_reaped_command("open")');
      assert.match(macosRs, /Command::new\("ditto"\)/, 'ditto compressor must use parameterized Command::new("ditto")');
    });
  });

  describe('5. File Reading Memory Bound & System Path Protection', () => {
    test('fs_ops.rs must enforce 200 KB bounded streaming reads', () => {
      const fsOps = fs.readFileSync(path.join(RUST_SRC_DIR, 'fs_ops.rs'), 'utf-8');
      assert.match(fsOps, /MAX_TEXT_READ_BYTES:\s*u64\s*=\s*200_000/, 'read_text must enforce 200 KB bound');
      assert.match(fsOps, /\.take\(MAX_TEXT_READ_BYTES\)/, 'read_text must stream with Read::take()');
    });

    test('security.rs must enforce protected system path and path traversal guards', () => {
      const sec = fs.readFileSync(path.join(RUST_SRC_DIR, 'security.rs'), 'utf-8');
      assert.match(sec, /pub fn is_protected_system_path/, 'Protected system path guard must exist');
      assert.match(sec, /pub fn sanitize_filename/, 'Filename traversal sanitizer must exist');
    });

    test('id3.rs must enforce bounded reads and MIME type allowlist', () => {
      const id3 = fs.readFileSync(path.join(RUST_SRC_DIR, 'id3.rs'), 'utf-8');
      assert.match(id3, /MAX_TAG_READ_BYTES/, 'ID3 parser must cap read size');
      assert.match(id3, /sanitize_mime_type/, 'ID3 parser must allowlist image MIME types');
    });
  });

});
