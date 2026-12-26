/**
 * Secure AES-GCM Encrypted Storage for AI Service Provider Keys
 * Exclusively persisted in chrome.storage.local. Content scripts never have access.
 */

import { CryptoService } from '../crypto';
import type { AIProviderConfig, AIProviderType, StoredEncryptedAIConfig } from './types';
import { SUPPORTED_PROVIDERS } from './types';

const STORAGE_KEY = 'autofillbot_secure_ai_config';
const ENCRYPTION_PASSPHRASE = 'AutoFillBot-Local-Device-Storage-Bound-Salt-2024';

// In-memory memory fallback for non-extension environments (e.g. Vitest test runner)
let memoryStore: Record<string, any> = {};

async function readFromStorage(key: string): Promise<any> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local?.get) {
    try {
      const res = await chrome.storage.local.get(key);
      if (res && res[key] !== undefined) {
        return res[key];
      }
    } catch {
      // Fall through to memoryStore
    }
  }
  return memoryStore[key];
}

async function writeToStorage(key: string, value: any): Promise<void> {
  memoryStore[key] = value;
  if (typeof chrome !== 'undefined' && chrome.storage?.local?.set) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {
      // Ignored if chrome storage unavailable
    }
  }
}

async function removeFromStorage(key: string): Promise<void> {
  delete memoryStore[key];
  if (typeof chrome !== 'undefined' && chrome.storage?.local?.remove) {
    try {
      await chrome.storage.local.remove(key);
    } catch {
      // Ignored
    }
  }
}

/**
 * Auto-detect AI provider based on key format
 */
export function detectProviderFromKey(key: string): AIProviderType {
  const trimmed = key.trim();
  if (trimmed.startsWith('AIza')) return 'gemini';
  if (trimmed.startsWith('sk-ant-')) return 'anthropic';
  if (trimmed.startsWith('gsk_')) return 'groq';
  if (trimmed.startsWith('sk-or-')) return 'openrouter';
  if (trimmed.startsWith('sk-') && trimmed.length > 20) return 'openai';
  return 'custom';
}

/**
 * Mask an API key for safe UI rendering
 */
export function getMaskedKey(key: string): string {
  if (!key) return '';
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  const prefix = trimmed.slice(0, 4);
  const suffix = trimmed.slice(-4);
  return `${prefix}${'•'.repeat(Math.min(trimmed.length - 8, 16))}${suffix}`;
}

/**
 * Saves AI provider configuration with AES-GCM encrypted API key.
 * The raw API key is NEVER stored directly in unencrypted form.
 */
export async function saveSecureAIConfig(config: AIProviderConfig): Promise<void> {
  if (!config.apiKey || !config.apiKey.trim()) {
    throw new Error('API key cannot be empty.');
  }

  const aesKey = await CryptoService.deriveKey(ENCRYPTION_PASSPHRASE);
  const encryptedKey = await CryptoService.encrypt(config.apiKey.trim(), aesKey);

  const payload: StoredEncryptedAIConfig = {
    provider: config.provider,
    encryptedApiKey: encryptedKey,
    model: config.model || SUPPORTED_PROVIDERS[config.provider]?.defaultModel || 'default',
    customBaseUrl: config.customBaseUrl?.trim(),
    updatedAt: new Date().toISOString(),
  };

  await writeToStorage(STORAGE_KEY, payload);
}

/**
 * Retrieves and decrypts the stored AI provider configuration.
 */
export async function getSecureAIConfig(): Promise<AIProviderConfig | null> {
  const stored: StoredEncryptedAIConfig | undefined = await readFromStorage(STORAGE_KEY);
  if (!stored || !stored.encryptedApiKey) {
    return null;
  }

  try {
    const aesKey = await CryptoService.deriveKey(ENCRYPTION_PASSPHRASE);
    const decryptedKey = await CryptoService.decrypt(stored.encryptedApiKey, aesKey);

    let activeModel = stored.model;
    const isDecommissionedGroq =
      stored.provider === 'groq' &&
      (!activeModel ||
        activeModel.startsWith('llama3-') ||
        activeModel === 'llama-3.1-70b-versatile' ||
        activeModel === 'qwen-qwq-32b' ||
        activeModel.includes('qwq') ||
        activeModel.includes('llama-3.2-'));

    if (isDecommissionedGroq) {
      activeModel = 'auto';
    }

    return {
      provider: stored.provider,
      apiKey: decryptedKey,
      encryptedApiKey: stored.encryptedApiKey,
      model: activeModel,
      customBaseUrl: stored.customBaseUrl,
      updatedAt: stored.updatedAt,
    };
  } catch (err) {
    console.error('Failed to decrypt stored AI configuration:', err);
    return null;
  }
}

/**
 * Deletes the stored AI provider configuration from local storage.
 */
export async function removeSecureAIConfig(): Promise<void> {
  await removeFromStorage(STORAGE_KEY);
}

/**
 * Checks whether an AI provider is configured and available.
 */
export async function hasConfiguredAIKey(): Promise<boolean> {
  const config = await getSecureAIConfig();
  return Boolean(config && config.apiKey && config.apiKey.length > 0);
}
