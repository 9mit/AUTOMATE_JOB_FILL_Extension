import fs from 'fs';
import path from 'path';

/**
 * Chromium strictly validates extension files (like content scripts and manifests) using base::IsStringUTF8.
 * Unlike basic UTF-8 decoders, Chromium's IsValidCharacter rejects Unicode non-characters:
 * - U+FDD0 through U+FDEF
 * - Code points ending in 0xFFFE or 0xFFFF up to 0x10FFFF (e.g. U+FFFF, U+1FFFE, U+1FFFF, etc.)
 *
 * Dependencies such as Dexie define `maxString = String.fromCharCode(65535)`.
 * During production minification, compilers (Rollup / Oxc / esbuild) constant-fold this into raw UTF-8 bytes (0xEF 0xBF 0xBF).
 * When Chrome loads the unpacked extension, base::IsStringUTF8 rejects the file with:
 * "Could not load file 'contentScript.js' for content script. It isn't UTF-8 encoded. Could not load manifest."
 *
 * This utility provides:
 * 1. An accurate simulator of Chromium's base::IsStringUTF8 and IsValidCharacter.
 * 2. A sanitizer that transforms non-character code points into standard JavaScript escape sequences (\uXXXX or \u{XXXXX}).
 * 3. A Vite / Rollup plugin that hooks generateBundle to sanitize code before files are written.
 * 4. A directory post-processor that guarantees every file in dist/ strictly passes Chromium validation.
 */

export const NON_CHARACTER_REGEX = /[\uFDD0-\uFDEF\uFFFE\uFFFF]|[\u{1FFFE}\u{1FFFF}\u{2FFFE}\u{2FFFF}\u{3FFFE}\u{3FFFF}\u{4FFFE}\u{4FFFF}\u{5FFFE}\u{5FFFF}\u{6FFFE}\u{6FFFF}\u{7FFFE}\u{7FFFF}\u{8FFFE}\u{8FFFF}\u{9FFFE}\u{9FFFF}\u{AFFFE}\u{AFFFF}\u{BFFFE}\u{BFFFF}\u{CFFFE}\u{CFFFF}\u{DFFFE}\u{DFFFF}\u{EFFFE}\u{EFFFF}\u{FFFFE}\u{FFFFF}\u{10FFFE}\u{10FFFF}]/gu;

/**
 * Replace Unicode non-characters with valid ASCII JS/JSON escape sequences.
 * Supplementary code points (planes 1-16) are encoded as UTF-16 surrogate pairs (\uXXXX\uYYYY)
 * to maintain strict compliance with both JavaScript and standard JSON (RFC 8259).
 */
export function sanitizeCodeForChromiumUtf8(code) {
  if (typeof code !== 'string') return code;
  return code.replace(NON_CHARACTER_REGEX, (ch) => {
    const cp = ch.codePointAt(0);
    if (cp === undefined) return ch;
    if (cp <= 0xFFFF) {
      return '\\u' + cp.toString(16).toUpperCase().padStart(4, '0');
    }
    const high = Math.floor((cp - 0x10000) / 0x400) + 0xD800;
    const low = ((cp - 0x10000) % 0x400) + 0xDC00;
    return '\\u' + high.toString(16).toUpperCase() + '\\u' + low.toString(16).toUpperCase();
  });
}

/**
 * Chromium base::IsStringUTF8 and IsValidCharacter validation.
 * Reference: chromium/src/base/strings/string_util.cc
 */
export function isChromiumValidUTF8(buffer) {
  if (buffer === null || buffer === undefined) {
    return { ok: false, reason: 'Buffer is null or undefined' };
  }
  if (!Buffer.isBuffer(buffer)) {
    try {
      buffer = Buffer.from(buffer);
    } catch (err) {
      return { ok: false, reason: `Failed to convert input to Buffer: ${err.message}` };
    }
  }
  let i = 0;
  const len = buffer.length;

  while (i < len) {
    let cp = -1;
    const b0 = buffer[i++];
    if (b0 < 0x80) {
      cp = b0;
    } else if ((b0 >> 5) === 0x06) {
      // 2-byte sequence
      if (b0 < 0xC2) return { ok: false, reason: `Overlong 2-byte sequence at byte ${i - 1}` };
      if (i >= len) return { ok: false, reason: `Truncated 2-byte sequence at byte ${i - 1}` };
      const b1 = buffer[i++];
      if ((b1 & 0xC0) !== 0x80) return { ok: false, reason: `Invalid continuation byte at byte ${i - 1}` };
      cp = ((b0 & 0x1F) << 6) | (b1 & 0x3F);
    } else if ((b0 >> 4) === 0x0E) {
      // 3-byte sequence
      if (i + 1 >= len) return { ok: false, reason: `Truncated 3-byte sequence at byte ${i - 1}` };
      const b1 = buffer[i++];
      const b2 = buffer[i++];
      if ((b1 & 0xC0) !== 0x80 || (b2 & 0xC0) !== 0x80) {
        return { ok: false, reason: `Invalid continuation byte in 3-byte sequence at byte ${i - 2}` };
      }
      if (b0 === 0xE0 && b1 < 0xA0) return { ok: false, reason: `Overlong 3-byte sequence at byte ${i - 3}` };
      if (b0 === 0xED && b1 >= 0xA0) return { ok: false, reason: `Surrogate in UTF-8 at byte ${i - 3}` };
      cp = ((b0 & 0x0F) << 12) | ((b1 & 0x3F) << 6) | (b2 & 0x3F);
    } else if ((b0 >> 3) === 0x1E) {
      // 4-byte sequence
      if (b0 > 0xF4) return { ok: false, reason: `Byte out of Unicode range (0x${b0.toString(16)}) at byte ${i - 1}` };
      if (i + 2 >= len) return { ok: false, reason: `Truncated 4-byte sequence at byte ${i - 1}` };
      const b1 = buffer[i++];
      const b2 = buffer[i++];
      const b3 = buffer[i++];
      if ((b1 & 0xC0) !== 0x80 || (b2 & 0xC0) !== 0x80 || (b3 & 0xC0) !== 0x80) {
        return { ok: false, reason: `Invalid continuation byte in 4-byte sequence at byte ${i - 3}` };
      }
      if (b0 === 0xF0 && b1 < 0x90) return { ok: false, reason: `Overlong 4-byte sequence at byte ${i - 4}` };
      if (b0 === 0xF4 && b1 > 0x8F) return { ok: false, reason: `Code point > 0x10FFFF at byte ${i - 4}` };
      cp = ((b0 & 0x07) << 18) | ((b1 & 0x3F) << 12) | ((b2 & 0x3F) << 6) | (b3 & 0x3F);
    } else {
      return { ok: false, reason: `Invalid UTF-8 leading byte (0x${b0.toString(16)}) at byte ${i - 1}` };
    }

    // Chromium IsValidCharacter check
    if (cp >= 0xD800 && cp <= 0xDFFF) {
      return { ok: false, reason: `Surrogate codepoint U+${cp.toString(16).toUpperCase()} at byte ${i - 1}` };
    }
    if (cp > 0x10FFFF) {
      return { ok: false, reason: `Codepoint U+${cp.toString(16).toUpperCase()} exceeds 0x10FFFF` };
    }
    if (cp >= 0xFDD0 && (cp <= 0xFDEF || (cp & 0xFFFE) === 0xFFFE)) {
      return { ok: false, reason: `Unicode non-character U+${cp.toString(16).toUpperCase()} rejected by Chromium IsValidCharacter at byte ${i - 1}` };
    }
  }

  return { ok: true };
}

/**
 * Vite / Rollup plugin to sanitize chunks and assets in memory before output
 */
export function chromiumUtf8Plugin() {
  return {
    name: 'chromium-utf8-sanitizer',
    generateBundle(options, bundle) {
      for (const [filename, item] of Object.entries(bundle)) {
        if (item.type === 'chunk' && typeof item.code === 'string') {
          item.code = sanitizeCodeForChromiumUtf8(item.code);
        } else if (item.type === 'asset') {
          if (typeof item.source === 'string') {
            item.source = sanitizeCodeForChromiumUtf8(item.source);
          } else if (item.source instanceof Uint8Array || Buffer.isBuffer(item.source)) {
            const str = Buffer.from(item.source).toString('utf8');
            const sanitized = sanitizeCodeForChromiumUtf8(str);
            if (str !== sanitized) {
              item.source = Buffer.from(sanitized, 'utf8');
            }
          }
        }
      }
    },
  };
}

/**
 * Recursively scans and sanitizes all text files in a target directory (e.g. dist/)
 * and validates that every file strictly passes Chromium's base::IsStringUTF8 check.
 */
export function validateAndSanitizeDist(distDirectory) {
  let sanitizedCount = 0;
  let totalFilesChecked = 0;

  function walk(dir) {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (['.js', '.mjs', '.cjs', '.json', '.html', '.css', '.svg'].includes(ext)) {
          totalFilesChecked++;
          const content = fs.readFileSync(fullPath, 'utf8');
          const sanitized = sanitizeCodeForChromiumUtf8(content);
          if (content !== sanitized) {
            fs.writeFileSync(fullPath, sanitized, 'utf8');
            sanitizedCount++;
          }

          const buf = fs.readFileSync(fullPath);
          const validation = isChromiumValidUTF8(buf);
          if (!validation.ok) {
            throw new Error(`Chromium UTF-8 validation failed for ${path.relative(distDirectory, fullPath)}: ${validation.reason}`);
          }
        }
      }
    }
  }

  walk(distDirectory);
  return { totalFilesChecked, sanitizedCount };
}
