/**
 * Web Crypto API implementation for AutoFillBot local storage encryption
 */

const DEFAULT_SALT = new TextEncoder().encode('AutoFillBot-Candidate-Salt-V1');
const ITERATIONS = 100000;

export class CryptoService {
  /**
   * Derive an AES-GCM 256-bit CryptoKey from a user passphrase or local system key
   */
  static async deriveKey(passphrase: string, salt: Uint8Array = DEFAULT_SALT): Promise<CryptoKey> {
    const enc = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      enc.encode(passphrase),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );

    return crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: salt as BufferSource,
        iterations: ITERATIONS,
        hash: 'SHA-256',
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Encrypt a plaintext string using AES-GCM
   * Returns base64 formatted string containing IV + Ciphertext
   */
  static async encrypt(plaintext: string, key: CryptoKey): Promise<string> {
    const enc = new TextEncoder();
    const encoded = enc.encode(plaintext);
    const iv = crypto.getRandomValues(new Uint8Array(12));

    const ciphertext = await crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      key,
      encoded
    );

    const combined = new Uint8Array(iv.length + ciphertext.byteLength);
    combined.set(iv, 0);
    combined.set(new Uint8Array(ciphertext), iv.length);

    // Chunk conversion to avoid RangeError: Maximum call stack size exceeded on large payloads
    let binary = '';
    const chunkSize = 8192;
    for (let i = 0; i < combined.length; i += chunkSize) {
      const chunk = combined.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, Array.from(chunk));
    }

    return btoa(binary);
  }

  /**
   * Decrypt a base64 string produced by encrypt()
   */
  static async decrypt(encryptedBase64: string, key: CryptoKey): Promise<string> {
    const rawBinary = atob(encryptedBase64);
    const combined = new Uint8Array(rawBinary.length);
    for (let i = 0; i < rawBinary.length; i++) {
      combined[i] = rawBinary.charCodeAt(i);
    }

    const iv = combined.slice(0, 12);
    const data = combined.slice(12);

    const decrypted = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: iv,
      },
      key,
      data
    );

    return new TextDecoder().decode(decrypted);
  }

  /**
   * Simple hash for checking integrity or passwords without storing plain strings
   */
  static async sha256(message: string): Promise<string> {
    const msgBuffer = new TextEncoder().encode(message);
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
}
