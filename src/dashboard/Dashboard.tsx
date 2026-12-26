import { useState, useEffect } from 'react';
import {
  User,
  HelpCircle,
  Clock,
  Sparkles,
  Settings,
  UploadCloud,
  ShieldCheck,
  Zap,
  BarChart3,
} from 'lucide-react';
import OnboardingTab from './tabs/OnboardingTab';
import AnalyticsDashboardTab from './tabs/AnalyticsDashboardTab';
import { deduplicateDraftsForDisplay } from '../services/analytics/applicationAnalytics';
import ResumeUploadTab from './tabs/ResumeUploadTab';
import CandidateProfileTab from './tabs/CandidateProfileTab';
import QuestionWizardTab from './tabs/QuestionWizardTab';
import ApplicationHistoryTab from './tabs/ApplicationHistoryTab';
import FinalReviewTab from './tabs/FinalReviewTab';
import SettingsTab from './tabs/SettingsTab';
import {
  getCandidateProfile,
  getLatestResume,
  getAllDrafts,
  getAllSubmissions,
  deleteMockApplications,
  deleteDuplicateApplications,
  countUniqueApplies,
  STORAGE_KEYS,
  type StoredResume,
  type ApplicationSubmission,
} from '../services/db';
import type { CandidateProfile, ApplicationDraft } from '../types';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState<string>('onboarding');
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [latestResume, setLatestResume] = useState<StoredResume | undefined>(undefined);
  const [drafts, setDrafts] = useState<ApplicationDraft[]>([]);
  const [submissions, setSubmissions] = useState<ApplicationSubmission[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Initialize and check URL query param
  useEffect(() => {
    async function loadData() {
      try {
        const p = await getCandidateProfile();
        setProfile(p);

        const r = await getLatestResume();
        setLatestResume(r);

        // Auto-purge any stale mock drafts and duplicate application records
        await deleteMockApplications();
        await deleteDuplicateApplications();

        const d = await getAllDrafts();
        setDrafts(d);

        const s = await getAllSubmissions();
        setSubmissions(s);

        // Check if ?tab= is specified in URL
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        if (tabParam) {
          setActiveTab(tabParam);
        } else if (p.personalInfo.fullName || p.personalInfo.email) {
          // If profile exists, default to profile tab
          setActiveTab('profile');
        }
      } catch (err) {
        console.error('Failed to load candidate data:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadData();

    // Listen for cross-context updates
    const handleStorageChange = (changes: { [key: string]: chrome.storage.StorageChange }, area: string) => {
      if (area === 'local') {
        if (changes[STORAGE_KEYS.PROFILE]?.newValue) {
          setProfile(changes[STORAGE_KEYS.PROFILE].newValue as CandidateProfile);
        }
        if (changes[STORAGE_KEYS.RESUMES]) {
          getLatestResume().then(r => setLatestResume(r));
        }
        if (changes[STORAGE_KEYS.DRAFTS]) {
          getAllDrafts().then(d => setDrafts(d)).catch(() => {});
        }
        if (changes[STORAGE_KEYS.SUBMISSIONS]) {
          getAllSubmissions().then(s => setSubmissions(s)).catch(() => {});
        }
      }
    };

    const handleMessage = (msg: any) => {
      if (msg?.type === 'PROFILE_UPDATED' && msg.profile) {
        setProfile(msg.profile);
      } else if (msg?.type === 'AUTOFILLBOT_SUBMISSION_RECORDED') {
        getAllDrafts().then(d => setDrafts(d)).catch(() => {});
        getAllSubmissions().then(s => setSubmissions(s)).catch(() => {});
      }
    };

    const handleCustomEvent = (e: Event) => {
      const customEvent = e as CustomEvent<CandidateProfile>;
      if (customEvent.detail) {
        setProfile(customEvent.detail);
      }
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('autofillbot_profile_updated', handleCustomEvent);
    }

    if (typeof chrome !== 'undefined') {
      if (chrome.storage?.onChanged) {
        chrome.storage.onChanged.addListener(handleStorageChange);
      }
      if (chrome.runtime?.onMessage) {
        chrome.runtime.onMessage.addListener(handleMessage);
      }
    }

    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('autofillbot_profile_updated', handleCustomEvent);
      }
      if (typeof chrome !== 'undefined') {
        if (chrome.storage?.onChanged) {
          chrome.storage.onChanged.removeListener(handleStorageChange);
        }
        if (chrome.runtime?.onMessage) {
          chrome.runtime.onMessage.removeListener(handleMessage);
        }
      }
    };
  }, []);

  const uniqueDrafts = deduplicateDraftsForDisplay(drafts);
  const totalSubmissions = countUniqueApplies(submissions, uniqueDrafts);
  const activeDraftsCount = uniqueDrafts.filter(d => d.status !== 'submitted').length;
  const learnedCount = Object.keys(profile?.commonQuestions?.customAnswers || {}).length;

  const navItems = [
    { id: 'onboarding', label: 'Overview', icon: Zap },
    {
      id: 'analytics',
      label: 'Analytics',
      icon: BarChart3,
      badge: totalSubmissions > 0 ? `${totalSubmissions}` : undefined,
    },
    { id: 'resume', label: 'Resume', icon: UploadCloud, badge: latestResume ? 'Saved' : undefined },
    { id: 'profile', label: 'Profile', icon: User },
    {
      id: 'wizard',
      label: 'Common Questions',
      icon: HelpCircle,
      badge: learnedCount > 0 ? `${learnedCount}` : undefined,
    },
    {
      id: 'history',
      label: 'Applications',
      icon: Clock,
      badge: activeDraftsCount > 0 ? String(activeDraftsCount) : (totalSubmissions > 0 ? `${totalSubmissions}` : undefined),
    },
    { id: 'review', label: 'Review Profile', icon: Sparkles },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const getInitials = (name?: string) => {
    if (!name || typeof name !== 'string') return 'U';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  };

  if (isLoading || !profile) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 font-sans select-none">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400 mx-auto shadow-sm">
            <Zap className="w-5 h-5 fill-teal-400" strokeWidth={2} />
          </div>
          <div className="space-y-1">
            <div className="text-xs font-semibold text-white tracking-tight">AutoFillBot</div>
            <div className="text-[11px] text-slate-400 font-medium">Loading candidate workspace...</div>
          </div>
        </div>
      </div>
    );
  }

  const currentTabLabel = navItems.find(i => i.id === activeTab)?.label || 'Overview';

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans text-slate-900">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-950 text-slate-300 flex flex-col shrink-0 border-r border-slate-800/80 select-none">
        {/* Brand */}
        <div className="h-16 px-5 border-b border-slate-800/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-teal-600/20 border border-teal-500/30 flex items-center justify-center text-teal-400 shadow-xs">
              <Zap className="w-4 h-4 fill-teal-400" strokeWidth={2} />
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-sm text-white tracking-tight">AutoFillBot</span>
              <span className="text-[10px] text-slate-400 font-medium">Candidate Console</span>
            </div>
          </div>
          <span className="text-[10px] font-mono font-medium text-slate-500 px-1.5 py-0.5 rounded border border-slate-800 bg-slate-900/60">
            v1.0.1
          </span>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-medium text-slate-400">
            Workspace
          </div>
          {navItems.map(item => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`relative w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors group ${
                  isActive
                    ? 'bg-slate-900 text-white border border-slate-800/90 shadow-xs font-semibold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/70'
                }`}
              >
                {isActive && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-1 rounded-r bg-teal-500" />
                )}
                <div className="flex items-center gap-2.5">
                  <Icon
                    className={`w-4 h-4 transition-colors ${
                      isActive ? 'text-teal-400' : 'text-slate-400 group-hover:text-slate-300'
                    }`}
                    strokeWidth={1.75}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-semibold tabular-nums ${
                      isActive
                        ? 'bg-teal-500/20 text-teal-300 border border-teal-500/30'
                        : 'bg-slate-800 text-slate-400 border border-slate-700/50'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Candidate Info Bottom Card */}
        <div className="m-2.5 p-3 rounded-xl bg-slate-900/60 border border-slate-800/80 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-xs font-semibold text-slate-200 shrink-0">
              {getInitials(profile.personalInfo.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-medium text-slate-200 truncate">
                {profile.personalInfo.fullName || 'Candidate Profile'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {profile.personalInfo.email || 'Configure profile details'}
              </div>
            </div>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-500" strokeWidth={1.75} />
              <span>On-device encrypted</span>
            </span>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" title="Active & secured locally" />
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-slate-50">
        {/* Top Header Bar */}
        <header className="h-16 px-8 bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
            <h2 className="text-sm font-semibold text-slate-900 tracking-tight">
              {currentTabLabel}
            </h2>

            <div className="h-4 w-px bg-slate-200"></div>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200/80 text-[11px] font-medium text-emerald-800 tabular-nums">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span>{totalSubmissions} submitted</span>
              </div>
              {activeDraftsCount > 0 && (
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700 tabular-nums">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500"></span>
                  <span>{activeDraftsCount} active {activeDraftsCount === 1 ? 'draft' : 'drafts'}</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {activeTab !== 'analytics' && (
              <button
                onClick={() => setActiveTab('analytics')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 font-medium text-xs transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
                <span>Analytics</span>
              </button>
            )}
            <button
              onClick={() => setActiveTab('history')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-medium text-xs shadow-xs transition-colors"
            >
              <Clock className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
              <span>Applications</span>
            </button>
          </div>
        </header>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto px-8 py-6">
          <div className="max-w-6xl mx-auto">
            {activeTab === 'onboarding' && (
              <OnboardingTab
                onNavigate={setActiveTab}
                hasResume={Boolean(latestResume || profile.resumeFileName)}
                hasProfile={Boolean(profile.personalInfo.fullName || profile.personalInfo.email)}
                hasQuestions={Boolean(
                  profile.preferences?.preferredLocation ||
                  profile.commonQuestions?.aboutYourself ||
                  profile.commonQuestions?.mostImportantProject ||
                  profile.commonQuestions?.strengths
                )}
                hasApplications={totalSubmissions > 0 || drafts.length > 0}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsDashboardTab
                submissions={submissions}
                drafts={drafts}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'resume' && (
              <ResumeUploadTab
                profile={profile}
                latestResume={latestResume}
                onProfileUpdated={setProfile}
                onResumeDeleted={() => setLatestResume(undefined)}
                onResumeUploaded={setLatestResume}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'profile' && (
              <CandidateProfileTab
                profile={profile}
                latestResume={latestResume}
                onProfileUpdated={setProfile}
                onProfileReset={async () => {
                  const refreshed = await getCandidateProfile();
                  setProfile(refreshed);
                  const r = await getLatestResume();
                  setLatestResume(r);
                  const d = await getAllDrafts();
                  setDrafts(d);
                  const s = await getAllSubmissions();
                  setSubmissions(s);
                }}
              />
            )}

            {activeTab === 'wizard' && (
              <QuestionWizardTab
                profile={profile}
                onProfileUpdated={setProfile}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'history' && (
              <ApplicationHistoryTab
                drafts={drafts}
                submissions={submissions}
                onDraftsUpdated={setDrafts}
                onSubmissionsUpdated={setSubmissions}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'review' && (
              <FinalReviewTab profile={profile} onNavigate={setActiveTab} />
            )}

            {activeTab === 'settings' && (
              <SettingsTab
                profile={profile}
                onProfileReset={async () => {
                  const refreshed = await getCandidateProfile();
                  setProfile(refreshed);
                  const r = await getLatestResume();
                  setLatestResume(r);
                  const d = await getAllDrafts();
                  setDrafts(d);
                  const s = await getAllSubmissions();
                  setSubmissions(s);
                }}
              />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
