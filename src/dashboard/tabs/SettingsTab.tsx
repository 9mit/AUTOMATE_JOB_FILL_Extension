import { useState, useEffect } from 'react';
import {
  Shield,
  Download,
  Upload,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Info,
  RotateCcw,
  X,
  Key,
  Eye,
  EyeOff,
  Sparkles,
  Trash2,
  RefreshCw,
  Server,
} from 'lucide-react';
import {
  db,
  clearAllUserData,
  resetAllInformation,
  getCandidateProfile,
  saveCandidateProfile,
  getAllDrafts,
  getAllSubmissions,
  restoreSubmissions,
  saveApplicationDraft,
} from '../../services/db';
import { CryptoService } from '../../services/crypto';
import type { CandidateProfile } from '../../types';
import {
  SUPPORTED_PROVIDERS,
  type AIProviderType,
  type AIProviderConfig,
  saveSecureAIConfig,
  getSecureAIConfig,
  removeSecureAIConfig,
  detectProviderFromKey,
  AIClient,
} from '../../services/ai';

interface Props {
  profile?: CandidateProfile;
  onProfileReset: () => void;
}

export default function SettingsTab({ onProfileReset }: Props) {
  const [encryptionPassphrase, setEncryptionPassphrase] = useState('');
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isResetting, setIsResetting] = useState(false);

  // AI Service Configuration State
  const [aiProvider, setAiProvider] = useState<AIProviderType>('gemini');
  const [apiKey, setApiKey] = useState('');
  const [selectedModel, setSelectedModel] = useState(SUPPORTED_PROVIDERS.gemini.defaultModel);
  const [isCustomModel, setIsCustomModel] = useState(false);
  const [customBaseUrl, setCustomBaseUrl] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [hasSavedConfig, setHasSavedConfig] = useState(false);
  const [isTestingAi, setIsTestingAi] = useState(false);
  const [isSavingAi, setIsSavingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [autoDetected, setAutoDetected] = useState<AIProviderType | null>(null);
  const [discoveredModels, setDiscoveredModels] = useState<string[]>([]);
  const [isIdentifyingModel, setIsIdentifyingModel] = useState(false);
  const [verifiedRunningModel, setVerifiedRunningModel] = useState<string | null>(null);

  // Load saved AI configuration on mount
  useEffect(() => {
    async function loadConfig() {
      try {
        const config = await getSecureAIConfig();
        if (config && config.apiKey) {
          setAiProvider(config.provider);
          setApiKey(config.apiKey);
          const meta = SUPPORTED_PROVIDERS[config.provider];
          let activeModel = config.model || meta?.defaultModel || 'default';

          // Auto-migrate decommissioned Groq models to auto-discovery
          if (
            config.provider === 'groq' &&
            (activeModel.startsWith('llama3-') ||
              activeModel === 'llama-3.1-70b-versatile' ||
              activeModel === 'qwen-qwq-32b' ||
              activeModel.includes('qwq') ||
              activeModel.includes('llama-3.2-'))
          ) {
            activeModel = 'auto';
          }

          setSelectedModel(activeModel);
          if (meta && meta.availableModels.length > 1 && !meta.availableModels.includes(activeModel) && activeModel !== 'auto') {
            setIsCustomModel(true);
          } else {
            setIsCustomModel(false);
          }
          setCustomBaseUrl(config.customBaseUrl || '');
          setHasSavedConfig(true);

          // Discover models available for this saved key and auto-verify active running model
          AIClient.fetchAvailableModels(config).then(models => {
            if (models.length > 0) setDiscoveredModels(models);
          }).catch(() => {});

          AIClient.identifyAndVerifyRunningModel(config).then(res => {
            if (res.success && res.model) {
              setVerifiedRunningModel(res.model);
              setSelectedModel(res.model);
              saveSecureAIConfig({
                ...config,
                model: res.model,
              }).catch(() => {});
            }
          }).catch(() => {});
        }
      } catch (err) {
        console.error('Failed to load secure AI config:', err);
      }
    }
    loadConfig();
  }, []);

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    setAiTestResult(null);

    // Auto-detect provider if pasting/typing key
    if (val.trim().length > 6) {
      const detected = detectProviderFromKey(val);
      const targetProvider = detected !== 'custom' ? detected : aiProvider;

      if (detected !== 'custom') {
        setAutoDetected(detected);
        setAiProvider(detected);
      }

      const defaultMod = SUPPORTED_PROVIDERS[targetProvider]?.defaultModel || 'default';
      const initialModel = selectedModel && selectedModel !== 'default' ? selectedModel : defaultMod;

      // Persist immediately on valid detected key
      saveSecureAIConfig({
        provider: targetProvider,
        apiKey: val.trim(),
        model: initialModel,
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      }).then(() => setHasSavedConfig(true)).catch(() => {});

      // Background automatic identification of active running model
      setIsIdentifyingModel(true);
      AIClient.identifyAndVerifyRunningModel({
        provider: targetProvider,
        apiKey: val.trim(),
        model: 'auto',
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      }).then(res => {
        if (res.success && res.model) {
          setVerifiedRunningModel(res.model);
          setSelectedModel(res.model);
          saveSecureAIConfig({
            provider: targetProvider,
            apiKey: val.trim(),
            model: res.model,
            customBaseUrl: customBaseUrl.trim() || undefined,
            updatedAt: new Date().toISOString(),
          }).then(() => setHasSavedConfig(true)).catch(() => {});
        }
      }).catch(() => {}).finally(() => {
        setIsIdentifyingModel(false);
      });
    } else {
      setAutoDetected(null);
    }
  };

  const handleAutoDetectRunningModel = async () => {
    if (!apiKey.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter an API key first.' });
      return;
    }

    setIsIdentifyingModel(true);
    setStatusMessage(null);
    try {
      const config: AIProviderConfig = {
        provider: aiProvider,
        apiKey: apiKey.trim(),
        model: 'auto',
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };

      const result = await AIClient.identifyAndVerifyRunningModel(config);
      if (result.success && result.model) {
        setVerifiedRunningModel(result.model);
        setSelectedModel(result.model);
        setIsCustomModel(false);
        await saveSecureAIConfig({
          ...config,
          model: result.model,
        });
        setHasSavedConfig(true);

        AIClient.fetchAvailableModels({ ...config, model: result.model }).then(models => {
          if (models.length > 0) setDiscoveredModels(models);
        }).catch(() => {});

        setStatusMessage({
          type: 'success',
          text: `Auto-identified and verified active running model: ${result.model} (${result.latencyMs || 0}ms). Ready!`,
        });
        setTimeout(() => setStatusMessage(null), 5000);
      } else {
        setStatusMessage({
          type: 'error',
          text: result.message || 'Could not auto-identify a working model for this key.',
        });
      }
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: err?.message || 'Failed to detect working model.',
      });
    } finally {
      setIsIdentifyingModel(false);
    }
  };

  const handleKeyBlur = async () => {
    if (apiKey.trim().length > 6) {
      try {
        const providerMeta = SUPPORTED_PROVIDERS[aiProvider] || SUPPORTED_PROVIDERS.gemini;
        const modelToUse = selectedModel.trim() || providerMeta.defaultModel || 'default';
        const config: AIProviderConfig = {
          provider: aiProvider,
          apiKey: apiKey.trim(),
          model: modelToUse,
          customBaseUrl: customBaseUrl.trim() || undefined,
          updatedAt: new Date().toISOString(),
        };
        await saveSecureAIConfig(config);
        setHasSavedConfig(true);
      } catch (err) {
        console.warn('Auto-save on blur failed:', err);
      }
    }
  };

  const handleProviderSelect = (provider: AIProviderType) => {
    setAiProvider(provider);
    setAutoDetected(null);
    const defModel = SUPPORTED_PROVIDERS[provider]?.defaultModel || 'default';
    setSelectedModel(defModel);
    setVerifiedRunningModel(null);
    setIsCustomModel(false);
    setAiTestResult(null);

    if (apiKey.trim().length > 6) {
      saveSecureAIConfig({
        provider,
        apiKey: apiKey.trim(),
        model: defModel,
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      }).then(() => setHasSavedConfig(true)).catch(() => {});

      setIsIdentifyingModel(true);
      AIClient.identifyAndVerifyRunningModel({
        provider,
        apiKey: apiKey.trim(),
        model: 'auto',
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      }).then(res => {
        if (res.success && res.model) {
          setVerifiedRunningModel(res.model);
          setSelectedModel(res.model);
          saveSecureAIConfig({
            provider,
            apiKey: apiKey.trim(),
            model: res.model,
            customBaseUrl: customBaseUrl.trim() || undefined,
            updatedAt: new Date().toISOString(),
          }).catch(() => {});
        }
      }).catch(() => {}).finally(() => {
        setIsIdentifyingModel(false);
      });
    }
  };

  const handleTestConnection = async () => {
    if (!apiKey.trim()) {
      setAiTestResult({ success: false, message: 'Please enter an API key before testing connection.' });
      return;
    }

    setIsTestingAi(true);
    setAiTestResult(null);

    try {
      const modelToUse = selectedModel.trim() || SUPPORTED_PROVIDERS[aiProvider]?.defaultModel || 'default';
      const testConfig: AIProviderConfig = {
        provider: aiProvider,
        apiKey: apiKey.trim(),
        model: modelToUse,
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };

      const result = await AIClient.testConnection(testConfig);
      setAiTestResult(result);

      if (result.success) {
        const finalModel = result.verifiedModel || modelToUse;
        setSelectedModel(finalModel);
        setVerifiedRunningModel(finalModel);
        const finalConfig: AIProviderConfig = {
          ...testConfig,
          model: finalModel,
        };
        // Automatically save verified working configuration
        await saveSecureAIConfig(finalConfig);
        setHasSavedConfig(true);
        // Discover accessible models dynamically
        AIClient.fetchAvailableModels(finalConfig).then(models => {
          if (models.length > 0) {
            setDiscoveredModels(models);
          }
        }).catch(() => {});
        setStatusMessage({
          type: 'success',
          text: `${SUPPORTED_PROVIDERS[aiProvider]?.name || 'AI'} verified with running model (${finalModel}). Saved automatically.`,
        });
        setTimeout(() => setStatusMessage(null), 4000);
      }
    } catch (err: any) {
      setAiTestResult({ success: false, message: err?.message || 'Connection test failed.' });
    } finally {
      setIsTestingAi(false);
    }
  };

  const handleSaveAIConfig = async () => {
    if (!apiKey.trim()) {
      setStatusMessage({ type: 'error', text: 'Please enter a valid API key.' });
      return;
    }

    setIsSavingAi(true);
    try {
      const providerMeta = SUPPORTED_PROVIDERS[aiProvider] || SUPPORTED_PROVIDERS.gemini;
      const modelToUse = selectedModel.trim() || providerMeta.defaultModel || 'default';
      const config: AIProviderConfig = {
        provider: aiProvider,
        apiKey: apiKey.trim(),
        model: modelToUse,
        customBaseUrl: customBaseUrl.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };

      await saveSecureAIConfig(config);
      setSelectedModel(modelToUse);
      if (providerMeta.availableModels.includes(modelToUse)) {
        setIsCustomModel(false);
      }
      setHasSavedConfig(true);
      setStatusMessage({
        type: 'success',
        text: `Configured ${providerMeta.name}. API key encrypted with AES-GCM and stored locally.`,
      });
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Failed to save AI configuration: ${err?.message || err}` });
    } finally {
      setIsSavingAi(false);
    }
  };

  const handleRemoveAIConfig = async () => {
    try {
      await removeSecureAIConfig();
      setApiKey('');
      setHasSavedConfig(false);
      setAiTestResult(null);
      setAutoDetected(null);
      setIsCustomModel(false);
      setSelectedModel(SUPPORTED_PROVIDERS[aiProvider]?.defaultModel || 'default');
      setStatusMessage({
        type: 'success',
        text: 'AI configuration and stored key removed completely.',
      });
      setTimeout(() => setStatusMessage(null), 3000);
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Failed to remove key: ${err?.message || err}` });
    }
  };

  const handleExportBackup = async () => {
    try {
      const p = await getCandidateProfile();
      const drafts = await getAllDrafts();
      const resumes = await db.resumes.toArray();
      const submissions = await getAllSubmissions();

      const exportData = {
        app: 'AutoFillBot',
        version: '1.0.1',
        exportedAt: new Date().toISOString(),
        profile: p,
        drafts,
        resumes,
        submissions,
      };

      let jsonString = JSON.stringify(exportData, null, 2);

      if (encryptionPassphrase) {
        const key = await CryptoService.deriveKey(encryptionPassphrase);
        const ciphertext = await CryptoService.encrypt(jsonString, key);
        jsonString = JSON.stringify({
          app: 'AutoFillBot-Encrypted-Backup',
          encrypted: true,
          payload: ciphertext,
          exportedAt: new Date().toISOString(),
        });
      }

      const blob = new Blob([jsonString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `autofillbot_backup_${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setStatusMessage({ type: 'success', text: 'Backup archive downloaded successfully.' });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Could not export backup: ${err?.message || err}` });
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      let parsed = JSON.parse(text);

      if (parsed.encrypted && parsed.payload) {
        if (!encryptionPassphrase) {
          throw new Error('This backup is password encrypted. Please enter your passphrase above before restoring.');
        }
        const key = await CryptoService.deriveKey(encryptionPassphrase);
        const decryptedJson = await CryptoService.decrypt(parsed.payload, key);
        parsed = JSON.parse(decryptedJson);
      }

      if (!parsed.profile) {
        throw new Error('This file is not a valid AutoFillBot backup archive.');
      }

      await clearAllUserData();
      await saveCandidateProfile(parsed.profile);

      if (Array.isArray(parsed.drafts)) {
        for (const draft of parsed.drafts) {
          await saveApplicationDraft(draft);
        }
      }

      if (Array.isArray(parsed.resumes)) {
        for (const r of parsed.resumes) {
          await db.resumes.put(r);
        }
      }

      if (Array.isArray(parsed.submissions)) {
        await restoreSubmissions(parsed.submissions);
      }

      onProfileReset();
      setStatusMessage({ type: 'success', text: 'Backup restored successfully. All candidate data is restored.' });
    } catch (err: any) {
      setStatusMessage({ type: 'error', text: `Could not restore backup: ${err?.message || err}` });
    }
  };

  const handleResetAllData = async () => {
    setIsResetting(true);
    try {
      await resetAllInformation();
      await removeSecureAIConfig();
      setApiKey('');
      setHasSavedConfig(false);
      onProfileReset();
      setShowResetConfirm(false);
      setStatusMessage({
        type: 'success',
        text: 'All information has been reset. Every field has been cleared and is now brand new.',
      });
    } catch (err: any) {
      setStatusMessage({
        type: 'error',
        text: `Could not reset information: ${err?.message || err}`,
      });
    } finally {
      setIsResetting(false);
    }
  };

  const currentProviderMeta = SUPPORTED_PROVIDERS[aiProvider] || SUPPORTED_PROVIDERS.gemini;

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200/80 pb-4">
        <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Settings & data governance</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure universal AI model providers, manage encrypted local backups, and data privacy.
        </p>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 font-medium ${
            statusMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-red-50 text-red-800 border-red-200'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Universal Multi-Provider AI Configuration Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600" strokeWidth={1.75} />
              <span>Universal AI service configuration</span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Connect Google Gemini, OpenAI, Claude, Groq, Mistral, OpenRouter, DeepSeek, or custom endpoints.
            </p>
          </div>
          {hasSavedConfig && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/70 shrink-0">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" strokeWidth={2} />
              <span>Key configured</span>
            </span>
          )}
        </div>

        {/* Security callout */}
        <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg text-[11px] text-slate-600 space-y-1">
          <div className="flex items-center gap-1.5 font-medium text-slate-800">
            <Shield className="w-3.5 h-3.5 text-teal-600" strokeWidth={2} />
            <span>Encrypted local storage security</span>
          </div>
          <p className="text-slate-500 leading-relaxed">
            Keys are encrypted with AES-GCM (256-bit) before writing to local storage. Content scripts on web pages never have access to your key. Requests are dispatched directly to the official provider endpoint with zero intermediate proxies.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {/* Provider Selection */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-slate-700">
              AI provider
            </label>
            <div className="relative">
              <select
                value={aiProvider}
                onChange={e => handleProviderSelect(e.target.value as AIProviderType)}
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              >
                {Object.values(SUPPORTED_PROVIDERS).map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            {autoDetected && (
              <span className="text-[10px] text-teal-700 font-medium block">
                Auto-detected provider: {SUPPORTED_PROVIDERS[autoDetected].name}
              </span>
            )}
            {apiKey.trim().length > 6 && detectProviderFromKey(apiKey) !== 'custom' && detectProviderFromKey(apiKey) !== aiProvider && (
              <div className="p-2.5 rounded-lg border border-amber-200 bg-amber-50/80 flex items-center justify-between text-xs text-amber-800">
                <span>
                  Key matches <strong>{SUPPORTED_PROVIDERS[detectProviderFromKey(apiKey)].name}</strong>.
                </span>
                <button
                  type="button"
                  onClick={() => handleProviderSelect(detectProviderFromKey(apiKey))}
                  className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-medium transition-colors"
                >
                  Switch to {SUPPORTED_PROVIDERS[detectProviderFromKey(apiKey)].name}
                </button>
              </div>
            )}
          </div>

          {/* Model Selection */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <label className="block text-[11px] font-medium text-slate-700">
                  Model name
                </label>
                {verifiedRunningModel && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" strokeWidth={2} />
                    <span>Verified: {verifiedRunningModel}</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoDetectRunningModel}
                  disabled={isIdentifyingModel || !apiKey.trim()}
                  className="inline-flex items-center gap-1 text-[10px] text-teal-600 hover:text-teal-700 font-medium disabled:opacity-40"
                  title="Query provider to auto-discover and test the active running model"
                >
                  <Sparkles className={`w-3 h-3 ${isIdentifyingModel ? 'animate-spin' : ''}`} strokeWidth={2} />
                  <span>{isIdentifyingModel ? 'Probing...' : 'Auto-detect model'}</span>
                </button>
                {isCustomModel && currentProviderMeta.availableModels.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomModel(false);
                      setSelectedModel(verifiedRunningModel || currentProviderMeta.defaultModel);
                    }}
                    className="text-[10px] text-teal-600 hover:text-teal-700 font-medium"
                  >
                    Choose standard model
                  </button>
                )}
              </div>
            </div>
            {currentProviderMeta.availableModels.length > 1 ? (
              <div className="space-y-1.5">
                <select
                  value={isCustomModel ? '__custom__' : selectedModel}
                  onChange={e => {
                    if (e.target.value === '__custom__') {
                      setIsCustomModel(true);
                      if (currentProviderMeta.availableModels.includes(selectedModel)) {
                        setSelectedModel('');
                      }
                    } else if (e.target.value === 'auto') {
                      setIsCustomModel(false);
                      setSelectedModel('auto');
                      handleAutoDetectRunningModel();
                    } else {
                      setIsCustomModel(false);
                      setSelectedModel(e.target.value);
                      if (apiKey.trim().length > 6) {
                        saveSecureAIConfig({
                          provider: aiProvider,
                          apiKey: apiKey.trim(),
                          model: e.target.value,
                          customBaseUrl: customBaseUrl.trim() || undefined,
                          updatedAt: new Date().toISOString(),
                        }).then(() => setHasSavedConfig(true)).catch(() => {});
                      }
                    }
                  }}
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                >
                  <option value="auto">
                    Auto-detect running model (Recommended {verifiedRunningModel ? `— verified: ${verifiedRunningModel}` : ''})
                  </option>
                  {discoveredModels.length > 0 ? (
                    <>
                      <optgroup label="Models authorized for your API key">
                        {discoveredModels.map(m => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Standard models">
                        {currentProviderMeta.availableModels
                          .filter(
                            m =>
                              !discoveredModels.includes(m) &&
                              m !== 'auto' &&
                              !m.startsWith('llama3-') &&
                              m !== 'llama-3.1-70b-versatile' &&
                              m !== 'qwen-qwq-32b' &&
                              !m.includes('qwq') &&
                              !m.includes('llama-3.2-')
                          )
                          .map(m => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                      </optgroup>
                    </>
                  ) : (
                    currentProviderMeta.availableModels
                      .filter(
                        m =>
                          m !== 'auto' &&
                          !m.startsWith('llama3-') &&
                          m !== 'llama-3.1-70b-versatile' &&
                          m !== 'qwen-qwq-32b' &&
                          !m.includes('qwq') &&
                          !m.includes('llama-3.2-')
                      )
                      .map(m => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))
                  )}
                  <option value="__custom__">Custom model name...</option>
                </select>
                {isCustomModel && (
                  <input
                    type="text"
                    value={selectedModel}
                    onChange={e => setSelectedModel(e.target.value)}
                    placeholder="Enter custom model identifier"
                    className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                    autoFocus
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                value={selectedModel}
                onChange={e => setSelectedModel(e.target.value)}
                placeholder="Model identifier (e.g. gpt-4o-mini, llama3)"
                className="w-full text-xs rounded-lg border border-slate-200 px-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            )}
            {aiProvider === 'groq' && (
              <p className="text-[10px] text-slate-500">
                llama-3.1-8b-instant is recommended and available on all Groq tiers.
              </p>
            )}
          </div>
        </div>

        {/* Custom Base URL (if custom provider) */}
        {aiProvider === 'custom' && (
          <div className="space-y-1.5">
            <label className="block text-[11px] font-medium text-slate-700">
              Custom OpenAI-compatible Base URL
            </label>
            <div className="relative">
              <Server className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
              <input
                type="text"
                value={customBaseUrl}
                onChange={e => setCustomBaseUrl(e.target.value)}
                placeholder="https://api.your-endpoint.com/v1"
                className="w-full text-xs rounded-lg border border-slate-200 pl-8 pr-3 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
              />
            </div>
            <span className="text-[10px] text-slate-400 block">
              Compatible with Ollama, vLLM, LocalAI, LM Studio, or private OpenAI-compatible endpoints.
            </span>
          </div>
        )}

        {/* API Key Input */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-slate-700">
            API key
          </label>
          <div className="relative">
            <Key className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type={showApiKey ? 'text' : 'password'}
              value={apiKey}
              onChange={e => handleKeyChange(e.target.value)}
              onBlur={handleKeyBlur}
              placeholder={`Enter ${currentProviderMeta.name} key (${currentProviderMeta.placeholderKey})`}
              className="w-full text-xs font-mono rounded-lg border border-slate-200 pl-8 pr-10 py-2 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
            />
            <button
              type="button"
              onClick={() => setShowApiKey(!showApiKey)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
              title={showApiKey ? 'Mask key' : 'Show key'}
            >
              {showApiKey ? (
                <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {/* Test Result Banner */}
        {aiTestResult && (
          <div
            className={`p-3 rounded-lg border text-xs flex items-center gap-2 font-medium ${
              aiTestResult.success
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-red-50 text-red-800 border-red-200'
            }`}
          >
            {aiTestResult.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />
            )}
            <span>{aiTestResult.message}</span>
          </div>
        )}

        {/* Actions Toolbar */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={handleSaveAIConfig}
            disabled={isSavingAi || !apiKey.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isSavingAi ? 'Saving...' : 'Save configuration'}</span>
          </button>

          <button
            type="button"
            onClick={handleTestConnection}
            disabled={isTestingAi || !apiKey.trim()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium border border-slate-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${isTestingAi ? 'animate-spin' : ''}`} strokeWidth={1.75} />
            <span>{isTestingAi ? 'Testing connection...' : 'Test connection'}</span>
          </button>

          {hasSavedConfig && (
            <button
              type="button"
              onClick={handleRemoveAIConfig}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-50 hover:bg-red-50 text-slate-600 hover:text-red-700 rounded-lg text-xs font-medium border border-slate-200 hover:border-red-200 transition-colors ml-auto"
            >
              <Trash2 className="w-3.5 h-3.5 text-red-500" strokeWidth={1.75} />
              <span>Remove key</span>
            </button>
          )}
        </div>
      </div>

      {/* Reset Information Setting */}
      <div className="rounded-xl border border-red-200/80 bg-red-50/40 p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-red-900 flex items-center gap-2">
              <RotateCcw className="w-3.5 h-3.5 text-red-600" strokeWidth={2} />
              <span>Reset all information & clear fields</span>
            </div>
            <p className="text-xs text-red-700 leading-relaxed max-w-xl">
              Permanently clear every field across your candidate profile, delete uploaded resumes, purge saved application drafts, remove AI keys, and reset storage to a completely blank state.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowResetConfirm(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Reset all information</span>
          </button>
        </div>
      </div>

      {/* Backup & Encryption Card */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
        <div>
          <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
            <Download className="w-4 h-4 text-teal-600" strokeWidth={1.75} />
            <span>Encrypted backup & restore</span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Export a local JSON snapshot of your candidate profile, resume entries, and application history.
          </p>
        </div>

        <div className="max-w-md space-y-2">
          <label className="block text-[11px] font-medium text-slate-600">
            Encryption passphrase (optional)
          </label>
          <div className="relative">
            <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" strokeWidth={1.75} />
            <input
              type="password"
              placeholder="Enter passphrase to encrypt your backup"
              value={encryptionPassphrase}
              onChange={e => setEncryptionPassphrase(e.target.value)}
              className="w-full text-xs rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
            />
          </div>
          <span className="text-[10px] text-slate-400 block">
            If set, your backup will be encrypted using AES-GCM (PBKDF2 100,000 iterations).
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5 pt-1">
          <button
            onClick={handleExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Download backup</span>
          </button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium border border-slate-200 cursor-pointer transition-colors">
            <Upload className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} />
            <span>Restore backup</span>
            <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
          </label>
        </div>
      </div>

      {/* Privacy Guarantees */}
      <div className="rounded-xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-3">
        <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
          <Shield className="w-4 h-4 text-slate-700" strokeWidth={1.75} />
          <span>Local privacy guarantees</span>
        </div>
        <ul className="text-xs text-slate-600 space-y-2 list-disc list-inside">
          <li><strong>Zero Remote Servers:</strong> Your resume, candidate profile, and draft answers remain stored exclusively on this device.</li>
          <li><strong>Exclusion of Sensitive Fields:</strong> AutoFillBot strictly never stores or prefills passwords, credit cards, or two-factor codes.</li>
          <li><strong>No Passive Tracking:</strong> Web browsing outside recognized job application forms is not monitored or recorded.</li>
          <li><strong>Candidate Control:</strong> AutoFillBot never executes automatic form submissions. You always review answers and submit manually.</li>
        </ul>
        <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-[11px] text-slate-500 flex items-start gap-2">
          <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" strokeWidth={1.75} />
          <span>Candidate data is stored using Chromium IndexedDB. Clearing browser storage will erase saved profiles.</span>
        </div>
      </div>

      {/* Reset Confirmation Modal */}
      {showResetConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2 text-red-600 font-semibold text-sm">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" strokeWidth={2} />
                <span>Reset all information & clear fields?</span>
              </div>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>
            <div className="text-xs text-slate-600 space-y-2 leading-relaxed">
              <p>
                This will immediately clear every field across AutoFillBot and permanently erase all saved data on this computer:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-500 pl-1">
                <li>Personal info (Name, Email, Phone, Location, Links)</li>
                <li>Education, Work Experience, Internships, Projects, and Skills</li>
                <li>Job Preferences and Common Question answers</li>
                <li>Uploaded resumes and parsed data</li>
                <li>Configured AI provider keys and credentials</li>
                <li>All saved application drafts and submission history</li>
              </ul>
              <p className="font-semibold text-red-700 pt-1">
                Every field will become completely blank and brand new. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={isResetting}
                onClick={() => setShowResetConfirm(false)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isResetting}
                onClick={handleResetAllData}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>{isResetting ? 'Resetting...' : 'Yes, reset everything'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
