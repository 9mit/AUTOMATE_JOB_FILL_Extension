import type { Plugin } from 'vite';

export const NON_CHARACTER_REGEX: RegExp;

export function sanitizeCodeForChromiumUtf8(code: string): string;

export function isChromiumValidUTF8(buffer: Buffer | Uint8Array | string | null | undefined): { ok: boolean; reason?: string };

export function chromiumUtf8Plugin(): Plugin;

export function validateAndSanitizeDist(distDirectory: string): { totalFilesChecked: number; sanitizedCount: number };
