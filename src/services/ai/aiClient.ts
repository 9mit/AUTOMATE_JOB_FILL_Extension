/**
 * Direct HTTPS AI Client for Universal Multi-Provider Execution
 * Security Mandate: Calls are strictly dispatched DIRECTLY from the extension context
 * to the official provider endpoint. Zero intermediate proxies, zero analytics, zero external logging.
 */

import type { AIProviderConfig, TestConnectionResult } from './types';
import { SUPPORTED_PROVIDERS } from './types';

export const PROVIDER_FALLBACK_CASCADES: Record<string, string[]> = {
  groq: [
    'llama-3.1-8b-instant',
    'deepseek-r1-distill-llama-70b',
    'llama-3.3-70b-versatile',
    'mixtral-8x7b-32768',
    'gemma2-9b-it',
    'qwen/qwen3.8-27b',
  ],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-3.5-turbo'],
  anthropic: ['claude-3-5-haiku-20241022', 'claude-3-5-sonnet-20241022', 'claude-3-haiku-20240307'],
  gemini: ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro'],
  openrouter: [
    'google/gemini-2.0-flash-exp:free',
    'meta-llama/llama-3.3-70b-instruct:free',
    'openai/gpt-4o-mini',
  ],
  mistral: ['mistral-small-latest', 'mistral-large-latest', 'open-mistral-7b'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
};

export const DECOMMISSIONED_MODELS = [
  'llama3-8b-8192',
  'llama3-70b-8192',
  'llama-3.1-70b-versatile',
  'llama2',
  'qwen-qwq-32b',
  'qwen-2.5-32b',
  'qwen-2.5-coder-32b',
  'llama-3.2-1b-preview',
  'llama-3.2-3b-preview',
  'llama-3.2-11b-vision-preview',
  'llama-3.2-90b-vision-preview',
];

export class AIClient {
  /**
   * Filter and rank chat models returned by the provider's /models endpoint
   */
  static filterAndRankChatModels(provider: string, models: string[]): string[] {
    const isChatModel = (id: string): boolean => {
      const lower = id.toLowerCase();
      if (
        lower.includes('whisper') ||
        lower.includes('guard') ||
        lower.includes('embed') ||
        lower.includes('orpheus') ||
        lower.includes('tts') ||
        lower.includes('vision') ||
        lower.includes('moderation') ||
        lower.includes('transcribe') ||
        lower.includes('realtime') ||
        lower.includes('audio')
      ) {
        return false;
      }
      if (
        lower.includes('llama3-8b-8192') ||
        lower.includes('llama3-70b-8192') ||
        lower.includes('llama-3.1-70b-versatile') ||
        lower.includes('llama2')
      ) {
        return false;
      }
      return true;
    };

    const validModels = models.filter(isChatModel);

    if (provider === 'groq') {
      const GROQ_PRIORITY = [
        'llama-3.1-8b-instant',
        'llama-3.3-70b-versatile',
        'deepseek-r1-distill-llama-70b',
        'mixtral-8x7b-32768',
        'gemma2-9b-it',
        'qwen/qwen3.8-27b',
        'openai/gpt-oss-120b',
        'openai/gpt-oss-20b',
        'minimaxai/minimax-m2.7',
      ];
      return [
        ...GROQ_PRIORITY.filter(p => validModels.includes(p)),
        ...validModels.filter(m => !GROQ_PRIORITY.includes(m)),
      ];
    }

    if (provider === 'openai') {
      const OPENAI_PRIORITY = ['gpt-4o-mini', 'gpt-4o', 'gpt-4-turbo', 'gpt-3.5-turbo'];
      return [
        ...OPENAI_PRIORITY.filter(p => validModels.includes(p)),
        ...validModels.filter(m => !OPENAI_PRIORITY.includes(m)),
      ];
    }

    if (provider === 'gemini') {
      const GEMINI_PRIORITY = ['gemini-1.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro', 'gemini-1.5-flash-8b'];
      return [
        ...GEMINI_PRIORITY.filter(p => validModels.includes(p)),
        ...validModels.filter(m => !GEMINI_PRIORITY.includes(m)),
      ];
    }

    return validModels;
  }

  /**
   * Automatically discovers, probes, and identifies the best working running chat model
   * for the user's specific API key without any manual configuration or trial-and-error.
   */
  static async identifyAndVerifyRunningModel(
    config: AIProviderConfig
  ): Promise<{ success: boolean; model: string; message: string; latencyMs?: number }> {
    const { provider, apiKey } = config;
    if (!apiKey || !apiKey.trim()) {
      return { success: false, model: '', message: 'API key is missing.' };
    }

    const start = Date.now();

    // 1. Fetch available models authorized for this key
    let candidateModels: string[] = [];
    try {
      candidateModels = await this.fetchAvailableModels(config);
    } catch {}

    // 2. Rank and filter candidate chat models
    const rankedCandidates = this.filterAndRankChatModels(provider, candidateModels);

    // If config has a specific model chosen (other than 'auto'), test it first
    const testList: string[] = [];
    if (config.model && config.model !== 'auto' && config.model.trim()) {
      testList.push(config.model.trim());
    }
    for (const m of rankedCandidates) {
      if (!testList.includes(m)) {
        testList.push(m);
      }
    }

    // Fallback defaults if discovery returned nothing (e.g. offline or strict CORS)
    const defaults = PROVIDER_FALLBACK_CASCADES[provider] || [];
    for (const d of defaults) {
      if (!testList.includes(d)) {
        testList.push(d);
      }
    }

    // Filter out any decommissioned or retired models
    const activeTestList = testList.filter(
      m => !DECOMMISSIONED_MODELS.some(d => m.toLowerCase().includes(d.toLowerCase()))
    );

    // 3. Probe candidate models in order until one responds with 200 OK
    let lastError = '';
    for (const candidate of activeTestList) {
      try {
        const probeConfig: AIProviderConfig = {
          ...config,
          model: candidate,
          isProbe: true,
        };
        await this.executePrompt(probeConfig, 'Say hello', 'Respond with one word.');
        const latencyMs = Date.now() - start;
        return {
          success: true,
          model: candidate,
          message: `Identified and verified running model: ${candidate} (${latencyMs}ms).`,
          latencyMs,
        };
      } catch (err: any) {
        lastError = err?.message || 'Unknown error';
        const lower = lastError.toLowerCase();
        // If error is 401 Unauthorized or invalid API key, stop probing immediately
        if (lower.includes('invalid api key') || lower.includes('401') || lower.includes('unauthorized')) {
          return {
            success: false,
            model: candidate,
            message: `Authentication failed: ${lastError}`,
          };
        }
        // Otherwise continue to next model in the candidate list
      }
    }

    return {
      success: false,
      model: testList[0] || 'default',
      message: `Could not find an active model for this key. Last error: ${lastError}`,
    };
  }

  /**
   * Minimal request to test connection and validate the API key.
   * If the configured model is 'auto' or encounters a model access issue,
   * automatically searches and identifies an active running model.
   */
  static async testConnection(config: AIProviderConfig): Promise<TestConnectionResult> {
    const start = Date.now();
    try {
      if (!config.apiKey || !config.apiKey.trim()) {
        return { success: false, message: 'API key is missing.' };
      }

      const activeModel = config.model?.trim() || '';

      // If user selected 'auto' or left model blank, automatically identify and verify the running model
      if (!activeModel || activeModel === 'auto') {
        const identified = await this.identifyAndVerifyRunningModel(config);
        if (identified.success) {
          const providerName = SUPPORTED_PROVIDERS[config.provider]?.name || config.provider;
          return {
            success: true,
            message: `Successfully connected to ${providerName}! Identified active running model: ${identified.model} (${identified.latencyMs || 0}ms).`,
            latencyMs: identified.latencyMs,
            verifiedModel: identified.model,
          };
        } else {
          return {
            success: false,
            message: identified.message,
          };
        }
      }

      await this.executePrompt(config, 'Say hello', 'You are a test assistant. Answer in one word.');
      const latencyMs = Date.now() - start;

      const providerName = SUPPORTED_PROVIDERS[config.provider]?.name || config.provider;
      return {
        success: true,
        message: `Successfully connected to ${providerName} (${latencyMs}ms).`,
        latencyMs,
        verifiedModel: activeModel,
      };
    } catch (err: any) {
      const message = err?.message || 'Connection failed.';
      const lower = message.toLowerCase();
      const isModelAccessError =
        lower.includes('does not exist or you do not have access to it') ||
        lower.includes('model_not_found') ||
        lower.includes('decommissioned') ||
        lower.includes('invalid_model');

      // If error is specific to model availability (not an invalid key), auto-probe for an active running model
      if (isModelAccessError) {
        try {
          const autoRecovery = await this.identifyAndVerifyRunningModel({ ...config, model: 'auto' });
          if (autoRecovery.success) {
            const providerName = SUPPORTED_PROVIDERS[config.provider]?.name || config.provider;
            return {
              success: true,
              message: `Successfully connected to ${providerName}! Identified and verified active running model: ${autoRecovery.model}.`,
              latencyMs: autoRecovery.latencyMs,
              verifiedModel: autoRecovery.model,
            };
          }
        } catch {}
      }

      return {
        success: false,
        message,
        latencyMs: Date.now() - start,
      };
    }
  }

  /**
   * Resilient HTTP fetcher. Executes native fetch directly, but if running inside a Chrome extension
   * and direct fetch fails (e.g. extension page CORS restriction or tab network disconnection),
   * proxies the request through the background service worker using host_permissions.
   */
  static async safeFetch(url: string, init?: RequestInit): Promise<Response> {
    try {
      return await fetch(url, init);
    } catch (err: any) {
      if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
        try {
          const bgRes: any = await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(new Error('Background proxy fetch timed out')), 25000);
            chrome.runtime.sendMessage(
              {
                type: 'AUTOFILLBOT_PROXY_FETCH',
                payload: {
                  url,
                  options: {
                    method: init?.method,
                    headers: init?.headers,
                    body: init?.body,
                  },
                },
              },
              response => {
                clearTimeout(timeout);
                if (chrome.runtime.lastError) {
                  reject(new Error(chrome.runtime.lastError.message));
                } else {
                  resolve(response);
                }
              }
            );
          });

          if (bgRes && bgRes.success) {
            return new Response(bgRes.body, {
              status: bgRes.status,
              statusText: bgRes.statusText,
              headers: new Headers(bgRes.headers),
            });
          }
        } catch {
          // If proxy fails, fall through to rethrow original error
        }
      }
      throw err;
    }
  }

  /**
   * Dynamically queries the provider's /models endpoint to discover exactly which
   * models the user's specific API key is authorized to access.
   */
  static async fetchAvailableModels(config: AIProviderConfig): Promise<string[]> {
    const { provider, apiKey } = config;
    if (!apiKey || !apiKey.trim()) return [];

    try {
      if (provider === 'groq') {
        const res = await AIClient.safeFetch('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            const models = json.data
              .filter((m: any) => m && m.active !== false)
              .map((m: any) => m.id)
              .filter((id: string) =>
                id &&
                !id.includes('whisper') &&
                !id.includes('guard') &&
                !id.includes('embed') &&
                !id.includes('orpheus') &&
                !id.includes('tts') &&
                !id.includes('vision') &&
                !DECOMMISSIONED_MODELS.some(d => id.toLowerCase().includes(d.toLowerCase()))
              );
            if (models.length > 0) return models;
          }
        }
      } else if (provider === 'openai') {
        const res = await AIClient.safeFetch('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            const models = json.data
              .map((m: any) => m.id)
              .filter((id: string) =>
                id &&
                (id.startsWith('gpt-') || id.startsWith('o1') || id.startsWith('o3')) &&
                !id.includes('realtime') &&
                !id.includes('audio') &&
                !id.includes('tts') &&
                !id.includes('whisper')
              );
            if (models.length > 0) return models;
          }
        }
      } else if (provider === 'openrouter') {
        const res = await AIClient.safeFetch('https://openrouter.ai/api/v1/models', {
          headers: { Authorization: `Bearer ${apiKey.trim()}` },
        });
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.data)) {
            const models = json.data.map((m: any) => m.id).slice(0, 30);
            if (models.length > 0) return models;
          }
        }
      } else if (provider === 'gemini') {
        const res = await AIClient.safeFetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey.trim())}`);
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.models)) {
            const models = json.models
              .map((m: any) => m.name?.replace(/^models\//, ''))
              .filter((name: string) => name && name.includes('gemini') && !name.includes('embedding') && !name.includes('aqa'));
            if (models.length > 0) return models;
          }
        }
      }
    } catch {
      // Dynamic model discovery failed; return fallback list
    }
    return [];
  }

  /**
   * Universal execution entry point. Dispatches prompt to the appropriate provider driver.
   */
  static async executePrompt(
    config: AIProviderConfig,
    userPrompt: string,
    systemPrompt: string = 'You are a helpful resume and profile structured data assistant.'
  ): Promise<string> {
    let effectiveConfig = config;
    if (!config.model || config.model === 'auto') {
      try {
        const autoRes = await this.identifyAndVerifyRunningModel(config);
        if (autoRes.success && autoRes.model) {
          effectiveConfig = { ...config, model: autoRes.model };
        } else {
          effectiveConfig = {
            ...config,
            model: (PROVIDER_FALLBACK_CASCADES[config.provider] || [])[0] || 'default',
          };
        }
      } catch {
        effectiveConfig = {
          ...config,
          model: (PROVIDER_FALLBACK_CASCADES[config.provider] || [])[0] || 'default',
        };
      }
    }

    const { provider, apiKey, model, customBaseUrl } = effectiveConfig;

    switch (provider) {
      case 'gemini':
        return this.callGemini(apiKey, model, userPrompt, systemPrompt);

      case 'anthropic':
        return this.callAnthropic(apiKey, model, userPrompt, systemPrompt);

      case 'openai':
      case 'groq':
      case 'mistral':
      case 'openrouter':
      case 'deepseek':
      case 'custom':
        return this.callOpenAICompatible(provider, apiKey, model, userPrompt, systemPrompt, customBaseUrl, effectiveConfig.isProbe);

      default:
        throw new Error(`Unsupported AI provider: ${provider}`);
    }
  }

  /**
   * Google Gemini REST API (generativelanguage.googleapis.com)
   * With automatic model cascade on access/deprecation errors.
   */
  private static async callGemini(
    apiKey: string,
    model: string,
    userPrompt: string,
    systemPrompt: string
  ): Promise<string> {
    const candidates = [
      model?.trim() || 'gemini-1.5-flash',
      'gemini-2.0-flash',
      'gemini-1.5-pro',
      'gemini-1.5-flash-8b',
    ].filter(Boolean);

    let lastError = '';
    for (const activeModel of Array.from(new Set(candidates))) {
      const cleanKey = apiKey.trim();
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(activeModel)}:generateContent?key=${encodeURIComponent(cleanKey)}`;

      try {
        const response = await AIClient.safeFetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': cleanKey,
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemPrompt }],
            },
            contents: [
              {
                role: 'user',
                parts: [{ text: userPrompt }],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              maxOutputTokens: 4096,
            },
          }),
        });

        if (response.ok) {
          const data = await response.json();
          const candidate = data.candidates?.[0];
          const text = candidate?.content?.parts?.[0]?.text;
          if (text) return text;
        } else {
          const errorText = await response.text();
          let errorMsg = `Gemini API error (Status ${response.status})`;
          try {
            const errJson = JSON.parse(errorText);
            if (errJson.error?.message) {
              errorMsg = `Gemini: ${errJson.error.message}`;
            }
          } catch {}
          lastError = errorMsg;
          if (!errorMsg.toLowerCase().includes('not found') && !errorMsg.toLowerCase().includes('model')) {
            throw new Error(errorMsg);
          }
        }
      } catch (err: any) {
        lastError = err?.message || lastError;
        if (!err?.message?.toLowerCase().includes('model') && !err?.message?.toLowerCase().includes('not found')) {
          throw err;
        }
      }
    }
    throw new Error(lastError || 'Gemini model request failed.');
  }

  /**
   * Anthropic Claude Messages API (api.anthropic.com)
   * With automatic model cascade on access/deprecation errors.
   */
  private static async callAnthropic(
    apiKey: string,
    model: string,
    userPrompt: string,
    systemPrompt: string
  ): Promise<string> {
    const candidates = [
      model?.trim() || 'claude-3-5-haiku-20241022',
      'claude-3-5-sonnet-20241022',
      'claude-3-haiku-20240307',
    ].filter(Boolean);

    let lastError = '';
    for (const activeModel of Array.from(new Set(candidates))) {
      const cleanKey = apiKey.trim();
      const endpoint = 'https://api.anthropic.com/v1/messages';

      try {
        const response = await AIClient.safeFetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': cleanKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: JSON.stringify({
            model: activeModel,
            system: systemPrompt,
            max_tokens: 4096,
            temperature: 0.1,
            messages: [
              {
                role: 'user',
                content: userPrompt,
              },
            ],
          }),
        });

        if (response.ok) {
          const data = await response.json();
          const textBlock = data.content?.find((c: any) => c.type === 'text');
          if (textBlock && textBlock.text) {
            return textBlock.text;
          }
        } else {
          const errorText = await response.text();
          let errorMsg = `Anthropic API error (Status ${response.status})`;
          try {
            const errJson = JSON.parse(errorText);
            if (errJson.error?.message) {
              errorMsg = `Anthropic: ${errJson.error.message}`;
            }
          } catch {}
          lastError = errorMsg;
          if (!errorMsg.toLowerCase().includes('not_found') && !errorMsg.toLowerCase().includes('model')) {
            throw new Error(errorMsg);
          }
        }
      } catch (err: any) {
        lastError = err?.message || lastError;
        if (!err?.message?.toLowerCase().includes('model') && !err?.message?.toLowerCase().includes('not_found')) {
          throw err;
        }
      }
    }
    throw new Error(lastError || 'Anthropic model request failed.');
  }

  /**
   * OpenAI and OpenAI-compatible providers:
   * (OpenAI, Groq, Mistral, OpenRouter, DeepSeek, and Custom)
   * With robust multi-model fallback cascade on decommissioned or inaccessible models.
   */
  private static async callOpenAICompatible(
    provider: string,
    apiKey: string,
    model: string,
    userPrompt: string,
    systemPrompt: string,
    customBaseUrl?: string,
    isProbe?: boolean
  ): Promise<string> {
    let endpoint = '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (apiKey) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }

    let defaultModel = model?.trim() || '';

    switch (provider) {
      case 'openai':
        endpoint = 'https://api.openai.com/v1/chat/completions';
        defaultModel = defaultModel || 'gpt-4o-mini';
        break;

      case 'groq':
        endpoint = 'https://api.groq.com/openai/v1/chat/completions';
        defaultModel = defaultModel || 'llama-3.1-8b-instant';
        break;

      case 'mistral':
        endpoint = 'https://api.mistral.ai/v1/chat/completions';
        defaultModel = defaultModel || 'mistral-small-latest';
        break;

      case 'openrouter':
        endpoint = 'https://openrouter.ai/api/v1/chat/completions';
        defaultModel = defaultModel || 'google/gemini-2.0-flash-exp:free';
        headers['HTTP-Referer'] = 'https://autofillbot.local';
        headers['X-Title'] = 'AutoFillBot';
        break;

      case 'deepseek':
        endpoint = 'https://api.deepseek.com/chat/completions';
        defaultModel = defaultModel || 'deepseek-chat';
        break;

      case 'custom': {
        if (!customBaseUrl) {
          throw new Error('Custom Base URL is required for custom OpenAI-compatible endpoint.');
        }
        const cleanBase = customBaseUrl.trim().replace(/\/+$/, '');
        endpoint = cleanBase.endsWith('/chat/completions')
          ? cleanBase
          : `${cleanBase}/chat/completions`;
        defaultModel = defaultModel || 'default';
        break;
      }

      default:
        throw new Error(`Unknown OpenAI-compatible provider: ${provider}`);
    }

    const isJsonPrompt = /JSON|json|schema/i.test(systemPrompt) || /JSON|json|schema/i.test(userPrompt);
    const sendRequest = async (modelName: string, omitJsonMode: boolean = false) => {
      const requestPayload: any = {
        model: modelName,
        temperature: 0.1,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      };

      const isLlama = modelName.toLowerCase().includes('llama') && !modelName.toLowerCase().includes('deepseek');
      const supportsJsonMode = provider === 'openai' || (provider === 'groq' && isLlama);

      if (isJsonPrompt && supportsJsonMode && !isProbe && !omitJsonMode) {
        requestPayload.response_format = { type: 'json_object' };
      }

      if (isProbe) {
        requestPayload.max_tokens = 10;
      } else if (modelName.toLowerCase().includes('qwen')) {
        // Groq free tier enforces strict 1000 OTPM on qwen/qwen3.8-27b; cap to 850 tokens
        requestPayload.max_tokens = 850;
      } else if (provider === 'groq') {
        requestPayload.max_tokens = 2048;
      } else if (!requestPayload.max_tokens) {
        requestPayload.max_tokens = 4096;
      }

      let res = await AIClient.safeFetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(requestPayload),
      });

      // If provider rejects response_format with 400 Bad Request, immediately retry without response_format
      if (!res.ok && res.status === 400 && !omitJsonMode && requestPayload.response_format) {
        try {
          const errClone = res.clone();
          const errText = await errClone.text();
          if (errText.toLowerCase().includes('response_format') || errText.toLowerCase().includes('json_object')) {
            delete requestPayload.response_format;
            res = await AIClient.safeFetch(endpoint, {
              method: 'POST',
              headers,
              body: JSON.stringify(requestPayload),
            });
          }
        } catch {}
      }

      return res;
    };

    const sendWithRetry = async (model: string): Promise<Response> => {
      try {
        return await sendRequest(model);
      } catch (err: any) {
        if (err?.name === 'TypeError' || String(err?.message || '').toLowerCase().includes('fetch')) {
          await new Promise(r => setTimeout(r, 500));
          return await sendRequest(model);
        }
        throw err;
      }
    };

    let response: Response;
    try {
      response = await sendWithRetry(defaultModel);
    } catch (err: any) {
      if (provider === 'groq' && defaultModel.toLowerCase() !== 'llama-3.1-8b-instant') {
        try {
          response = await sendWithRetry('llama-3.1-8b-instant');
        } catch {
          throw err;
        }
      } else {
        throw err;
      }
    }

    if (!response.ok) {
      const errorText = await response.text();
      let errorMsg = `${provider.toUpperCase()} API error (Status ${response.status})`;
      try {
        const errJson = JSON.parse(errorText);
        if (errJson.error?.message || errJson.message) {
          errorMsg = `${errJson.error?.message || errJson.message}`;
        }
      } catch {}

      const lowerErrorText = errorText.toLowerCase();
      const lowerErrorMsg = errorMsg.toLowerCase();
      const isModelAccessError =
        lowerErrorText.includes('does not exist or you do not have access to it') ||
        lowerErrorText.includes('model_not_found') ||
        lowerErrorText.includes('decommissioned') ||
        lowerErrorText.includes('decommission') ||
        lowerErrorText.includes('deprecated') ||
        lowerErrorText.includes('no longer supported') ||
        lowerErrorText.includes('model_decommissioned') ||
        lowerErrorText.includes('invalid_model') ||
        lowerErrorText.includes('not found') ||
        lowerErrorMsg.includes('does not exist or you do not have access to it') ||
        lowerErrorMsg.includes('model_not_found') ||
        lowerErrorMsg.includes('decommissioned') ||
        lowerErrorMsg.includes('decommission') ||
        lowerErrorMsg.includes('deprecated') ||
        lowerErrorMsg.includes('no longer supported') ||
        lowerErrorMsg.includes('model_decommissioned') ||
        lowerErrorMsg.includes('invalid_model') ||
        (lowerErrorText.includes('does not exist') && lowerErrorText.includes('model')) ||
        (lowerErrorText.includes('do not have access') && lowerErrorText.includes('model')) ||
        (lowerErrorText.includes('not supported') && lowerErrorText.includes('model'));

      const isRateOrTokenLimit =
        response.status === 429 ||
        response.status === 413 ||
        lowerErrorText.includes('output tokens per minute') ||
        lowerErrorText.includes('otpm') ||
        lowerErrorText.includes('tokens exceed the enforced limit') ||
        lowerErrorText.includes('reduce max_tokens') ||
        lowerErrorText.includes('rate_limit_exceeded') ||
        lowerErrorText.includes('rate limit') ||
        lowerErrorText.includes('request too large') ||
        lowerErrorMsg.includes('output tokens per minute') ||
        lowerErrorMsg.includes('otpm') ||
        lowerErrorMsg.includes('tokens exceed the enforced limit') ||
        lowerErrorMsg.includes('reduce max_tokens') ||
        lowerErrorMsg.includes('rate_limit_exceeded') ||
        lowerErrorMsg.includes('rate limit') ||
        lowerErrorMsg.includes('request too large');

      const isRecoverableError = isModelAccessError || isRateOrTokenLimit;

      // If Groq model failed due to decommission, access limit, rate limit, or OTPM limit, cascade through fallback models
      if (!isProbe && provider === 'groq' && isRecoverableError && defaultModel.toLowerCase() !== 'llama-3.1-8b-instant') {
        const fallbackCandidates = (PROVIDER_FALLBACK_CASCADES.groq || [])
          .filter(m => m.toLowerCase() !== defaultModel.toLowerCase() && !DECOMMISSIONED_MODELS.some(d => m.toLowerCase().includes(d.toLowerCase())));

        let recovered = false;
        let lastRetryErrMsg = errorMsg;

        for (const candidate of fallbackCandidates) {
          try {
            const retryRes = await sendRequest(candidate);
            if (retryRes.ok) {
              response = retryRes;
              recovered = true;
              break;
            } else {
              const retryErrText = await retryRes.text();
              try {
                const retryJson = JSON.parse(retryErrText);
                if (retryJson.error?.message || retryJson.message) {
                  lastRetryErrMsg = `${retryJson.error?.message || retryJson.message}`;
                }
              } catch {}
            }
          } catch {}
        }

        if (!recovered) {
          // Dynamic live model discovery as ultimate safety net
          try {
            const liveModels = await this.fetchAvailableModels({ provider: 'groq', apiKey, model: 'auto', updatedAt: '' });
            const dynamicCandidates = this.filterAndRankChatModels('groq', liveModels).filter(
              m =>
                m.toLowerCase() !== defaultModel.toLowerCase() &&
                !fallbackCandidates.some(f => f.toLowerCase() === m.toLowerCase()) &&
                !DECOMMISSIONED_MODELS.some(d => m.toLowerCase().includes(d.toLowerCase()))
            );

            for (const liveCandidate of dynamicCandidates) {
              try {
                const retryRes = await sendRequest(liveCandidate);
                if (retryRes.ok) {
                  response = retryRes;
                  recovered = true;
                  break;
                }
              } catch {}
            }
          } catch {}
        }

        if (!recovered) {
          throw new Error(lastRetryErrMsg);
        }
      } else {
        throw new Error(errorMsg);
      }
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error(`${provider} returned an empty response.`);
    }

    return content;
  }
}
