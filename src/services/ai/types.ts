import type { CandidateProfile } from '../../types';

export type AIProviderType =
  | 'gemini'
  | 'openai'
  | 'anthropic'
  | 'groq'
  | 'mistral'
  | 'openrouter'
  | 'deepseek'
  | 'custom';

export interface AIProviderMeta {
  id: AIProviderType;
  name: string;
  defaultModel: string;
  availableModels: string[];
  placeholderKey: string;
  keyPrefix?: string;
  supportsCustomUrl?: boolean;
}

export const SUPPORTED_PROVIDERS: Record<AIProviderType, AIProviderMeta> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    defaultModel: 'gemini-1.5-flash',
    availableModels: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash'],
    placeholderKey: 'AIzaSy...',
    keyPrefix: 'AIza',
  },
  openai: {
    id: 'openai',
    name: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    availableModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
    placeholderKey: 'sk-proj-...',
    keyPrefix: 'sk-',
  },
  anthropic: {
    id: 'anthropic',
    name: 'Anthropic Claude',
    defaultModel: 'claude-3-5-haiku-20241022',
    availableModels: ['claude-3-5-haiku-20241022', 'claude-3-5-sonnet-20241022'],
    placeholderKey: 'sk-ant-api03-...',
    keyPrefix: 'sk-ant-',
  },
  groq: {
    id: 'groq',
    name: 'Groq',
    defaultModel: 'llama-3.1-8b-instant',
    availableModels: [
      'llama-3.1-8b-instant',
      'llama-3.3-70b-versatile',
      'deepseek-r1-distill-llama-70b',
      'mixtral-8x7b-32768',
      'gemma2-9b-it',
      'qwen/qwen3.8-27b',
    ],
    placeholderKey: 'gsk_...',
    keyPrefix: 'gsk_',
  },
  mistral: {
    id: 'mistral',
    name: 'Mistral AI',
    defaultModel: 'mistral-small-latest',
    availableModels: ['mistral-small-latest', 'mistral-large-latest', 'codestral-latest'],
    placeholderKey: 'mis_... / key',
  },
  openrouter: {
    id: 'openrouter',
    name: 'OpenRouter',
    defaultModel: 'google/gemini-2.0-flash-exp:free',
    availableModels: [
      'google/gemini-2.0-flash-exp:free',
      'meta-llama/llama-3.3-70b-instruct:free',
      'openai/gpt-4o-mini',
      'anthropic/claude-3.5-haiku',
    ],
    placeholderKey: 'sk-or-v1-...',
    keyPrefix: 'sk-or-',
  },
  deepseek: {
    id: 'deepseek',
    name: 'DeepSeek',
    defaultModel: 'deepseek-chat',
    availableModels: ['deepseek-chat', 'deepseek-reasoner'],
    placeholderKey: 'sk-...',
    keyPrefix: 'sk-',
  },
  custom: {
    id: 'custom',
    name: 'Custom / OpenAI-Compatible',
    defaultModel: 'default',
    availableModels: ['default'],
    placeholderKey: 'Bearer token or API key',
    supportsCustomUrl: true,
  },
};

export interface AIProviderConfig {
  provider: AIProviderType;
  apiKey: string;
  encryptedApiKey?: string;
  model: string;
  customBaseUrl?: string;
  updatedAt: string;
  isProbe?: boolean;
}

export interface StoredEncryptedAIConfig {
  provider: AIProviderType;
  encryptedApiKey: string;
  model: string;
  customBaseUrl?: string;
  updatedAt: string;
}

export interface TestConnectionResult {
  success: boolean;
  message: string;
  latencyMs?: number;
  verifiedModel?: string;
}

export interface AIEnhancementResult {
  profile: CandidateProfile;
  fallback: boolean;
  message: string;
  provider?: AIProviderType;
  model?: string;
}
