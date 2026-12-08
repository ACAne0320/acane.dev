import assert from "node:assert/strict";
import { test } from "node:test";
import { processImage, sniff } from "./image.js";

const ascii = (s) => [...s].map((ch) => ch.charCodeAt(0));
const u32be = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u32le = (n) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const has = (bytes, s) => Buffer.from(bytes).includes(Buffer.from(s, "latin1"));

function pngChunk(type, data) {
  return [...u32be(data.length), ...ascii(type), ...data, 0, 0, 0, 0]; // CRC is not checked
}

test("png: drops text, EXIF and time chunks; reads IHDR", () => {
  const ihdr = [...u32be(640), ...u32be(480), 8, 6, 0, 0, 0];
  const png = new Uint8Array([
    0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a,
    ...pngChunk("IHDR", ihdr),
    ...pngChunk("tEXt", ascii("Author\0Shino")),
    ...pngChunk("eXIf", ascii("GPSDATA")),
    ...pngChunk("iCCP", ascii("icc")),
    ...pngChunk("IDAT", [1, 2, 3]),
    ...pngChunk("IEND", []),
  ]);
  const out = processImage(png);
  assert.equal(out.mime, "image/png");
  assert.equal(out.width, 640);
  assert.equal(out.height, 480);
  assert.ok(!has(out.bytes, "Author") && !has(out.bytes, "GPSDATA"));
  assert.ok(has(out.bytes, "iCCP") && has(out.bytes, "IDAT") && has(out.bytes, "IEND"));
});

function jpegSegment(marker, data) {
  const length = data.length + 2;
  return [0xff, marker, length >> 8, length & 255, ...data];
}

test("jpeg: drops EXIF/XMP/comments, keeps JFIF, ICC and scan data; reads SOF", () => {
  const jpeg = new Uint8Array([
    0xff, 0xd8,
    ...jpegSegment(0xe0, ascii("JFIF\0")),
    ...jpegSegment(0xe1, ascii("Exif\0\0GPS-SECRET")),
    ...jpegSegment(0xe1, ascii("http://ns.adobe.com/xap/1.0/\0XMP-SECRET")),
    ...jpegSegment(0xe2, ascii("ICC_PROFILE\0data")),
    ...jpegSegment(0xed, ascii("Photoshop 3.0 IPTC")),
    ...jpegSegment(0xfe, ascii("comment")),
    ...jpegSegment(0xc0, [8, 0x01, 0xe0, 0x02, 0x80, 3]), // 480 x 640
    ...jpegSegment(0xda, [0]),
    0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56,
    0xff, 0xd9,
  ]);
  const out = processImage(jpeg);
  assert.equal(out.mime, "image/jpeg");
  assert.equal(out.width, 640);
  assert.equal(out.height, 480);
  for (const secret of ["GPS-SECRET", "XMP-SECRET", "IPTC", "comment"]) assert.ok(!has(out.bytes, secret), secret);
  assert.ok(has(out.bytes, "JFIF") && has(out.bytes, "ICC_PROFILE"));
  assert.deepEqual([...out.bytes.slice(-9)], [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xd9]);
});

function webpChunk(type, data) {
  const pad = data.length & 1 ? [0] : [];
  return [...ascii(type), ...u32le(data.length), ...data, ...pad];
}

test("webp: drops EXIF/XMP chunks, clears VP8X flags, fixes RIFF size", () => {
  const vp8x = [0x08 | 0x04 | 0x10, 0, 0, 0, ...[0x7f, 0x02, 0x00], ...[0xdf, 0x01, 0x00]]; // 640 x 480, alpha + exif + xmp
  const chunks = [...webpChunk("VP8X", vp8x), ...webpChunk("VP8L", [0x2f, 0, 0, 0, 0]), ...webpChunk("EXIF", ascii("GPS")), ...webpChunk("XMP ", ascii("xmp!"))];
  const webp = new Uint8Array([...ascii("RIFF"), ...u32le(chunks.length + 4), ...ascii("WEBP"), ...chunks]);
  const out = processImage(webp);
  assert.equal(out.mime, "image/webp");
  assert.equal(out.width, 640);
  assert.equal(out.height, 480);
  assert.ok(!has(out.bytes, "EXIF") && !has(out.bytes, "XMP "));
  assert.equal(out.bytes[20], 0x10); // only the alpha flag remains
  const riff = out.bytes[4] | (out.bytes[5] << 8) | (out.bytes[6] << 16) | (out.bytes[7] << 24);
  assert.equal(riff, out.bytes.length - 8);
});

test("sniff: magic bytes decide, not names; junk is rejected", () => {
  assert.equal(sniff(new Uint8Array(ascii("GIF89a\x10\x00\x10\x00"))), "image/gif");
  assert.equal(processImage(new Uint8Array(ascii("GIF89a\x10\x00\x20\x00"))).height, 32);
  assert.equal(sniff(new Uint8Array(ascii("<svg onload=alert(1)>"))), null);
  assert.throws(() => processImage(new Uint8Array(ascii("<html>"))), /unsupported_format/);
  assert.throws(() => processImage(new Uint8Array([0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])), /truncated_png/);
});
