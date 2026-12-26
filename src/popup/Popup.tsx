import { sendToApplicationTab } from '../services/extensionMessaging';
import { useEffect, useState } from 'react';
import {
  FileText,
  ShieldCheck,
  RefreshCw,
  ExternalLink,
  HelpCircle,
  Settings,
  Sparkles,
  Zap,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
} from 'lucide-react';
import {
  getCandidateProfile,
  getAllDrafts,
  getAllSubmissions,
  deleteMockApplications,
  deleteDuplicateApplications,
  countUniqueApplies,
  STORAGE_KEYS,
  isExcludedDomain,
  isSiteEnabledForUrl,
  setSiteEnabledForDomain,
  type ApplicationSubmission,
} from '../services/db';
import type { CandidateProfile, ApplicationDraft } from '../types';

export default function Popup() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [isSiteEnabled, setIsSiteEnabled] = useState(false);
  const [activeTabInfo, setActiveTabInfo] = useState<{
    url?: string;
    title?: string;
    portalName?: string;
    isSupported?: boolean;
    fieldsDetected?: number;
    draftSaved?: number;
    tabId?: number;
  }>({});
  const [drafts, setDrafts] = useState<ApplicationDraft[]>([]);
  const [submissions, setSubmissions] = useState<ApplicationSubmission[]>([]);
  const [isFastFilling, setIsFastFilling] = useState(false);
  const [noticeMessage, setNoticeMessage] = useState<{ type: 'info' | 'error'; text: string } | null>(null);

  function detectPortalName(url: string, fields: number): string {
    const lower = url.toLowerCase();
    if (lower.includes('careers.jio.com') || lower.includes('jio.com')) return 'Jio Careers';
    if (lower.includes('greenhouse.io')) return 'Greenhouse';
    if (lower.includes('lever.co')) return 'Lever';
    if (lower.includes('workday') || lower.includes('myworkdayjobs')) return 'Workday';
    if (lower.includes('docs.google.com/forms')) return 'Google Forms';
    if (lower.includes('forms.office.com')) return 'Microsoft Forms';
    if (lower.includes('smartrecruiters')) return 'SmartRecruiters';
    if (lower.includes('taleo.net')) return 'Taleo';
    if (lower.includes('icims.com')) return 'iCIMS';
    if (lower.includes('turbohire.co')) return 'TurboHire';
    return fields > 0 ? 'Job Application Form' : 'Active Tab';
  }

  useEffect(() => {
    async function init() {
      try {
        const p = await getCandidateProfile();
        setProfile(p);

        await deleteMockApplications();
        await deleteDuplicateApplications();
        const d = await getAllDrafts();
        setDrafts(d);

        const s = await getAllSubmissions();
        setSubmissions(s);

        // Query active Chrome tab
        if (typeof chrome !== 'undefined' && chrome.tabs?.query) {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab && tab.id) {
            const url = tab.url || '';
            const isExcluded = isExcludedDomain(url);
            const siteEnabled = await isSiteEnabledForUrl(url);
            setIsSiteEnabled(siteEnabled);
            const isSupported = url.startsWith('http') && !isExcluded;

            let fieldsDetected = 0;
            let draftSaved = 0;

            // Ping content script
            try {
              const res = await sendToApplicationTab(tab.id, { type: 'AUTOFILLBOT_GET_STATUS' });
              if (res) {
                fieldsDetected = res.fieldsDetected || 0;
                draftSaved = res.draftSaved || 0;
              }
            } catch {
              // Content script not loaded yet or page restricted
            }

            const portalName = detectPortalName(url, fieldsDetected);

            setActiveTabInfo({
              url,
              title: tab.title,
              portalName,
              isSupported,
              fieldsDetected,
              draftSaved,
              tabId: tab.id,
            });
          }
        }
      } catch (err) {
        console.error('Error initializing popup:', err);
      }
    }
    init();

    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area !== 'local') return;
      if (changes[STORAGE_KEYS.PROFILE]?.newValue) {
        setProfile(changes[STORAGE_KEYS.PROFILE].newValue as CandidateProfile);
      }
      if (changes[STORAGE_KEYS.DRAFTS]) {
        getAllDrafts().then(setDrafts).catch(() => {});
      }
      if (changes[STORAGE_KEYS.SUBMISSIONS]) {
        getAllSubmissions().then(setSubmissions).catch(() => {});
      }
    };

    if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
      chrome.storage.onChanged.addListener(handleStorageChange);
      return () => chrome.storage.onChanged.removeListener(handleStorageChange);
    }
  }, []);

  const appliesCount = countUniqueApplies(submissions, drafts);
  const learnedCount = Object.keys(profile?.commonQuestions?.customAnswers || {}).length;

  const handleToggleSiteEnabled = async () => {
    if (!activeTabInfo.url) return;
    const newEnabled = !isSiteEnabled;
    try {
      const parsed = new URL(activeTabInfo.url.includes('://') ? activeTabInfo.url : `https://${activeTabInfo.url}`);
      await setSiteEnabledForDomain(parsed.hostname, newEnabled);
      setIsSiteEnabled(newEnabled);

      if (activeTabInfo.tabId) {
        try {
          await sendToApplicationTab(activeTabInfo.tabId, {
            type: 'AUTOFILLBOT_SET_SITE_ENABLED',
            enabled: newEnabled,
          });
        } catch {}
      }
    } catch (err) {
      console.error('Failed to toggle site enablement:', err);
    }
  };

  const openDashboardTab = (tabName: string = 'profile') => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'AUTOFILLBOT_OPEN_DASHBOARD', tab: tabName });
    } else {
      window.open(`/dashboard.html?tab=${tabName}`, '_blank');
    }
  };

  const triggerFastAutofill = async () => {
    if (!profile) {
      setNoticeMessage({
        type: 'error',
        text: 'Candidate profile is incomplete. Please add your credentials in Profile first.',
      });
      return;
    }
    if (activeTabInfo.tabId) {
      try {
        setIsFastFilling(true);
        setNoticeMessage(null);
        const result = await sendToApplicationTab(activeTabInfo.tabId, { type: 'AUTOFILLBOT_TRIGGER_FAST_AUTOFILL' });
        if (!result?.success) throw new Error('Fill did not complete');
        setTimeout(() => window.close(), 600);
      } catch {
        setNoticeMessage({
          type: 'error',
          text: 'Could not fill this step. Check that this site is enabled and the extension is available in this tab. Your existing answers were preserved.',
        });
        setIsFastFilling(false);
      }
    }
  };

  const triggerAutofillPreview = async () => {
    if (!profile) {
      setNoticeMessage({
        type: 'error',
        text: 'Candidate profile is incomplete. Please add your credentials in Profile first.',
      });
      return;
    }
    if (activeTabInfo.tabId) {
      try {
        setNoticeMessage(null);
        await sendToApplicationTab(activeTabInfo.tabId, { type: 'AUTOFILLBOT_TRIGGER_AUTOFILL' });
        window.close();
      } catch {
        setNoticeMessage({
          type: 'error',
          text: 'Could not open preview. Please make sure the page has finished loading.',
        });
      }
    }
  };

  const triggerRestore = async () => {
    if (activeTabInfo.tabId) {
      try {
        setNoticeMessage(null);
        await sendToApplicationTab(activeTabInfo.tabId, { type: 'AUTOFILLBOT_TRIGGER_RESTORE' });
        window.close();
      } catch {
        setNoticeMessage({
          type: 'error',
          text: 'Could not restore answers. No saved answers were found for this page.',
        });
      }
    }
  };

  const toggleInPageWidget = async () => {
    if (activeTabInfo.tabId) {
      try {
        setNoticeMessage(null);
        await sendToApplicationTab(activeTabInfo.tabId, { type: 'AUTOFILLBOT_TOGGLE_WIDGET' });
        window.close();
      } catch {
        setNoticeMessage({
          type: 'error',
          text: 'Could not open assistant on this page. Please refresh the tab and try again.',
        });
      }
    }
  };

  const getInitials = (name?: string) => {
    if (!name || typeof name !== 'string') return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 text-slate-900 font-sans select-none w-[380px]">
      {/* Header */}
      <header className="px-4 py-3 bg-slate-950 text-white flex items-center justify-between border-b border-slate-800/80 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-teal-500/20 border border-teal-500/30 flex items-center justify-center text-teal-400">
            <Zap className="w-3.5 h-3.5 fill-teal-400" strokeWidth={2} />
          </div>
          <div className="flex flex-col">
            <h1 className="text-xs font-semibold tracking-tight text-white">AutoFillBot</h1>
            <p className="text-[10px] text-slate-400 font-medium">Candidate Assistant</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => openDashboardTab('history')}
            className="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/25 transition-colors tabular-nums"
            title="Total unique applications submitted"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span data-testid="popup-applies-count">{appliesCount}</span>
            <span>{appliesCount === 1 ? 'apply' : 'applies'}</span>
          </button>
          <button
            onClick={() => openDashboardTab('settings')}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="p-3.5 flex-1 flex flex-col gap-3 overflow-y-auto">
        {noticeMessage && (
          <div
            className={`p-2.5 rounded-lg text-[11px] flex items-start gap-2 border font-medium ${
              noticeMessage.type === 'error'
                ? 'bg-red-50 text-red-800 border-red-200'
                : 'bg-teal-50 text-teal-800 border-teal-200'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-red-600" strokeWidth={2} />
            <div className="flex-1">{noticeMessage.text}</div>
          </div>
        )}

        {/* Active Page Card */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-3.5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${activeTabInfo.isSupported ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
              <span className="text-[11px] font-semibold text-slate-700">
                {activeTabInfo.portalName || 'Active Tab'}
              </span>
            </div>

            <button
              onClick={handleToggleSiteEnabled}
              disabled={!activeTabInfo.isSupported}
              role="switch"
              aria-checked={isSiteEnabled}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-colors flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                isSiteEnabled && activeTabInfo.isSupported
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}
              title={
                !activeTabInfo.isSupported
                  ? 'AutoFillBot cannot run on this page'
                  : (isSiteEnabled ? 'Click to disable AutoFillBot on this site' : 'Click to enable AutoFillBot on this site')
              }
            >
              <span className={`w-1.5 h-1.5 rounded-full ${isSiteEnabled && activeTabInfo.isSupported ? 'bg-emerald-500' : 'bg-slate-400'}`}></span>
              <span>{isSiteEnabled && activeTabInfo.isSupported ? 'Enabled' : 'Disabled'}</span>
            </button>
          </div>

          <div className="text-[11px] text-slate-600 truncate font-medium bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100" title={activeTabInfo.url || 'No active page'}>
            {activeTabInfo.title || 'No active web page detected'}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-100 text-xs">
            <div className="space-y-0.5">
              <span className="text-[10px] text-slate-500 font-medium block">Questions</span>
              <span className="text-sm font-semibold text-slate-900 font-mono tabular-nums">
                {activeTabInfo.fieldsDetected ?? 0}
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-slate-500 font-medium block">Saved</span>
              <span className="text-sm font-semibold text-teal-700 font-mono tabular-nums">
                {activeTabInfo.draftSaved ?? 0}
              </span>
            </div>
            <div className="space-y-0.5">
              <span className="text-[10px] text-slate-500 font-medium block">Applies</span>
              <span className="text-sm font-semibold text-emerald-700 font-mono tabular-nums">
                {appliesCount}
              </span>
            </div>
          </div>

          {/* Autofill Main Action Buttons */}
          <div className="pt-1 flex flex-col gap-1.5">
            <button
              onClick={triggerFastAutofill}
              disabled={isFastFilling || !activeTabInfo.isSupported || !activeTabInfo.tabId || !isSiteEnabled}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold shadow-xs transition-colors"
            >
              <Zap className="w-3.5 h-3.5 fill-white" strokeWidth={2} />
              <span>{isFastFilling ? 'Filling form...' : (isSiteEnabled ? 'Fill Form' : 'Enable site to autofill')}</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={triggerAutofillPreview}
                disabled={!activeTabInfo.isSupported || !activeTabInfo.tabId || !isSiteEnabled}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-lg text-xs font-medium border border-slate-200 transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} />
                <span>Review & fill</span>
              </button>
              <button
                onClick={triggerRestore}
                disabled={!activeTabInfo.draftSaved || !activeTabInfo.tabId || !isSiteEnabled}
                className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 disabled:cursor-not-allowed text-slate-700 rounded-lg text-xs font-medium border border-slate-200 transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} />
                <span>Restore answers</span>
              </button>
            </div>

            <button
              onClick={toggleInPageWidget}
              disabled={!activeTabInfo.isSupported || !activeTabInfo.tabId || !isSiteEnabled}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed text-slate-600 rounded-lg text-xs font-medium border border-slate-200 transition-colors mt-0.5"
              title="Show floating assistant button on this page"
            >
              <Eye className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
              <span>Toggle on-page assistant</span>
            </button>
          </div>
        </div>

        {/* Candidate Profile Quick Status */}
        <div className="rounded-xl border border-slate-200/80 bg-white p-3 shadow-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 shrink-0">
              {getInitials(profile?.personalInfo.fullName)}
            </div>
            <div className="min-w-0">
              {profile?.personalInfo.fullName ? (
                <>
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {profile.personalInfo.fullName}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">
                    {profile.personalInfo.email || 'Email not set'}
                  </div>
                </>
              ) : (
                <>
                  <div className="text-xs font-semibold text-amber-800">Profile incomplete</div>
                  <div className="text-[10px] text-slate-500">Add credentials to start filling</div>
                </>
              )}
            </div>
          </div>

          <button
            onClick={() => openDashboardTab('profile')}
            className="text-[11px] text-teal-700 hover:text-teal-800 font-semibold px-2 py-1 rounded hover:bg-slate-50 transition-colors shrink-0"
          >
            Edit profile
          </button>
        </div>

        {/* Navigation Grid */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => openDashboardTab('resume')}
            className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors text-left shadow-xs group"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:text-slate-900 shrink-0">
              <FileText className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">Resume</div>
              <div className="text-[10px] text-slate-500 truncate">PDF / Word</div>
            </div>
          </button>

          <button
            onClick={() => openDashboardTab('wizard')}
            className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors text-left shadow-xs group"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:text-slate-900 shrink-0">
              <HelpCircle className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">Questions</div>
              <div className="text-[10px] text-slate-500 truncate">
                {learnedCount > 0 ? `${learnedCount} learned` : 'Common answers'}
              </div>
            </div>
          </button>

          <button
            onClick={() => openDashboardTab('history')}
            className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors text-left shadow-xs group"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:text-slate-900 shrink-0">
              <Clock className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">Applications</div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums truncate">
                {appliesCount} submitted
              </div>
            </div>
          </button>

          <button
            onClick={() => openDashboardTab('review')}
            className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200/80 bg-white hover:border-slate-300 transition-colors text-left shadow-xs group"
          >
            <div className="w-7 h-7 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600 group-hover:text-slate-900 shrink-0">
              <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">Review</div>
              <div className="text-[10px] text-slate-500 truncate">Check credentials</div>
            </div>
          </button>
        </div>
      </div>

      {/* Footer */}
      <footer className="px-3.5 py-2.5 bg-slate-100 border-t border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
          <span>Local on-device storage</span>
        </span>
        <button
          onClick={() => openDashboardTab('onboarding')}
          className="text-slate-900 hover:text-teal-700 font-semibold text-[10px] flex items-center gap-1 transition-colors"
        >
          <span>Open dashboard</span>
          <ExternalLink className="w-3 h-3 text-current" strokeWidth={1.75} />
        </button>
      </footer>
    </div>
  );
}
