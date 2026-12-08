// Upload checks: identify the format from magic bytes (never trust the
// declared type), read dimensions, and strip metadata before the bytes reach
// R2. Pure byte manipulation; no decoding or re-encoding.
//
// JPEG keeps APP0 (JFIF), APP2 ICC profiles and APP14 (Adobe) because they
// affect how colours render and carry nothing personal; every other APPn
// segment (EXIF, XMP, IPTC, ...) and comments are removed. Removing EXIF also
// drops the orientation flag, so sideways phone photos stay sideways; images
// shared through Telegram are already normalised.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

const EXT = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
export const extensionFor = (mime) => EXT[mime];

export function sniff(bytes) {
  if (bytes.length >= 8 && bytes[0] === 0x89 && ascii(bytes, 1, 3) === "PNG" && bytes[4] === 0x0d && bytes[5] === 0x0a) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") return "image/webp";
  if (bytes.length >= 6 && (ascii(bytes, 0, 6) === "GIF87a" || ascii(bytes, 0, 6) === "GIF89a")) return "image/gif";
  return null;
}

// Returns {mime, bytes, width, height}. Throws on anything it cannot parse.
export function processImage(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const mime = sniff(bytes);
  if (!mime) throw new Error("unsupported_format");
  const result = { png: stripPng, "jpeg": stripJpeg, webp: stripWebp, gif: readGif }[mime.slice(6)](bytes);
  if (!(result.width > 0 && result.height > 0)) throw new Error("no_dimensions");
  return { mime, ...result };
}

function ascii(bytes, offset, length) {
  return String.fromCharCode(...bytes.subarray(offset, offset + length));
}

const u16be = (b, o) => (b[o] << 8) | b[o + 1];
const u32be = (b, o) => ((b[o] << 24) >>> 0) + (b[o + 1] << 16) + (b[o + 2] << 8) + b[o + 3];
const u16le = (b, o) => b[o] | (b[o + 1] << 8);
const u24le = (b, o) => b[o] | (b[o + 1] << 8) | (b[o + 2] << 16);
const u32le = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;

function concat(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// --- PNG -------------------------------------------------------------------

const PNG_DROP = new Set(["tEXt", "zTXt", "iTXt", "eXIf", "tIME"]);

function stripPng(bytes) {
  const parts = [bytes.subarray(0, 8)];
  let offset = 8;
  let width = 0;
  let height = 0;
  for (;;) {
    if (offset + 12 > bytes.length) throw new Error("truncated_png");
    const length = u32be(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new Error("truncated_png");
    if (type === "IHDR") {
      width = u32be(bytes, offset + 8);
      height = u32be(bytes, offset + 12);
    }
    if (!PNG_DROP.has(type)) parts.push(bytes.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  return { bytes: concat(parts), width, height };
}

// --- JPEG ------------------------------------------------------------------

function keepJpegSegment(marker, bytes, dataStart) {
  if (marker === 0xfe) return false; // COM
  if (marker < 0xe0 || marker > 0xef) return true; // not APPn
  if (marker === 0xe0 || marker === 0xee) return true; // JFIF, Adobe
  if (marker === 0xe2) return ascii(bytes, dataStart, 11) === "ICC_PROFILE";
  return false;
}

function stripJpeg(bytes) {
  const parts = [bytes.subarray(0, 2)];
  let offset = 2;
  let width = 0;
  let height = 0;
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) throw new Error("bad_jpeg");
    let marker = bytes[offset + 1];
    while (marker === 0xff) marker = bytes[++offset + 1]; // fill bytes
    if (marker === 0xd9) {
      parts.push(bytes.subarray(offset, offset + 2));
      break;
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      parts.push(bytes.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 4 > bytes.length) throw new Error("truncated_jpeg");
    const length = u16be(bytes, offset + 2);
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) throw new Error("truncated_jpeg");
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof && !width) {
      height = u16be(bytes, offset + 5);
      width = u16be(bytes, offset + 7);
    }
    if (marker === 0xda) {
      // Start of scan: the rest is entropy-coded data plus later markers
      // (restart markers, more scans, EOI); copy it unchanged.
      parts.push(bytes.subarray(offset));
      break;
    }
    if (keepJpegSegment(marker, bytes, offset + 4)) parts.push(bytes.subarray(offset, end));
    offset = end;
  }
  return { bytes: concat(parts), width, height };
}

// --- WebP ------------------------------------------------------------------

function stripWebp(bytes) {
  const parts = [];
  let offset = 12;
  let width = 0;
  let height = 0;
  let vp8x = null;
  while (offset + 8 <= bytes.length) {
    const fourcc = ascii(bytes, offset, 4);
    const size = u32le(bytes, offset + 4);
    const end = offset + 8 + size + (size & 1);
    if (offset + 8 + size > bytes.length) throw new Error("truncated_webp");
    const data = offset + 8;
    if (fourcc === "VP8X") {
      width = u24le(bytes, data + 4) + 1;
      height = u24le(bytes, data + 7) + 1;
    } else if (fourcc === "VP8 " && !width) {
      width = u16le(bytes, data + 6) & 0x3fff;
      height = u16le(bytes, data + 8) & 0x3fff;
    } else if (fourcc === "VP8L" && !width) {
      const bits = u32le(bytes, data + 1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >>> 14) & 0x3fff) + 1;
    }
    if (fourcc !== "EXIF" && fourcc !== "XMP ") {
      const chunk = bytes.slice(offset, Math.min(end, bytes.length));
      if (fourcc === "VP8X") vp8x = chunk;
      parts.push(chunk);
    }
    offset = end;
  }
  if (vp8x) vp8x[8] &= ~(0x08 | 0x04); // clear the EXIF and XMP flags
  const body = concat(parts);
  const header = new Uint8Array(12);
  header.set(bytes.subarray(0, 12));
  const riffSize = body.length + 4;
  header[4] = riffSize & 0xff;
  header[5] = (riffSize >>> 8) & 0xff;
  header[6] = (riffSize >>> 16) & 0xff;
  header[7] = (riffSize >>> 24) & 0xff;
  return { bytes: concat([header, body]), width, height };
}

// --- GIF -------------------------------------------------------------------

function readGif(bytes) {
  if (bytes.length < 10) throw new Error("truncated_gif");
  return { bytes, width: u16le(bytes, 6), height: u16le(bytes, 8) };
}
