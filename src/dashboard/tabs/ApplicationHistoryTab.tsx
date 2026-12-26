import { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Clock,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertTriangle,
  Eye,
  Copy,
  Check,
  Play,
  RotateCcw,
  Download,
  BarChart2,
  BarChart3,
  Building2,
  Layers,
  Search,
  X,
  ArrowUpDown,
  Zap,
  Globe,
  Calendar,
  ListChecks,
} from 'lucide-react';
import type { ApplicationDraft } from '../../types';
import {
  deleteDraft,
  saveApplicationDraft,
  duplicateProfileToDraft,
  getAllDrafts,
  getAllSubmissions,
  recordSubmission,
  deleteSubmission,
  deleteMockApplications,
  deleteDuplicateApplications,
  findDuplicateApplications,
  isMockApplicationDraft,
  type ApplicationSubmission,
} from '../../services/db';
import {
  buildApplicationAnalytics,
  buildApplicationsCsv,
  deduplicateDraftsForDisplay,
  getDisplayCompanyName,
  getDisplayPortalName as normalizePortalName,
} from '../../services/analytics/applicationAnalytics';
import applicationsCover from '../../assets/images/applications-cover.jpg';

function ensureAbsoluteUrl(url?: string): string {
  if (!url) return '#';
  if (/^https?:\/\//i.test(url)) return url;
  return `https://${url}`;
}

function formatFieldLabel(label?: string, fieldName?: string, fallback?: string): string {
  if (label && label.trim() && !label.includes('>') && !label.includes('[') && !label.includes('#') && label !== 'Field' && label !== 'Select Field') {
    return label.trim();
  }
  if (fieldName && fieldName.trim()) {
    const parts = fieldName.split(/[$_]/);
    const last = parts[parts.length - 1];
    if (last && last.length > 2) {
      const clean = last.replace(/^(?:txt|ddl|chk|rdo|btn|lbl)/i, '');
      if (clean) {
        return clean.replace(/([A-Z])/g, ' $1').trim();
      }
    }
    return fieldName.replace(/([A-Z])/g, ' $1').trim();
  }
  if (fallback && !fallback.includes('>') && !fallback.includes('[') && !fallback.includes(':') && !fallback.includes('#')) {
    return fallback;
  }
  return 'Question';
}

function getDisplayPortalName(name?: string, url?: string): string {
  return normalizePortalName(name, url);
}

function formatDate(dateStr?: string | number): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    return isNaN(d.getTime()) ? '' : d.toLocaleDateString();
  } catch {
    return '';
  }
}

function formatTime(timestamp?: number | string): string {
  if (!timestamp) return '';
  try {
    const d = new Date(timestamp);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatAnswerValue(val: any): string {
  if (val === true) return 'Yes';
  if (val === false) return 'No';
  if (val === null || val === undefined) return '';
  return String(val);
}

interface Props {
  drafts: ApplicationDraft[];
  submissions?: ApplicationSubmission[];
  onDraftsUpdated: (drafts: ApplicationDraft[]) => void;
  onSubmissionsUpdated?: (submissions: ApplicationSubmission[]) => void;
  onNavigate?: (tab: string) => void;
}

export default function ApplicationHistoryTab({
  drafts,
  submissions: externalSubmissions,
  onDraftsUpdated,
  onSubmissionsUpdated,
  onNavigate,
}: Props) {
  const [selectedDraft, setSelectedDraft] = useState<ApplicationDraft | null>(null);
  const [copiedAnswerIdx, setCopiedAnswerIdx] = useState<number | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [newPortalName, setNewPortalName] = useState('');
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newJobTitle, setNewJobTitle] = useState('');
  const [newUrl, setNewUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const [internalSubmissions, setInternalSubmissions] = useState<ApplicationSubmission[]>([]);
  const submissions = externalSubmissions ?? internalSubmissions;
  const setSubmissions = (next: ApplicationSubmission[]) => {
    setInternalSubmissions(next);
    onSubmissionsUpdated?.(next);
  };

  const [filterMode, setFilterMode] = useState<'all' | 'submitted' | 'in_progress'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'oldest' | 'answers' | 'company'>('recent');
  const [isDeletingMocks, setIsDeletingMocks] = useState(false);
  const [duplicateCount, setDuplicateCount] = useState(0);
  const [isDeletingDuplicates, setIsDeletingDuplicates] = useState(false);
  const [notification, setNotification] = useState<{ type: 'success' | 'info'; text: string } | null>(null);
  const notificationTimerRef = useRef<number | null>(null);

  const showNotice = (type: 'success' | 'info', text: string) => {
    if (notificationTimerRef.current) {
      window.clearTimeout(notificationTimerRef.current);
    }
    setNotification({ type, text });
    notificationTimerRef.current = window.setTimeout(() => {
      setNotification(null);
      notificationTimerRef.current = null;
    }, 5000);
  };

  useEffect(() => {
    return () => {
      if (notificationTimerRef.current) {
        window.clearTimeout(notificationTimerRef.current);
      }
    };
  }, []);

  // Close open modals with Escape key
  useEffect(() => {
    if (!selectedDraft && !isDuplicateModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedDraft(null);
        setIsDuplicateModalOpen(false);
        setFormError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedDraft, isDuplicateModalOpen]);

  const draftSignature = drafts.map(d => `${d.id}:${d.status}:${d.updatedAt}`).join('|');

  useEffect(() => {
    let active = true;
    async function loadSubmissionsAndCheckDuplicates() {
      try {
        const dupInfo = await findDuplicateApplications();
        if (!active) return;
        if (dupInfo.totalDuplicates > 0) {
          setDuplicateCount(dupInfo.totalDuplicates);
          const result = await deleteDuplicateApplications();
          if (!active) return;
          if (result.totalRemoved > 0) {
            const [freshDrafts, freshSubs] = await Promise.all([getAllDrafts(), getAllSubmissions()]);
            if (!active) return;
            setSubmissions(freshSubs);
            onDraftsUpdated(freshDrafts);
            setDuplicateCount(0);
            showNotice(
              'success',
              `Removed ${result.totalRemoved} duplicate application record${result.totalRemoved === 1 ? '' : 's'} to keep counts accurate.`
            );
            return;
          }
        }
        const list = await getAllSubmissions();
        if (active) setSubmissions(list);
      } catch (err) {
        console.error('Failed to load submissions:', err);
      }
    }
    loadSubmissionsAndCheckDuplicates();
    return () => { active = false; };
  }, [draftSignature]);

  // Identify mock / empty application drafts
  const mockDrafts = drafts.filter(isMockApplicationDraft);
  const mockDraftsCount = mockDrafts.length;

  const handleDeleteMockDrafts = async () => {
    try {
      setIsDeletingMocks(true);
      const deletedCount = await deleteMockApplications();
      const updated = await getAllDrafts();
      onDraftsUpdated(updated);
      setNotification(null);
      showNotice('success', `Removed ${deletedCount} empty application draft${deletedCount === 1 ? '' : 's'}.`);
    } catch (err) {
      console.error('Failed to delete mock applications:', err);
    } finally {
      setIsDeletingMocks(false);
    }
  };

  const handleDeleteDuplicates = async () => {
    try {
      setIsDeletingDuplicates(true);
      const res = await deleteDuplicateApplications();
      const [updatedDrafts, updatedSubs] = await Promise.all([getAllDrafts(), getAllSubmissions()]);
      onDraftsUpdated(updatedDrafts);
      setSubmissions(updatedSubs);
      setDuplicateCount(0);
      showNotice(
        'success',
        res.totalRemoved > 0
          ? `Removed ${res.totalRemoved} duplicate application record${res.totalRemoved === 1 ? '' : 's'}.`
          : 'No duplicate applications found.'
      );
    } catch (err) {
      console.error('Failed to remove duplicate applications:', err);
    } finally {
      setIsDeletingDuplicates(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteDraft(id);
    await deleteSubmission(id);
    const updated = drafts.filter(d => d.id !== id);
    onDraftsUpdated(updated);
    setSubmissions(submissions.filter(s => s.id !== id && s.draftId !== id));
    setPendingDeleteId(null);
    if (selectedDraft?.id === id) {
      setSelectedDraft(null);
    }
    showNotice('info', 'Application record deleted.');
  };

  const handleMarkSubmitted = async (draft: ApplicationDraft) => {
    const updated: ApplicationDraft = {
      ...draft,
      status: 'submitted',
      updatedAt: new Date().toISOString(),
    };
    await saveApplicationDraft(updated);
    await recordSubmission({
      draftId: draft.id,
      portalName: draft.portalName,
      companyName: draft.companyName || draft.portalName,
      jobTitle: draft.jobTitle,
      jobId: draft.jobId,
      url: draft.url,
      domain: draft.domain,
      fieldsFilledCount: Object.keys(draft.formAnswers || {}).length,
    });
    const updatedSubs = await getAllSubmissions();
    setSubmissions(updatedSubs);
    const list = drafts.map(d => (d.id === draft.id ? updated : d));
    onDraftsUpdated(list);
    if (selectedDraft?.id === draft.id) {
      setSelectedDraft(updated);
    }
  };

  const handleResumeDraft = (draft: ApplicationDraft) => {
    window.open(ensureAbsoluteUrl(draft.url), '_blank');
  };

  const handleRestoreDraft = (draft: ApplicationDraft) => {
    window.open(ensureAbsoluteUrl(draft.url), '_blank');
  };

  const handleDuplicateProfile = async () => {
    const rawUrl = newUrl.trim();
    if (rawUrl) {
      const normalized = rawUrl.includes('://') ? rawUrl : `https://${rawUrl}`;
      try {
        const parsed = new URL(normalized);
        if (!['http:', 'https:'].includes(parsed.protocol)) {
          setFormError('Please enter a valid http or https job URL.');
          return;
        }
      } catch {
        setFormError('Please enter a valid job posting URL.');
        return;
      }
    }
    setFormError(null);
    const portal = newPortalName.trim() || 'Job Form';
    const comp = newCompanyName.trim() || portal;
    const title = newJobTitle.trim() || 'Job Application';
    const url = rawUrl || 'https://example.com/jobs';
    await duplicateProfileToDraft(portal, url, title, comp);
    const updated = await getAllDrafts();
    onDraftsUpdated(updated);
    setIsDuplicateModalOpen(false);
    setNewPortalName('');
    setNewCompanyName('');
    setNewJobTitle('');
    setNewUrl('');
  };

  // Deduplicated analytics & display drafts (hides duplicate companies until a different job is applied)
  const uniqueDrafts = useMemo(() => deduplicateDraftsForDisplay(drafts), [drafts]);
  const analytics = useMemo(
    () => buildApplicationAnalytics(submissions, uniqueDrafts, { dateRange: 'all', scope: 'all' }),
    [submissions, uniqueDrafts]
  );
  const submittedDrafts = uniqueDrafts.filter(d => d.status === 'submitted');
  const inProgressDrafts = uniqueDrafts.filter(d => d.status !== 'submitted');
  const totalSubmissionsCount = analytics.summary.totalApplied;
  const totalCompaniesCount = analytics.summary.totalCompaniesAll;
  const totalFieldsCount = analytics.summary.totalFieldsFilled;
  const inProgressCount = inProgressDrafts.length;

  const handleExportData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      summary: {
        totalSubmissions: totalSubmissionsCount,
        companiesCovered: totalCompaniesCount,
        activeDrafts: inProgressCount,
        fieldsFilled: totalFieldsCount,
      },
      submissions,
      drafts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autofillbot-applications-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = () => {
    const csv = buildApplicationsCsv(analytics.records);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `autofillbot-applications-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Accurate portal breakdown using deduplicated records
  const portalCounts: Record<string, number> = {};
  analytics.portals.forEach(p => {
    portalCounts[p.portal] = p.total;
  });

  // Filtered & Sorted drafts
  const filteredDrafts = uniqueDrafts
    .filter(d => {
      if (filterMode === 'submitted') return d.status === 'submitted';
      if (filterMode === 'in_progress') return d.status !== 'submitted';
      return true;
    })
    .filter(d => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase().trim();
      const company = (d.companyName || '').toLowerCase();
      const portal = (d.portalName || '').toLowerCase();
      const title = (d.jobTitle || '').toLowerCase();
      const domain = (d.domain || '').toLowerCase();
      const url = (d.url || '').toLowerCase();
      return company.includes(q) || portal.includes(q) || title.includes(q) || domain.includes(q) || url.includes(q);
    })
    .sort((a, b) => {
      if (sortBy === 'oldest') {
        const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime() || a.lastSavedTimestamp || 0;
        const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime() || b.lastSavedTimestamp || 0;
        return timeA - timeB;
      }
      if (sortBy === 'answers') {
        const countA = Object.keys(a.formAnswers || {}).length;
        const countB = Object.keys(b.formAnswers || {}).length;
        return countB - countA;
      }
      if (sortBy === 'company') {
        const compA = a.companyName || a.portalName || '';
        const compB = b.companyName || b.portalName || '';
        return compA.localeCompare(compB);
      }
      const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime() || a.lastSavedTimestamp || 0;
      const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime() || b.lastSavedTimestamp || 0;
      return timeB - timeA;
    });

  const getStatusBadge = (status: ApplicationDraft['status']) => {
    switch (status) {
      case 'session_expired':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
            <AlertTriangle className="w-3 h-3 text-red-600" strokeWidth={2} />
            <span>Session expired</span>
          </span>
        );
      case 'submitted':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" strokeWidth={2} />
            <span>Submitted</span>
          </span>
        );
      case 'ready_for_review':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span>Ready for review</span>
          </span>
        );
      case 'draft':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
            <FileText className="w-3 h-3 text-slate-500" strokeWidth={1.75} />
            <span>Draft</span>
          </span>
        );
      case 'in_progress':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-teal-50 text-teal-700 border border-teal-200">
            <Clock className="w-3 h-3 text-teal-600" strokeWidth={1.75} />
            <span>In progress</span>
          </span>
        );
    }
  };

  const [coverImageFailed, setCoverImageFailed] = useState(false);
  const coverImageUrl = (typeof chrome !== 'undefined' && chrome.runtime?.getURL)
    ? chrome.runtime.getURL('images/applications-cover.jpg')
    : applicationsCover;

  return (
    <div className="space-y-6">
      {/* Notification Toast */}
      {notification && (
        <div
          className={`p-3 rounded-lg border text-xs flex items-center justify-between font-medium transition-all ${
            notification.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
              : 'bg-teal-50 text-teal-800 border-teal-200'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" strokeWidth={2} />
            <span>{notification.text}</span>
          </div>
          <button
            onClick={() => setNotification(null)}
            className="text-slate-400 hover:text-slate-600 p-1"
          >
            <X className="w-3.5 h-3.5" strokeWidth={2} />
          </button>
        </div>
      )}

      {/* Hero Cover Banner */}
      <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 text-white shadow-sm min-h-[190px]">
        {/* Right-side visual presentation */}
        <div className="absolute inset-y-0 right-0 w-full md:w-1/2 pointer-events-none overflow-hidden flex items-center justify-end">
          {!coverImageFailed ? (
            <img
              src={coverImageUrl}
              alt="Applications Overview Cover"
              onError={() => setCoverImageFailed(true)}
              className="w-full h-full object-cover object-center opacity-30 mix-blend-luminosity"
            />
          ) : (
            <svg
              className="w-full h-full opacity-15"
              viewBox="0 0 400 240"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect x="40" y="30" width="150" height="190" rx="8" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
              <line x1="65" y1="65" x2="160" y2="65" stroke="#0d9488" strokeWidth="3" strokeLinecap="round" />
              <line x1="65" y1="95" x2="140" y2="95" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />
              <rect x="210" y="50" width="160" height="160" rx="8" fill="#0f172a" stroke="#334155" strokeWidth="1.5" />
            </svg>
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-slate-900 via-slate-900/80 to-transparent" />
        </div>

        {/* Content Layer */}
        <div className="relative z-10 p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="max-w-xl space-y-2">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700/80 text-[11px] font-medium text-teal-300">
              <Zap className="w-3.5 h-3.5 text-teal-400" strokeWidth={2} />
              <span>Application Tracker</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              Application history & drafts
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed max-w-lg">
              Track submitted applications, manage saved drafts, and restore typed answers across all hiring portals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {duplicateCount > 0 && (
              <button
                onClick={handleDeleteDuplicates}
                disabled={isDeletingDuplicates}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-medium transition-colors"
                title="Merge and delete duplicate applications"
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span>{isDeletingDuplicates ? 'Deduplicating...' : `Remove duplicates (${duplicateCount})`}</span>
              </button>
            )}
            {mockDraftsCount > 0 && (
              <button
                onClick={handleDeleteMockDrafts}
                disabled={isDeletingMocks}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-xs font-medium transition-colors"
                title="Delete empty drafts created from web browsing"
              >
                <Trash2 className="w-3.5 h-3.5 text-amber-400" strokeWidth={1.75} />
                <span>{isDeletingMocks ? 'Cleaning...' : `Delete mock (${mockDraftsCount})`}</span>
              </button>
            )}
            {onNavigate && (
              <button
                onClick={() => onNavigate('analytics')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-teal-300 rounded-lg text-xs font-medium border border-slate-700 transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5 text-teal-400" strokeWidth={1.75} />
                <span>Analytics</span>
              </button>
            )}
            <button
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition-colors"
              title="Download CSV spreadsheet of your applications"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
              <span>CSV</span>
            </button>
            <button
              onClick={handleExportData}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium border border-slate-700 transition-colors"
              title="Download a JSON backup of your application history"
            >
              <Download className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
              <span>JSON</span>
            </button>
            <button
              onClick={() => setIsDuplicateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white rounded-lg text-xs font-medium shadow-xs transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-white" strokeWidth={1.75} />
              <span>New application</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mock Drafts Cleanup Notice */}
      {mockDraftsCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-amber-700" strokeWidth={2} />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-amber-900">
                {mockDraftsCount} inactive draft{mockDraftsCount === 1 ? '' : 's'} with 0 answers
              </h4>
              <p className="text-[11px] text-amber-700">
                Created during general web browsing. Purge them to keep your application metrics accurate.
              </p>
            </div>
          </div>
          <button
            onClick={handleDeleteMockDrafts}
            disabled={isDeletingMocks}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-600 hover:bg-amber-700 text-white text-xs font-medium shadow-xs shrink-0 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{isDeletingMocks ? 'Deleting...' : 'Delete empty drafts'}</span>
          </button>
        </div>
      )}

      {/* Analytics & Overview Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Submitted applications</span>
            <div className="w-7 h-7 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200/80 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" strokeWidth={2} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">{totalSubmissionsCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Deduplicated submissions
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Companies covered</span>
            <div className="w-7 h-7 rounded-md bg-teal-50 text-teal-700 border border-teal-200/80 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-teal-600" strokeWidth={2} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">{totalCompaniesCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Across {analytics.summary.uniquePortals} {analytics.summary.uniquePortals === 1 ? 'portal' : 'portals'}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Saved drafts in progress</span>
            <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <Clock className="w-4 h-4 text-teal-600" strokeWidth={2} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">{inProgressCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Locally preserved answers
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Fields filled / saved</span>
            <div className="w-7 h-7 rounded-md bg-slate-100 text-slate-700 border border-slate-200 flex items-center justify-center">
              <Layers className="w-4 h-4 text-slate-600" strokeWidth={2} />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums">{totalFieldsCount}</div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {analytics.summary.avgFieldsPerApp} average per app
            </p>
          </div>
        </div>
      </div>

      {/* Platform Breakdown Badges (if any submissions recorded) */}
      {Object.keys(portalCounts).length > 0 && (
        <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <div className="flex items-center gap-2 mb-2">
            <BarChart2 className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
            <span className="text-xs font-semibold text-slate-800">Applications by hiring portal</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(portalCounts).map(([portal, count]) => (
              <span
                key={portal}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-50 text-slate-700 border border-slate-200"
              >
                <span>{portal}:</span>
                <strong className="text-slate-900 font-mono tabular-nums">{count}</strong>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Search, Filter & Sort Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200/80 shadow-xs">
        {/* Search input */}
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" strokeWidth={1.75} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by company, job title, or domain..."
            className="w-full text-xs pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 bg-slate-50 text-slate-900"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="p-0.5 bg-slate-100 rounded-lg flex items-center gap-0.5 border border-slate-200/80 shrink-0">
          <button
            onClick={() => setFilterMode('all')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              filterMode === 'all'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({uniqueDrafts.length})
          </button>
          <button
            onClick={() => setFilterMode('submitted')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              filterMode === 'submitted'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Submitted ({submittedDrafts.length})
          </button>
          <button
            onClick={() => setFilterMode('in_progress')}
            className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              filterMode === 'in_progress'
                ? 'bg-white text-slate-900 shadow-xs font-semibold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            In progress ({inProgressCount})
          </button>
        </div>

        {/* Sort Select */}
        <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
          <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 font-medium focus:outline-none focus:border-teal-500"
          >
            <option value="recent">Most recent</option>
            <option value="oldest">Oldest first</option>
            <option value="answers">Most answers</option>
            <option value="company">Company (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Main Drafts List */}
      {filteredDrafts.length === 0 ? (
        searchQuery ? (
          <div className="rounded-xl border border-slate-200/80 bg-white p-12 text-center space-y-3 shadow-xs">
            <Search className="w-8 h-8 text-slate-300 mx-auto" strokeWidth={1.5} />
            <h3 className="text-xs font-semibold text-slate-900">
              No applications match &ldquo;{searchQuery}&rdquo;
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Check spelling or clear the search filter to display all recorded applications.
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200/80 bg-white p-12 text-center space-y-3 shadow-xs">
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
              <FileText className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <h3 className="text-xs font-semibold text-slate-900">
              {filterMode === 'submitted'
                ? 'No submitted applications found'
                : 'No application drafts recorded yet'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              When you open and fill out application forms on supported hiring portals, AutoFillBot automatically records your draft progress.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                onClick={() => window.open('https://careers.jio.com', '_blank')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <span>Open job site</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-300" strokeWidth={1.75} />
              </button>
              <button
                onClick={() => setIsDuplicateModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors border border-slate-200"
              >
                <span>New application</span>
              </button>
            </div>
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {filteredDrafts.map(draft => {
            const answersCount = Object.keys(draft.formAnswers || {}).length;
            const displayPortal = getDisplayPortalName(draft.portalName, draft.url || draft.domain);
            const company = getDisplayCompanyName(draft.companyName, draft.portalName, draft.domain, draft.url);

            return (
              <div
                key={draft.id}
                className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-xs hover:border-slate-300 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 max-w-lg min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-900">{company}</span>
                    <span className="text-xs text-slate-400">• {displayPortal}</span>
                    {getStatusBadge(draft.status)}
                  </div>
                  <h3 className="text-xs font-medium text-slate-800 truncate">{draft.jobTitle}</h3>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 truncate max-w-[200px]" title={draft.url}>
                      <Globe className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                      <span>{draft.domain || draft.url.replace(/^https?:\/\//, '').split('/')[0]}</span>
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <ListChecks className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                      <span className="font-mono tabular-nums">{answersCount}</span>
                      <span>{answersCount === 1 ? 'answer' : 'answers'}</span>
                    </span>
                    {formatDate(draft.createdAt) && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                          <span>Started {formatDate(draft.createdAt)}</span>
                        </span>
                      </>
                    )}
                    {(draft.lastSavedTimestamp || draft.updatedAt) && (
                      <>
                        <span>•</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-400" strokeWidth={1.75} />
                          <span>Saved {formatTime(draft.lastSavedTimestamp || draft.updatedAt)}</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => handleResumeDraft(draft)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100/80 text-teal-800 border border-teal-200/80 text-xs font-medium transition-colors"
                    title="Open page to continue filling"
                  >
                    <Play className="w-3 h-3 text-teal-600" strokeWidth={2} />
                    <span>Resume</span>
                  </button>

                  {answersCount > 0 && (
                    <button
                      onClick={() => handleRestoreDraft(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-medium transition-colors"
                      title="Open page and restore saved answers"
                    >
                      <RotateCcw className="w-3 h-3 text-slate-600" strokeWidth={1.75} />
                      <span>Restore</span>
                    </button>
                  )}

                  <button
                    onClick={() => setSelectedDraft(draft)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors"
                  >
                    <Eye className="w-3 h-3 text-slate-500" strokeWidth={1.75} />
                    <span>Answers</span>
                  </button>

                  {draft.status !== 'submitted' && (
                    <button
                      onClick={() => handleMarkSubmitted(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 border border-emerald-200 text-xs font-medium transition-colors"
                    >
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" strokeWidth={2} />
                      <span>Submitted</span>
                    </button>
                  )}

                  {pendingDeleteId === draft.id ? (
                    <div className="inline-flex items-center gap-1 rounded-lg bg-red-50 border border-red-200 px-2 py-1">
                      <span className="text-[10px] font-semibold text-red-700">Delete?</span>
                      <button
                        onClick={() => handleDelete(draft.id)}
                        className="px-1.5 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white text-[10px] font-semibold"
                      >
                        Yes
                      </button>
                      <button
                        onClick={() => setPendingDeleteId(null)}
                        className="px-1.5 py-0.5 rounded bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-medium"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setPendingDeleteId(draft.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                      title="Delete application record"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Answer Inspection Modal */}
      {selectedDraft && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setSelectedDraft(null); }}
        >
          <div className="bg-white rounded-xl max-w-2xl w-full max-h-[80vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden" role="dialog" aria-modal="true">
            <div className="p-4 border-b border-slate-200/80 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="text-xs font-semibold text-slate-900">
                  {getDisplayCompanyName(selectedDraft.companyName, selectedDraft.portalName, selectedDraft.domain, selectedDraft.url)} — Saved answers
                </h3>
                <p className="text-[11px] text-slate-500">
                  <span className="font-mono tabular-nums">{Object.keys(selectedDraft.formAnswers || {}).length}</span> responses recorded
                </p>
              </div>
              <button
                onClick={() => setSelectedDraft(null)}
                className="text-slate-400 hover:text-slate-600 p-1"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-1.5">
              {Object.entries(selectedDraft.formAnswers || {}).length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-400">No saved answers recorded yet.</div>
              ) : (
                Object.entries(selectedDraft.formAnswers).map(([key, item], idx) => {
                  const textVal = formatAnswerValue(item.value);
                  return (
                    <div key={idx} className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/60 text-xs flex justify-between items-center gap-3">
                      <div className="font-medium text-slate-800">
                        {formatFieldLabel(item.label, item.fieldName, key)}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="font-medium text-teal-800 bg-teal-50/80 px-2.5 py-1 rounded border border-teal-200/60 max-w-[260px] truncate text-right" title={textVal}>
                          {textVal}
                        </div>
                        <button
                          onClick={() => {
                            navigator.clipboard?.writeText(textVal).catch(() => {});
                            setCopiedAnswerIdx(idx);
                            setTimeout(() => setCopiedAnswerIdx(null), 1500);
                          }}
                          className="p-1 text-slate-400 hover:text-teal-700 rounded hover:bg-teal-50 transition-colors"
                          title="Copy answer"
                          aria-label="Copy answer"
                        >
                          {copiedAnswerIdx === idx ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-slate-200/80 bg-slate-50 flex justify-end">
              <button
                onClick={() => setSelectedDraft(null)}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Start New Application Modal */}
      {isDuplicateModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) { setIsDuplicateModalOpen(false); setFormError(null); } }}
        >
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-slate-200 space-y-4" role="dialog" aria-modal="true">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-3">
              <h3 className="text-xs font-semibold text-slate-900 flex items-center gap-2">
                <Copy className="w-3.5 h-3.5 text-teal-600" strokeWidth={1.75} />
                <span>Create application draft</span>
              </h3>
              <button onClick={() => { setIsDuplicateModalOpen(false); setFormError(null); }} className="text-slate-400 hover:text-slate-600 p-1" aria-label="Close modal">
                <X className="w-4 h-4" strokeWidth={2} />
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-[11px] font-medium">
                {formError}
              </div>
            )}

            <p className="text-xs text-slate-500">
              Initialize a new application record pre-populated with your saved candidate details.
            </p>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Career portal or platform</label>
                <input
                  type="text"
                  value={newPortalName}
                  onChange={e => setNewPortalName(e.target.value)}
                  placeholder="e.g. LinkedIn, Greenhouse, Workday, Jio Careers"
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Company name</label>
                <input
                  type="text"
                  value={newCompanyName}
                  onChange={e => setNewCompanyName(e.target.value)}
                  placeholder="e.g. Acme Corp"
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Job title</label>
                <input
                  type="text"
                  value={newJobTitle}
                  onChange={e => setNewJobTitle(e.target.value)}
                  placeholder="e.g. Software Engineer"
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Job posting link (URL)</label>
                <input
                  type="text"
                  value={newUrl}
                  onChange={e => setNewUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full text-xs rounded-lg border border-slate-200 px-3 py-1.5 bg-white text-slate-900 focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/20 font-mono text-[11px]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => { setIsDuplicateModalOpen(false); setFormError(null); }}
                className="px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleDuplicateProfile}
                className="px-3.5 py-1.5 text-xs font-medium bg-teal-600 hover:bg-teal-500 text-white rounded-lg shadow-xs transition-colors"
              >
                Start application
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
