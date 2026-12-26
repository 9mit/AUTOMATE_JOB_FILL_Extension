import type { ApplicationDraft, DraftStatus } from '../../types';
import {
  isDuplicateApplicationRecord,
  isMockApplicationDraft,
  type ApplicationSubmission,
} from '../db';

export type DateRangeKey = '7d' | '30d' | '90d' | 'all';
export type ScopeKey = 'applied' | 'all';

export interface NormalizedApplication {
  id: string;
  draftId?: string;
  companyName: string;
  portalName: string;
  jobTitle: string;
  jobId?: string;
  url: string;
  domain: string;
  status: DraftStatus;
  isSubmitted: boolean;
  fieldsCount: number;
  timestamp: number;
  dateKey: string; // YYYY-MM-DD in local timezone
  dateLabel: string; // e.g. Dec 26, 2026
}

export interface DailySeriesPoint {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  appliedCount: number;
  draftCount: number;
  totalCount: number;
  companies: string[];
}

export interface HeatmapCell {
  dateKey: string;
  label: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  companies: string[];
  dayOfWeek: number; // 0 = Mon .. 6 = Sun
  weekIndex: number; // 0 .. 11
  isFuture: boolean;
}

export interface CompanyStat {
  company: string;
  key: string;
  applied: number;
  drafts: number;
  total: number;
  fieldsFilled: number;
  lastTimestamp: number;
  lastDateLabel: string;
  portals: string[];
  titles: string[];
}

export interface PortalStat {
  portal: string;
  applied: number;
  drafts: number;
  total: number;
  sharePct: number;
}

export interface StatusStat {
  status: DraftStatus;
  label: string;
  count: number;
  sharePct: number;
}

export interface WeekdayStat {
  label: string;
  dayIndex: number; // 0 = Mon .. 6 = Sun
  count: number;
}

export interface AnalyticsSummary {
  totalApplied: number;
  totalDrafts: number;
  totalRecords: number;
  totalCompaniesApplied: number;
  totalCompaniesAll: number;
  totalFieldsFilled: number;
  avgFieldsPerApp: number;
  activeDays: number;
  currentStreak: number;
  bestDay: { dateKey: string; label: string; count: number } | null;
  uniquePortals: number;
  completionRate: number;
  previousPeriodApplied: number | null;
  deltaAppliedPct: number | null;
}

export interface ApplicationAnalytics {
  summary: AnalyticsSummary;
  records: NormalizedApplication[];
  dailySeries: DailySeriesPoint[];
  heatmap: HeatmapCell[];
  companies: CompanyStat[];
  portals: PortalStat[];
  statuses: StatusStat[];
  weekdays: WeekdayStat[];
}

export function getDisplayPortalName(name?: string, urlOrDomain?: string): string {
  const raw = (name || '').trim();
  const lower = raw.toLowerCase();
  const host = (urlOrDomain || '').toLowerCase();

  if (lower.includes('google forms') || host.includes('docs.google.com/forms')) return 'Google Forms';
  if (lower.includes('microsoft forms') || host.includes('forms.office.com') || host.includes('forms.microsoft.com')) return 'Microsoft Forms';
  if (lower.includes('jio') || host.includes('jio.com')) return 'Jio Careers';
  if (lower.includes('turbohire') || host.includes('turbohire.co')) return 'TurboHire';
  if (lower.includes('workday') || host.includes('myworkdayjobs.com') || host.includes('workday.com')) return 'Workday';
  if (lower.includes('greenhouse') || host.includes('greenhouse.io')) return 'Greenhouse';
  if (lower.includes('lever') || host.includes('lever.co')) return 'Lever';
  if (lower.includes('ashby') || host.includes('ashbyhq.com')) return 'Ashby';
  if (lower.includes('taleo') || host.includes('taleo.net')) return 'Taleo';
  if (lower.includes('bamboohr') || host.includes('bamboohr.com')) return 'BambooHR';
  if (lower.includes('smartrecruiters') || host.includes('smartrecruiters.com')) return 'SmartRecruiters';
  if (lower.includes('icims') || host.includes('icims.com')) return 'iCIMS';
  if (lower.includes('jobvite') || host.includes('jobvite.com')) return 'Jobvite';
  if (lower.includes('linkedin') || host.includes('linkedin.com')) return 'LinkedIn';
  if (lower.includes('indeed') || host.includes('indeed.com')) return 'Indeed';
  if (lower.includes('naukri') || host.includes('naukri.com')) return 'Naukri';

  if (!raw || lower.includes('generic') || lower === 'recruitment portal' || lower === 'portal' || lower === 'job form') {
    return 'Job Form';
  }
  return raw.replace(/\s*Adapter\s*$/i, '').trim() || 'Job Form';
}

function titleCaseWord(word: string): string {
  if (!word) return '';
  if (word.length <= 2) return word.toUpperCase();
  return word.charAt(0).toUpperCase() + word.slice(1);
}

export function getDisplayCompanyName(
  companyName?: string,
  portalName?: string,
  domain?: string,
  url?: string
): string {
  const cleanCompany = (companyName || '').trim();
  const cleanPortal = (portalName || '').trim();
  const genericSet = new Set([
    'job form',
    'generic portal adapter',
    'recruitment portal',
    'recruitment company',
    'active tab',
    'local',
    'unknown',
    'portal',
  ]);

  const stripAtsSuffix = (val: string) =>
    val.replace(/\s*\((?:Workday|Greenhouse|Lever|Ashby|Taleo|BambooHR|SmartRecruiters|iCIMS|TurboHire)\)\s*$/i, '').trim() || val;

  if (cleanCompany && !genericSet.has(cleanCompany.toLowerCase())) {
    const stripped = stripAtsSuffix(cleanCompany);
    if (stripped && !genericSet.has(stripped.toLowerCase())) {
      return stripped;
    }
  }

  const combined = `${cleanPortal} ${domain || ''} ${url || ''}`.toLowerCase();
  if (combined.includes('jio.com') || combined.includes('jio careers')) return 'Reliance Jio';

  if (domain || url) {
    try {
      const parsed = new URL((url || domain || '').includes('://') ? (url || domain!) : `https://${url || domain}`);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const segments = parsed.pathname.split('/').filter(Boolean);
      const firstSub = host.split('.')[0] || '';
      if (
        (host.includes('greenhouse.io') || host.includes('lever.co') || host.includes('ashbyhq.com') || host.includes('smartrecruiters.com')) &&
        segments[0]
      ) {
        return segments[0].split(/[-_]/).map(titleCaseWord).join(' ');
      }
      if (firstSub && !['careers', 'jobs', 'apply', 'docs', 'forms', 'www', 'boards', 'talent', 'turbohire'].includes(firstSub)) {
        return firstSub.split(/[-_]/).map(titleCaseWord).join(' ');
      }
    } catch {
      // Fallback below
    }
  }

  if (cleanCompany && !genericSet.has(cleanCompany.toLowerCase())) {
    return cleanCompany.replace(/\s*\((?:Workday|Greenhouse|Lever|Ashby|Taleo|BambooHR|SmartRecruiters|iCIMS|TurboHire)\)\s*$/i, '').trim() || cleanCompany;
  }

  return getDisplayPortalName(portalName, domain || url);
}

export function toLocalDateKey(input: number | string | Date): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return toLocalDateKey(new Date());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function parseTimestamp(primary?: string | number, fallback?: string | number): number {
  const tryParse = (val?: string | number): number | null => {
    if (val === undefined || val === null || val === '') return null;
    const ms = typeof val === 'number' ? val : new Date(val).getTime();
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  };
  return tryParse(primary) ?? tryParse(fallback) ?? Date.now();
}

const GENERIC_COMPANY_KEYS = new Set([
  'job form',
  'google forms',
  'microsoft forms',
  'turbohire',
  'workday',
  'greenhouse',
  'lever',
  'ashby',
  'taleo',
  'bamboohr',
  'smartrecruiters',
  'icims',
  'jobvite',
  'linkedin',
  'indeed',
  'naukri',
  'recruitment portal',
  'recruitment company',
  'active tab',
  'unknown',
  'local',
]);

function normalizeTitleKey(title?: string): string {
  const cleaned = (title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (
    !cleaned ||
    cleaned === 'job application' ||
    cleaned === 'active tab' ||
    cleaned === 'application' ||
    cleaned === 'form' ||
    cleaned === 'careers' ||
    cleaned === 'jobs'
  ) {
    return '';
  }
  return cleaned;
}

function normalizeCompanyKey(company?: string): string {
  return (company || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Returns true when two records belong to the same company AND do not represent
 * clearly different jobs (different jobId or different non-generic jobTitle).
 */
export function isSameCompanySameJob(
  a: { companyName?: string; jobId?: string; jobTitle?: string; portalName?: string; domain?: string; url?: string },
  b: { companyName?: string; jobId?: string; jobTitle?: string; portalName?: string; domain?: string; url?: string }
): boolean {
  const compA = normalizeCompanyKey(a.companyName || getDisplayCompanyName(a.companyName, a.portalName, a.domain, a.url));
  const compB = normalizeCompanyKey(b.companyName || getDisplayCompanyName(b.companyName, b.portalName, b.domain, b.url));
  if (!compA || !compB || compA !== compB) return false;
  if (GENERIC_COMPANY_KEYS.has(compA)) return false;

  const idA = (a.jobId || '').trim().toLowerCase();
  const idB = (b.jobId || '').trim().toLowerCase();
  if (idA && idB && idA !== idB) return false;

  const titleA = normalizeTitleKey(a.jobTitle);
  const titleB = normalizeTitleKey(b.jobTitle);
  if (titleA && titleB && titleA !== titleB) return false;

  return true;
}

/**
 * Deduplicates an array of ApplicationDraft records so the same company is never
 * shown twice unless a different job was applied for that company.
 */
export function deduplicateDraftsForDisplay(drafts: ApplicationDraft[]): ApplicationDraft[] {
  const sorted = [...drafts].sort((a, b) => {
    const subDiff = Number(b.status === 'submitted') - Number(a.status === 'submitted');
    if (subDiff !== 0) return subDiff;
    const ansDiff = Object.keys(b.formAnswers || {}).length - Object.keys(a.formAnswers || {}).length;
    if (ansDiff !== 0) return ansDiff;
    const titleDiff = Number(Boolean(normalizeTitleKey(b.jobTitle))) - Number(Boolean(normalizeTitleKey(a.jobTitle)));
    if (titleDiff !== 0) return titleDiff;
    return parseTimestamp(b.updatedAt, b.lastSavedTimestamp) - parseTimestamp(a.updatedAt, a.lastSavedTimestamp);
  });

  const kept: ApplicationDraft[] = [];
  for (const draft of sorted) {
    const existing = kept.find(k =>
      isDuplicateApplicationRecord(k, draft) || isSameCompanySameJob(k, draft)
    );
    if (existing) {
      if (draft.status === 'submitted' && existing.status !== 'submitted') {
        existing.status = 'submitted';
      }
      if (!normalizeTitleKey(existing.jobTitle) && normalizeTitleKey(draft.jobTitle)) {
        existing.jobTitle = draft.jobTitle;
      }
      continue;
    }
    kept.push({ ...draft });
  }
  return kept;
}

/**
 * Merges submissions and drafts into a single deduplicated list of NormalizedApplication records.
 */
export function normalizeApplications(
  submissions: ApplicationSubmission[],
  drafts: ApplicationDraft[]
): NormalizedApplication[] {
  const records: NormalizedApplication[] = [];
  const linkedDraftIds = new Set<string>();
  const draftById = new Map<string, ApplicationDraft>();
  for (const d of drafts) draftById.set(d.id, d);

  const sortedSubs = [...submissions].sort(
    (a, b) => parseTimestamp(b.submittedAt) - parseTimestamp(a.submittedAt)
  );

  for (const sub of sortedSubs) {
    const linkedDraft = sub.draftId ? draftById.get(sub.draftId) : undefined;
    if (sub.draftId) linkedDraftIds.add(sub.draftId);
    const ts = parseTimestamp(sub.submittedAt, linkedDraft?.updatedAt || linkedDraft?.createdAt);
    const dateKey = toLocalDateKey(ts);
    const fieldsCount = Math.max(
      sub.fieldsFilledCount || 0,
      linkedDraft ? Object.keys(linkedDraft.formAnswers || {}).length : 0
    );
    const candidateCompany = getDisplayCompanyName(sub.companyName || linkedDraft?.companyName, sub.portalName || linkedDraft?.portalName, sub.domain || linkedDraft?.domain, sub.url);
    const candidateTitle = sub.jobTitle || linkedDraft?.jobTitle || 'Job Application';

    const existingDup = records.find(existing =>
      isDuplicateApplicationRecord(existing, sub) ||
      isSameCompanySameJob(existing, {
        companyName: candidateCompany,
        jobId: sub.jobId || linkedDraft?.jobId,
        jobTitle: candidateTitle,
        portalName: sub.portalName || linkedDraft?.portalName,
        domain: sub.domain || linkedDraft?.domain,
        url: sub.url,
      })
    );
    if (existingDup) {
      existingDup.fieldsCount = Math.max(existingDup.fieldsCount, fieldsCount);
      if (!normalizeTitleKey(existingDup.jobTitle) && normalizeTitleKey(candidateTitle)) {
        existingDup.jobTitle = candidateTitle;
      }
      if (!existingDup.jobId && (sub.jobId || linkedDraft?.jobId)) {
        existingDup.jobId = sub.jobId || linkedDraft?.jobId;
      }
      if (ts > existingDup.timestamp) {
        existingDup.timestamp = ts;
        existingDup.dateKey = dateKey;
        existingDup.dateLabel = formatFullDate(dateKey);
      }
      continue;
    }

    records.push({
      id: sub.id,
      draftId: sub.draftId,
      companyName: candidateCompany,
      portalName: getDisplayPortalName(sub.portalName || linkedDraft?.portalName, sub.url || sub.domain),
      jobTitle: candidateTitle,
      jobId: sub.jobId || linkedDraft?.jobId,
      url: sub.url || linkedDraft?.url || '',
      domain: sub.domain || linkedDraft?.domain || '',
      status: 'submitted',
      isSubmitted: true,
      fieldsCount,
      timestamp: ts,
      dateKey,
      dateLabel: formatFullDate(dateKey),
    });
  }

  const sortedDrafts = [...drafts].sort(
    (a, b) => parseTimestamp(b.updatedAt, b.lastSavedTimestamp) - parseTimestamp(a.updatedAt, a.lastSavedTimestamp)
  );

  for (const draft of sortedDrafts) {
    if (linkedDraftIds.has(draft.id)) continue;
    if (isMockApplicationDraft(draft)) continue;

    const draftIdentity = {
      id: draft.id,
      draftId: draft.id,
      url: draft.url,
      domain: draft.domain,
      jobId: draft.jobId,
      jobTitle: draft.jobTitle,
    };
    const candidateCompany = getDisplayCompanyName(draft.companyName, draft.portalName, draft.domain, draft.url);

    const existingDup = records.find(r =>
      isDuplicateApplicationRecord(r, draftIdentity) ||
      isSameCompanySameJob(r, {
        companyName: candidateCompany,
        jobId: draft.jobId,
        jobTitle: draft.jobTitle,
        portalName: draft.portalName,
        domain: draft.domain,
        url: draft.url,
      })
    );
    if (existingDup) {
      existingDup.fieldsCount = Math.max(existingDup.fieldsCount, Object.keys(draft.formAnswers || {}).length);
      if (draft.status === 'submitted' && !existingDup.isSubmitted) {
        existingDup.isSubmitted = true;
        existingDup.status = 'submitted';
      }
      if (!normalizeTitleKey(existingDup.jobTitle) && normalizeTitleKey(draft.jobTitle)) {
        existingDup.jobTitle = draft.jobTitle;
      }
      continue;
    }

    const isSubmitted = draft.status === 'submitted';
    const ts = isSubmitted
      ? parseTimestamp(draft.updatedAt, draft.lastSavedTimestamp || draft.createdAt)
      : parseTimestamp(draft.lastSavedTimestamp, draft.updatedAt || draft.createdAt);
    const dateKey = toLocalDateKey(ts);

    records.push({
      id: draft.id,
      draftId: draft.id,
      companyName: candidateCompany,
      portalName: getDisplayPortalName(draft.portalName, draft.url || draft.domain),
      jobTitle: draft.jobTitle || 'Job Application',
      jobId: draft.jobId,
      url: draft.url || '',
      domain: draft.domain || '',
      status: draft.status,
      isSubmitted,
      fieldsCount: Object.keys(draft.formAnswers || {}).length,
      timestamp: ts,
      dateKey,
      dateLabel: formatFullDate(dateKey),
    });
  }

  return records.sort((a, b) => b.timestamp - a.timestamp);
}

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

const STATUS_LABELS: Record<DraftStatus, string> = {
  submitted: 'Submitted',
  in_progress: 'In progress',
  draft: 'Draft',
  ready_for_review: 'Ready for review',
  session_expired: 'Session expired',
};

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function buildApplicationAnalytics(
  submissions: ApplicationSubmission[],
  drafts: ApplicationDraft[],
  options: {
    dateRange?: DateRangeKey;
    scope?: ScopeKey;
    now?: Date;
  } = {}
): ApplicationAnalytics {
  const dateRange = options.dateRange || '30d';
  const scope = options.scope || 'all';
  const today = startOfLocalDay(options.now || new Date());

  const allNormalized = normalizeApplications(submissions, drafts);

  // Determine window start and previous period window for trend comparison
  const rangeDays = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : dateRange === '90d' ? 90 : null;
  const windowStart = rangeDays ? addDays(today, -(rangeDays - 1)) : null;
  const windowEndExclusive = addDays(today, 1);

  const inCurrentWindow = (r: NormalizedApplication) => {
    if (!windowStart) return true;
    return r.timestamp >= windowStart.getTime() && r.timestamp < windowEndExclusive.getTime();
  };

  let previousPeriodApplied: number | null = null;
  if (rangeDays && windowStart) {
    const prevStart = addDays(windowStart, -rangeDays);
    previousPeriodApplied = allNormalized.filter(
      r => r.isSubmitted && r.timestamp >= prevStart.getTime() && r.timestamp < windowStart.getTime()
    ).length;
  }

  const windowRecords = allNormalized.filter(inCurrentWindow);
  const scopedRecords = scope === 'applied' ? windowRecords.filter(r => r.isSubmitted) : windowRecords;

  const appliedRecords = windowRecords.filter(r => r.isSubmitted);
  const draftRecords = windowRecords.filter(r => !r.isSubmitted);

  const companiesAppliedSet = new Set(appliedRecords.map(r => r.companyName.toLowerCase()));
  const companiesAllSet = new Set(windowRecords.map(r => r.companyName.toLowerCase()));
  const portalSet = new Set(scopedRecords.map(r => r.portalName));

  const totalFieldsFilled = scopedRecords.reduce((sum, r) => sum + r.fieldsCount, 0);
  const avgFieldsPerApp = scopedRecords.length > 0 ? Math.round((totalFieldsFilled / scopedRecords.length) * 10) / 10 : 0;

  // Daily counts map for scoped records
  const dateCountMap = new Map<string, { applied: number; drafts: number; companies: Set<string> }>();
  for (const r of windowRecords) {
    let bucket = dateCountMap.get(r.dateKey);
    if (!bucket) {
      bucket = { applied: 0, drafts: 0, companies: new Set() };
      dateCountMap.set(r.dateKey, bucket);
    }
    if (r.isSubmitted) bucket.applied++;
    else bucket.drafts++;
    if (scope === 'all' || r.isSubmitted) {
      bucket.companies.add(r.companyName);
    }
  }

  // Build continuous daily series for chart
  let seriesStart: Date;
  if (windowStart) {
    seriesStart = windowStart;
  } else if (scopedRecords.length > 0) {
    const earliest = new Date(Math.min(...scopedRecords.map(r => r.timestamp)));
    const earliestDay = startOfLocalDay(earliest);
    const minStart = addDays(today, -13);
    const maxLookback = addDays(today, -179);
    seriesStart = earliestDay < maxLookback ? maxLookback : (earliestDay > minStart ? minStart : earliestDay);
  } else {
    seriesStart = addDays(today, -13);
  }

  const dailySeries: DailySeriesPoint[] = [];
  for (let d = new Date(seriesStart); d <= today; d = addDays(d, 1)) {
    const key = toLocalDateKey(d);
    const bucket = dateCountMap.get(key);
    const appliedCount = bucket?.applied || 0;
    const draftCount = scope === 'applied' ? 0 : (bucket?.drafts || 0);
    dailySeries.push({
      dateKey: key,
      shortLabel: formatShortDate(key),
      fullLabel: formatFullDate(key),
      appliedCount,
      draftCount,
      totalCount: appliedCount + draftCount,
      companies: bucket ? Array.from(bucket.companies) : [],
    });
  }

  // Best day & active days
  let bestDay: { dateKey: string; label: string; count: number } | null = null;
  const activeDateMap = new Map<string, number>();
  for (const r of scopedRecords) {
    activeDateMap.set(r.dateKey, (activeDateMap.get(r.dateKey) || 0) + 1);
  }
  const activeDays = activeDateMap.size;
  for (const [dateKey, count] of activeDateMap.entries()) {
    if (!bestDay || count > bestDay.count || (count === bestDay.count && dateKey > bestDay.dateKey)) {
      bestDay = { dateKey, label: formatFullDate(dateKey), count };
    }
  }

  // Current streak (computed from full history so range filters do not artificially break streaks)
  const allAppliedDates = new Set(
    allNormalized.filter(r => (scope === 'applied' ? r.isSubmitted : true)).map(r => r.dateKey)
  );
  let currentStreak = 0;
  let cursor = today;
  if (!allAppliedDates.has(toLocalDateKey(cursor))) {
    cursor = addDays(cursor, -1);
  }
  while (allAppliedDates.has(toLocalDateKey(cursor))) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }

  // 12-week (84-day) activity heatmap ending on the current week's Sunday
  const allDateMap = new Map<string, { count: number; companies: Set<string> }>();
  for (const r of allNormalized) {
    if (scope === 'applied' && !r.isSubmitted) continue;
    let bucket = allDateMap.get(r.dateKey);
    if (!bucket) {
      bucket = { count: 0, companies: new Set() };
      allDateMap.set(r.dateKey, bucket);
    }
    bucket.count++;
    bucket.companies.add(r.companyName);
  }
  const maxHeatCount = Math.max(1, ...Array.from(allDateMap.values()).map(v => v.count));
  const todayMonIndex = (today.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const endSunday = addDays(today, 6 - todayMonIndex);
  const heatStart = addDays(endSunday, -83); // 12 weeks * 7 days = 84 cells

  const heatmap: HeatmapCell[] = [];
  for (let i = 0; i < 84; i++) {
    const cellDate = addDays(heatStart, i);
    const key = toLocalDateKey(cellDate);
    const entry = allDateMap.get(key);
    const count = entry?.count || 0;
    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (count > 0) {
      const ratio = count / maxHeatCount;
      level = ratio >= 0.75 ? 4 : ratio >= 0.5 ? 3 : ratio >= 0.25 ? 2 : 1;
    }
    heatmap.push({
      dateKey: key,
      label: formatFullDate(key),
      count,
      level,
      companies: entry ? Array.from(entry.companies) : [],
      dayOfWeek: i % 7,
      weekIndex: Math.floor(i / 7),
      isFuture: cellDate > today,
    });
  }

  // Company breakdown
  const companyMap = new Map<string, {
    company: string;
    applied: number;
    drafts: number;
    fieldsFilled: number;
    lastTimestamp: number;
    portals: Set<string>;
    titles: Set<string>;
  }>();
  for (const r of scopedRecords) {
    const key = r.companyName.toLowerCase();
    let entry = companyMap.get(key);
    if (!entry) {
      entry = {
        company: r.companyName,
        applied: 0,
        drafts: 0,
        fieldsFilled: 0,
        lastTimestamp: r.timestamp,
        portals: new Set(),
        titles: new Set(),
      };
      companyMap.set(key, entry);
    }
    if (r.isSubmitted) entry.applied++;
    else entry.drafts++;
    entry.fieldsFilled += r.fieldsCount;
    if (r.timestamp > entry.lastTimestamp) entry.lastTimestamp = r.timestamp;
    entry.portals.add(r.portalName);
    if (r.jobTitle) entry.titles.add(r.jobTitle);
  }
  const companies: CompanyStat[] = Array.from(companyMap.entries())
    .map(([key, v]) => ({
      key,
      company: v.company,
      applied: v.applied,
      drafts: v.drafts,
      total: v.applied + v.drafts,
      fieldsFilled: v.fieldsFilled,
      lastTimestamp: v.lastTimestamp,
      lastDateLabel: formatFullDate(toLocalDateKey(v.lastTimestamp)),
      portals: Array.from(v.portals),
      titles: Array.from(v.titles),
    }))
    .sort((a, b) => (b.applied - a.applied) || (b.total - a.total) || (b.lastTimestamp - a.lastTimestamp));

  // Portal breakdown
  const portalMap = new Map<string, { applied: number; drafts: number }>();
  for (const r of scopedRecords) {
    const entry = portalMap.get(r.portalName) || { applied: 0, drafts: 0 };
    if (r.isSubmitted) entry.applied++;
    else entry.drafts++;
    portalMap.set(r.portalName, entry);
  }
  const totalForShare = Math.max(1, scopedRecords.length);
  const portals: PortalStat[] = Array.from(portalMap.entries())
    .map(([portal, v]) => ({
      portal,
      applied: v.applied,
      drafts: v.drafts,
      total: v.applied + v.drafts,
      sharePct: Math.round(((v.applied + v.drafts) / totalForShare) * 100),
    }))
    .sort((a, b) => (b.total - a.total) || (b.applied - a.applied));

  // Status breakdown (always across full windowRecords so funnel is clear)
  const statusMap = new Map<DraftStatus, number>();
  for (const r of windowRecords) {
    statusMap.set(r.status, (statusMap.get(r.status) || 0) + 1);
  }
  const totalStatus = Math.max(1, windowRecords.length);
  const statuses: StatusStat[] = (Object.keys(STATUS_LABELS) as DraftStatus[])
    .map(status => ({
      status,
      label: STATUS_LABELS[status],
      count: statusMap.get(status) || 0,
      sharePct: Math.round(((statusMap.get(status) || 0) / totalStatus) * 100),
    }))
    .filter(s => s.count > 0);

  // Weekday distribution (Mon=0..Sun=6)
  const weekdayCounts = [0, 0, 0, 0, 0, 0, 0];
  for (const r of scopedRecords) {
    const d = new Date(r.timestamp);
    const monIndex = (d.getDay() + 6) % 7;
    weekdayCounts[monIndex]++;
  }
  const weekdays: WeekdayStat[] = WEEKDAY_LABELS.map((label, idx) => ({
    label,
    dayIndex: idx,
    count: weekdayCounts[idx],
  }));

  const completionRate = windowRecords.length > 0
    ? Math.round((appliedRecords.length / windowRecords.length) * 100)
    : 0;

  let deltaAppliedPct: number | null = null;
  if (previousPeriodApplied !== null) {
    if (previousPeriodApplied === 0) {
      deltaAppliedPct = appliedRecords.length > 0 ? 100 : 0;
    } else {
      deltaAppliedPct = Math.round(((appliedRecords.length - previousPeriodApplied) / previousPeriodApplied) * 100);
    }
  }

  return {
    summary: {
      totalApplied: appliedRecords.length,
      totalDrafts: draftRecords.length,
      totalRecords: windowRecords.length,
      totalCompaniesApplied: companiesAppliedSet.size,
      totalCompaniesAll: companiesAllSet.size,
      totalFieldsFilled,
      avgFieldsPerApp,
      activeDays,
      currentStreak,
      bestDay,
      uniquePortals: portalSet.size,
      completionRate,
      previousPeriodApplied,
      deltaAppliedPct,
    },
    records: scopedRecords,
    dailySeries,
    heatmap,
    companies,
    portals,
    statuses,
    weekdays,
  };
}

/**
 * Neutralizes CSV formula injection characters (=, +, -, @, tab, CR) and safely quotes fields.
 */
function escapeCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildApplicationsCsv(records: NormalizedApplication[]): string {
  const header = ['Date', 'Company', 'Role', 'Portal', 'Status', 'Fields Filled', 'Domain', 'URL'];
  const rows = records.map(r => [
    r.dateKey,
    r.companyName,
    r.jobTitle,
    r.portalName,
    STATUS_LABELS[r.status] || r.status,
    r.fieldsCount,
    r.domain,
    r.url,
  ]);
  return [header, ...rows].map(row => row.map(escapeCsvCell).join(',')).join('\r\n');
}
