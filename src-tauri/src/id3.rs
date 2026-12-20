use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use std::fs::File;
use std::io::Read;
use std::path::Path;

const MAX_TAG_READ_BYTES: usize = 256 * 1024;

/// Safely parses an ID3v2 buffer in memory and returns the first APIC frame as a `data:<mime>;base64,...` URI.
/// Strictly bounds-checked with zero panics on malformed or truncated inputs.
pub fn parse_id3v2_album_art(buf: &[u8]) -> Option<String> {
    if buf.len() < 10 || &buf[0..3] != b"ID3" {
        return None;
    }

    let tag_size = ((buf[6] as usize & 0x7f) << 21)
        | ((buf[7] as usize & 0x7f) << 14)
        | ((buf[8] as usize & 0x7f) << 7)
        | (buf[9] as usize & 0x7f);

    let end_limit = (10usize.saturating_add(tag_size)).min(buf.len());
    let tags = buf.get(10..end_limit)?;

    let mut offset: usize = 0;
    while offset.saturating_add(10) <= tags.len() {
        let frame_id = tags.get(offset..offset + 4)?;
        if frame_id == [0, 0, 0, 0] {
            break;
        }

        let size_bytes: [u8; 4] = tags.get(offset + 4..offset + 8)?.try_into().ok()?;
        let frame_size = u32::from_be_bytes(size_bytes) as usize;
        if frame_size == 0 || frame_size > tags.len().saturating_sub(offset + 10) {
            break;
        }

        if frame_id == b"APIC" {
            let frame_data = tags.get(offset + 10..offset + 10 + frame_size)?;
            if let Some(uri) = parse_apic_frame(frame_data) {
                return Some(uri);
            }
        }

        offset = offset.saturating_add(10).saturating_add(frame_size);
    }

    None
}

fn parse_apic_frame(frame: &[u8]) -> Option<String> {
    let text_encoding = *frame.first()?;
    let mut pos = 1usize;

    // Null-terminated MIME type (ASCII)
    let mime_start = pos;
    while pos < frame.len() && frame[pos] != 0 {
        pos += 1;
    }
    if pos >= frame.len() {
        return None;
    }
    let raw_mime = std::str::from_utf8(frame.get(mime_start..pos)?).unwrap_or("");
    let mime = sanitize_mime_type(raw_mime);
    pos += 1; // skip null terminator

    // Picture type byte
    if pos >= frame.len() {
        return None;
    }
    pos += 1;

    // Description (null-terminated, 1 byte for ISO-8859-1/UTF-8, 2 bytes for UTF-16)
    if text_encoding == 0 || text_encoding == 3 {
        while pos < frame.len() && frame[pos] != 0 {
            pos += 1;
        }
        pos = pos.saturating_add(1);
    } else {
        while pos.saturating_add(1) < frame.len() && (frame[pos] != 0 || frame[pos + 1] != 0) {
            pos += 2;
        }
        pos = pos.saturating_add(2);
    }

    let img_data = frame.get(pos..)?;
    if img_data.is_empty() {
        return None;
    }

    Some(format!("data:{mime};base64,{}", STANDARD.encode(img_data)))
}

fn sanitize_mime_type(raw: &str) -> &str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "image/png" => "image/png",
        "image/webp" => "image/webp",
        "image/gif" => "image/gif",
        "image/jpeg" | "image/jpg" => "image/jpeg",
        _ => "image/jpeg",
    }
}

/// Reads at most 256 KB + 10 bytes from `file_path` and extracts embedded ID3v2 album art.
pub fn extract_album_art_from_file(file_path: &Path) -> Option<String> {
    let meta = std::fs::metadata(file_path).ok()?;
    if !meta.is_file() {
        return None;
    }

    let file = File::open(file_path).ok()?;
    let mut buf = Vec::with_capacity(4096);
    file.take((MAX_TAG_READ_BYTES + 10) as u64)
        .read_to_end(&mut buf)
        .ok()?;

    parse_id3v2_album_art(&buf)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn build_id3_with_apic(mime: &[u8], payload: &[u8]) -> Vec<u8> {
        let mut frame_body = Vec::new();
        frame_body.push(0x00); // ISO-8859-1 encoding
        frame_body.extend_from_slice(mime);
        frame_body.push(0x00); // mime null
        frame_body.push(0x03); // cover front
        frame_body.extend_from_slice(b"cover");
        frame_body.push(0x00); // desc null
        frame_body.extend_from_slice(payload);

        let mut frames = Vec::new();
        frames.extend_from_slice(b"APIC");
        frames.extend_from_slice(&(frame_body.len() as u32).to_be_bytes());
        frames.extend_from_slice(&[0x00, 0x00]); // flags
        frames.extend_from_slice(&frame_body);

        let total = frames.len();
        let header = [
            b'I',
            b'D',
            b'3',
            3,
            0,
            0,
            ((total >> 21) & 0x7f) as u8,
            ((total >> 14) & 0x7f) as u8,
            ((total >> 7) & 0x7f) as u8,
            (total & 0x7f) as u8,
        ];

        let mut out = Vec::new();
        out.extend_from_slice(&header);
        out.extend_from_slice(&frames);
        out
    }

    #[test]
    fn extracts_valid_png_apic_frame() {
        let fake_png = [0x89, 0x50, 0x4E, 0x47];
        let buf = build_id3_with_apic(b"image/png", &fake_png);
        let uri = parse_id3v2_album_art(&buf).expect("should extract APIC");
        assert!(uri.starts_with("data:image/png;base64,"));
        assert!(uri.ends_with(&STANDARD.encode(fake_png)));
    }

    #[test]
    fn sanitizes_suspicious_mime_type_to_jpeg() {
        let buf = build_id3_with_apic(b"text/html\"><script>", &[1, 2, 3]);
        let uri = parse_id3v2_album_art(&buf).expect("should sanitize mime");
        assert!(uri.starts_with("data:image/jpeg;base64,"));
    }

    #[test]
    fn safely_rejects_malformed_and_truncated_buffers() {
        assert!(parse_id3v2_album_art(&[]).is_none());
        assert!(parse_id3v2_album_art(b"NOT_ID3_HEADER").is_none());
        // Zero frame size should break cleanly without infinite loop
        let zero_frame = [
            b'I', b'D', b'3', 3, 0, 0, 0, 0, 0, 20, b'A', b'P', b'I', b'C', 0, 0, 0, 0, 0, 0,
        ];
        assert!(parse_id3v2_album_art(&zero_frame).is_none());
        // Huge overflowing frame size should break cleanly
        let huge_frame = [
            b'I', b'D', b'3', 3, 0, 0, 0, 0, 0, 20, b'A', b'P', b'I', b'C', 0xFF, 0xFF, 0xFF, 0xFF,
            0, 0,
        ];
        assert!(parse_id3v2_album_art(&huge_frame).is_none());
    }
}
