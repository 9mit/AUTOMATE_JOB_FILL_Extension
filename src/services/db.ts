import Dexie, { type Table } from 'dexie';
import { applicationUrl, canonicalApplicationUrl } from './urlIdentity';
export { applicationUrl, canonicalApplicationUrl } from './urlIdentity';
import type { CandidateProfile, ApplicationDraft } from '../types';
import { isSensitiveText } from './autofill/domSafety';

export interface StoredResume {
  id: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  rawText: string;
  uploadedAt: string;
}

export interface ExtensionSetting {
  key: string;
  value: any;
  updatedAt: string;
}

export interface ApplicationSubmission {
  id: string;
  draftId?: string;
  portalName: string;
  companyName: string;
  jobTitle: string;
  jobId?: string;
  url: string;
  domain: string;
  fieldsFilledCount: number;
  submittedAt: string;
  notes?: string;
}

export class AutoFillBotDatabase extends Dexie {
  candidateProfiles!: Table<CandidateProfile, string>;
  applicationDrafts!: Table<ApplicationDraft, string>;
  resumes!: Table<StoredResume, string>;
  settings!: Table<ExtensionSetting, string>;
  submissions!: Table<ApplicationSubmission, string>;

  constructor() {
    super('AutoFillBotDB');
    this.version(1).stores({
      candidateProfiles: 'id, updatedAt',
      applicationDrafts: 'id, portalName, url, domain, status, updatedAt',
      resumes: 'id, fileName, uploadedAt',
      settings: 'key, updatedAt',
    });
    this.version(2).stores({
      submissions: 'id, draftId, portalName, domain, submittedAt',
    });
  }
}

export const ApplyMateDatabase = AutoFillBotDatabase;
export const db = new AutoFillBotDatabase();

// Cross-origin shared storage keys for Chrome Extension contexts
export const STORAGE_KEYS = {
  PROFILE: 'autofillbot_candidate_profile',
  DRAFTS: 'autofillbot_drafts',
  SUBMISSIONS: 'autofillbot_submissions',
  RESUMES: 'autofillbot_resumes',
  SETTINGS: 'autofillbot_settings',
};

async function getStorageItem<T>(key: string): Promise<T | null> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    try {
      const res = await chrome.storage.local.get(key);
      return (res && res[key] !== undefined) ? (res[key] as T) : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function setStorageItem<T>(key: string, value: T): Promise<void> {
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    try {
      await chrome.storage.local.set({ [key]: value });
    } catch {
      // Ignore background context disconnection
    }
  }
}

// Default Candidate Profile template
export function createEmptyProfile(): CandidateProfile {
  return {
    id: 'default',
    personalInfo: {
      fullName: '',
      email: '',
      phone: '',
      dob: '',
      gender: '',
      city: '',
      state: '',
      country: '',
      linkedinUrl: '',
      githubUrl: '',
      portfolioUrl: '',
    },
    education: [],
    experience: [],
    internships: [],
    projects: [],
    skills: {
      languages: [],
      frameworks: [],
      libraries: [],
      databases: [],
      cloud: [],
      tools: [],
    },
    certifications: [],
    preferences: {
      preferredLocation: '',
      willingToRelocate: '',
      workplaceType: '',
      shiftPreference: '',
      willingToTravel: '',
    },
    commonQuestions: {
      aboutYourself: '',
      whyJoinCompany: '',
      whyInterestedInRole: '',
      strengths: '',
      careerGoals: '',
      mostImportantProject: '',
      problemSolved: '',
      whatMakesYouSuitable: '',
      customAnswers: {},
    },
    updatedAt: new Date().toISOString(),
  };
}

function countProfileDataPoints(p?: CandidateProfile | null): number {
  if (!p) return 0;
  let score = 0;
  if (p.personalInfo) {
    if (p.personalInfo.fullName?.trim()) score += 10;
    if (p.personalInfo.email?.trim()) score += 5;
    if (p.personalInfo.phone?.trim()) score += 5;
    if (p.personalInfo.city?.trim()) score += 2;
    if (p.personalInfo.state?.trim()) score += 2;
    if (p.personalInfo.linkedinUrl?.trim()) score += 2;
    if (p.personalInfo.githubUrl?.trim()) score += 2;
    if (p.personalInfo.dob?.trim()) score += 2;
  }
  if (Array.isArray(p.education) && p.education.length > 0) score += p.education.length * 3;
  if (Array.isArray(p.experience) && p.experience.length > 0) score += p.experience.length * 3;
  if (Array.isArray(p.internships) && p.internships.length > 0) score += p.internships.length * 2;
  if (Array.isArray(p.projects) && p.projects.length > 0) score += p.projects.length * 2;
  if (p.skills) {
    const totalSkills =
      (p.skills.languages?.length || 0) +
      (p.skills.frameworks?.length || 0) +
      (p.skills.tools?.length || 0) +
      (p.skills.databases?.length || 0) +
      (p.skills.cloud?.length || 0) +
      (p.skills.libraries?.length || 0);
    score += totalSkills;
  }
  if (p.resumeFileName) score += 5;
  if (p.preferences) {
    for (const val of Object.values(p.preferences)) {
      if (typeof val === 'string' && val.trim()) score += 1;
    }
  }
  if (p.commonQuestions) {
    for (const [key, val] of Object.entries(p.commonQuestions)) {
      if (key !== 'customAnswers' && typeof val === 'string' && val.trim()) score += 2;
    }
    const customCount = Object.keys(p.commonQuestions.customAnswers || {}).length;
    score += customCount * 2;
  }
  return score;
}

/**
 * Merges two CandidateProfiles intelligently:
 * Non-empty string values always supersede empty strings.
 * Arrays and skill sets are cleanly combined or deduplicated.
 * If both profiles have distinct non-empty values for a scalar field,
 * the value from the more complete (or newer) profile is chosen.
 */
export function mergeCandidateProfiles(
  primary?: CandidateProfile | null,
  secondary?: CandidateProfile | null
): CandidateProfile {
  const base = createEmptyProfile();
  if (!primary && !secondary) return base;
  if (!primary) return { ...base, ...secondary, personalInfo: { ...base.personalInfo, ...(secondary?.personalInfo || {}) } };
  if (!secondary) return { ...base, ...primary, personalInfo: { ...base.personalInfo, ...(primary?.personalInfo || {}) } };

  const primaryScore = countProfileDataPoints(primary);
  const secondaryScore = countProfileDataPoints(secondary);
  const primaryTime = primary.updatedAt ? new Date(primary.updatedAt).getTime() : 0;
  const secondaryTime = secondary.updatedAt ? new Date(secondary.updatedAt).getTime() : 0;

  // Decide winner for scalar conflicts when both are non-empty
  const preferPrimary = primaryScore !== secondaryScore ? primaryScore >= secondaryScore : primaryTime >= secondaryTime;
  const preferred = preferPrimary ? primary : secondary;
  const alternate = preferPrimary ? secondary : primary;

  // Helper to pick non-empty scalar string
  const pickString = (v1?: string, v2?: string): string => {
    const s1 = (v1 || '').trim();
    const s2 = (v2 || '').trim();
    if (s1 && !s2) return v1!;
    if (s2 && !s1) return v2!;
    if (s1 && s2) return preferPrimary ? v1! : v2!;
    return '';
  };

  const personalInfo = {
    fullName: pickString(primary.personalInfo?.fullName, secondary.personalInfo?.fullName),
    email: pickString(primary.personalInfo?.email, secondary.personalInfo?.email),
    phone: pickString(primary.personalInfo?.phone, secondary.personalInfo?.phone),
    dob: pickString(primary.personalInfo?.dob, secondary.personalInfo?.dob),
    gender: pickString(primary.personalInfo?.gender, secondary.personalInfo?.gender),
    city: pickString(primary.personalInfo?.city, secondary.personalInfo?.city),
    state: pickString(primary.personalInfo?.state, secondary.personalInfo?.state),
    country: pickString(primary.personalInfo?.country, secondary.personalInfo?.country),
    linkedinUrl: pickString(primary.personalInfo?.linkedinUrl, secondary.personalInfo?.linkedinUrl),
    githubUrl: pickString(primary.personalInfo?.githubUrl, secondary.personalInfo?.githubUrl),
    portfolioUrl: pickString(primary.personalInfo?.portfolioUrl, secondary.personalInfo?.portfolioUrl),
  };

  const pickArray = <T>(a1?: T[], a2?: T[]): T[] => {
    const arr1 = Array.isArray(a1) ? a1 : [];
    const arr2 = Array.isArray(a2) ? a2 : [];
    if (arr1.length > 0 && arr2.length === 0) return arr1;
    if (arr2.length > 0 && arr1.length === 0) return arr2;
    return preferPrimary ? arr1 : arr2;
  };

  const mergeSkillsCategory = (c1?: string[], c2?: string[]): string[] => {
    return Array.from(new Set([...(c1 || []), ...(c2 || [])]));
  };

  const skills = {
    languages: mergeSkillsCategory(primary.skills?.languages, secondary.skills?.languages),
    frameworks: mergeSkillsCategory(primary.skills?.frameworks, secondary.skills?.frameworks),
    libraries: mergeSkillsCategory(primary.skills?.libraries, secondary.skills?.libraries),
    databases: mergeSkillsCategory(primary.skills?.databases, secondary.skills?.databases),
    cloud: mergeSkillsCategory(primary.skills?.cloud, secondary.skills?.cloud),
    tools: mergeSkillsCategory(primary.skills?.tools, secondary.skills?.tools),
  };

  const preferences = {
    ...base.preferences,
    ...(alternate.preferences || {}),
    ...(preferred.preferences || {}),
    preferredLocation: pickString(primary.preferences?.preferredLocation, secondary.preferences?.preferredLocation),
  };

  const primaryCustom = primary.commonQuestions?.customAnswers || {};
  const secondaryCustom = secondary.commonQuestions?.customAnswers || {};
  const mergedCustomRaw = primaryTime >= secondaryTime
    ? { ...secondaryCustom, ...primaryCustom }
    : { ...primaryCustom, ...secondaryCustom };
  const mergedCustom: Record<string, string> = {};
  const seenNormalizedCustom = new Map<string, string>();
  for (const [k, v] of Object.entries(mergedCustomRaw)) {
    const cleanKey = k.trim();
    if (!cleanKey || typeof v !== 'string' || !v.trim()) continue;
    const norm = cleanKey.toLowerCase().replace(/\((?:required|optional)\)/gi, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    if (!norm) continue;
    const existingKey = seenNormalizedCustom.get(norm);
    if (existingKey) {
      delete mergedCustom[existingKey];
    }
    seenNormalizedCustom.set(norm, cleanKey);
    mergedCustom[cleanKey] = v;
  }

  const commonQuestions = {
    ...base.commonQuestions,
    ...(alternate.commonQuestions || {}),
    ...(preferred.commonQuestions || {}),
    aboutYourself: pickString(primary.commonQuestions?.aboutYourself, secondary.commonQuestions?.aboutYourself),
    whyJoinCompany: pickString(primary.commonQuestions?.whyJoinCompany, secondary.commonQuestions?.whyJoinCompany),
    whyInterestedInRole: pickString(primary.commonQuestions?.whyInterestedInRole, secondary.commonQuestions?.whyInterestedInRole),
    strengths: pickString(primary.commonQuestions?.strengths, secondary.commonQuestions?.strengths),
    careerGoals: pickString(primary.commonQuestions?.careerGoals, secondary.commonQuestions?.careerGoals),
    mostImportantProject: pickString(primary.commonQuestions?.mostImportantProject, secondary.commonQuestions?.mostImportantProject),
    problemSolved: pickString(primary.commonQuestions?.problemSolved, secondary.commonQuestions?.problemSolved),
    whatMakesYouSuitable: pickString(primary.commonQuestions?.whatMakesYouSuitable, secondary.commonQuestions?.whatMakesYouSuitable),
    customAnswers: mergedCustom,
  };

  const resumeFileName = pickString(primary.resumeFileName, secondary.resumeFileName) || undefined;
  const resumeFileDate = pickString(primary.resumeFileDate, secondary.resumeFileDate) || undefined;

  return {
    id: 'default',
    personalInfo,
    education: pickArray(primary.education, secondary.education),
    experience: pickArray(primary.experience, secondary.experience),
    internships: pickArray(primary.internships, secondary.internships),
    projects: pickArray(primary.projects, secondary.projects),
    skills,
    certifications: pickArray(primary.certifications, secondary.certifications),
    preferences,
    commonQuestions,
    resumeFileName,
    resumeFileDate,
    updatedAt: new Date(Math.max(primaryTime, secondaryTime, Date.now())).toISOString(),
  };
}

/**
 * Storage helper operations
 */
/** Content scripts must not mirror candidate profiles into the website's IndexedDB. */
export async function getAutofillProfile(): Promise<CandidateProfile> {
  if (typeof chrome === 'undefined' || !chrome.storage?.local) throw new Error('Extension storage unavailable');
  const shared = await chrome.storage.local.get(STORAGE_KEYS.PROFILE);
  return mergeCandidateProfiles(undefined, shared[STORAGE_KEYS.PROFILE] as CandidateProfile | undefined);
}

export async function getCandidateProfile(): Promise<CandidateProfile> {
  const shared = await getStorageItem<CandidateProfile>(STORAGE_KEYS.PROFILE);
  let profile: CandidateProfile | undefined;
  try {
    profile = await db.candidateProfiles.get('default');
  } catch {}

  const merged = mergeCandidateProfiles(profile, shared);

  // Keep both Dexie and chrome.storage.local consistent with merged data
  try {
    await db.candidateProfiles.put(merged);
  } catch {}
  await setStorageItem(STORAGE_KEYS.PROFILE, merged);

  return merged;
}

export async function saveCandidateProfile(profile: CandidateProfile): Promise<void> {
  if (!profile) return;
  if (!profile.id) {
    profile.id = 'default';
  }
  profile.updatedAt = new Date().toISOString();
  try {
    await db.candidateProfiles.put(profile);
  } catch (err) {
    console.warn('AutoFillBot: db.candidateProfiles.put error:', err);
  }
  await setStorageItem(STORAGE_KEYS.PROFILE, profile);

  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED', profile }).catch(() => {});
    } catch {
      // Ignore background context disconnection
    }
  }

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('autofillbot_profile_updated', { detail: profile }));
    } catch {}
  }
}

export async function getDraftByUrl(url: string): Promise<ApplicationDraft | undefined> {
  const cleanUrl = applicationUrl(url);
  const canonical = canonicalApplicationUrl(url);

  const draftsMap = await getStorageItem<Record<string, ApplicationDraft>>(STORAGE_KEYS.DRAFTS);
  if (draftsMap) {
    const list = Object.values(draftsMap).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    const exact = list.find(d => applicationUrl(d.url) === cleanUrl);
    if (exact) return exact;
    const byCanon = list.find(d => canonicalApplicationUrl(d.url) === canonical);
    if (byCanon) return byCanon;
  }

  const allDrafts = await db.applicationDrafts.orderBy('updatedAt').reverse().toArray();
  return (
    allDrafts.find(d => applicationUrl(d.url) === cleanUrl) ||
    allDrafts.find(d => canonicalApplicationUrl(d.url) === canonical)
  );
}

export async function duplicateProfileToDraft(
  portalName: string,
  url: string,
  jobTitle: string,
  companyName: string = 'Recruitment Company'
): Promise<ApplicationDraft> {
  const profile = await getCandidateProfile();
  const normalizedUrl = url.includes('://') ? url : `https://${url}`;
  const cleanUrl = applicationUrl(normalizedUrl);
  const canonUrl = canonicalApplicationUrl(normalizedUrl);

  // Reuse an existing matching non-submitted draft instead of creating a duplicate
  const existingDrafts = await getAllDrafts();
  const existingMatch = existingDrafts.find(
    d =>
      d.status !== 'submitted' &&
      canonicalApplicationUrl(d.url) === canonUrl &&
      areJobTitlesCompatible(d.jobTitle, jobTitle)
  );
  if (existingMatch) {
    existingMatch.portalName = portalName || existingMatch.portalName;
    existingMatch.companyName = companyName || existingMatch.companyName;
    if (jobTitle && !isGenericJobTitle(jobTitle)) {
      existingMatch.jobTitle = jobTitle;
    }
    await saveApplicationDraft(existingMatch);
    return existingMatch;
  }

  const draftId = `draft_${encodeURIComponent(portalName)}_${Date.now()}`;

  let domain = 'localhost';
  try {
    domain = new URL(normalizedUrl).hostname;
  } catch {
    domain = url.replace(/^https?:\/\//i, '').split('/')[0] || 'careers';
  }
  
  // Pre-seed basic form answers from profile
  const answers: Record<string, any> = {};
  if (profile.personalInfo.fullName) {
    answers['fullName'] = {
      selector: 'input[name="candidate_name"]',
      fieldName: 'fullName',
      label: 'Full Name',
      fieldType: 'text',
      value: profile.personalInfo.fullName,
      timestamp: Date.now(),
    };
  }
  if (profile.personalInfo.email) {
    answers['email'] = {
      selector: 'input[type="email"]',
      fieldName: 'email',
      label: 'Email',
      fieldType: 'email',
      value: profile.personalInfo.email,
      timestamp: Date.now(),
    };
  }
  if (profile.personalInfo.phone) {
    answers['phone'] = {
      selector: 'input[type="tel"]',
      fieldName: 'phone',
      label: 'Phone',
      fieldType: 'tel',
      value: profile.personalInfo.phone,
      timestamp: Date.now(),
    };
  }

  const newDraft: ApplicationDraft = {
    id: draftId,
    portalName,
    companyName,
    jobTitle,
    url: cleanUrl,
    domain,
    formAnswers: answers,
    status: 'draft',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    lastSavedTimestamp: Date.now(),
  };

  await saveApplicationDraft(newDraft);
  return newDraft;
}

export async function saveApplicationDraft(draft: ApplicationDraft): Promise<void> {
  draft.updatedAt = new Date().toISOString();
  draft.lastSavedTimestamp = Date.now();
  await db.applicationDrafts.put(draft);

  // Sync to shared storage
  const draftsMap = (await getStorageItem<Record<string, ApplicationDraft>>(STORAGE_KEYS.DRAFTS)) || {};
  draftsMap[draft.id] = draft;
  await setStorageItem(STORAGE_KEYS.DRAFTS, draftsMap);
}

export async function getAllDrafts(): Promise<ApplicationDraft[]> {
  const draftsMap = await getStorageItem<Record<string, ApplicationDraft>>(STORAGE_KEYS.DRAFTS);
  const fromDexie = await db.applicationDrafts.toArray();

  if (draftsMap) {
    const fromStorage = Object.values(draftsMap);
    const map = new Map<string, ApplicationDraft>();
    for (const d of fromDexie) map.set(d.id, d);
    for (const d of fromStorage) {
      const existing = map.get(d.id);
      if (!existing || new Date(d.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
        map.set(d.id, d);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
  }

  return fromDexie.sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export async function deleteDraft(id: string): Promise<void> {
  await db.applicationDrafts.delete(id);
  const draftsMap = await getStorageItem<Record<string, ApplicationDraft>>(STORAGE_KEYS.DRAFTS);
  if (draftsMap && draftsMap[id]) {
    delete draftsMap[id];
    await setStorageItem(STORAGE_KEYS.DRAFTS, draftsMap);
  }
}

/**
 * Detects whether a URL belongs to a general search engine, social media, video platform,
 * or authentication portal where form drafts should NEVER be recorded.
 */
export function isExcludedDomain(urlOrDomain: string): boolean {
  if (!urlOrDomain) return false;
  try {
    const normalized = urlOrDomain.includes('://') ? urlOrDomain : `https://${urlOrDomain}`;
    const parsed = new URL(normalized);
    const host = parsed.hostname.toLowerCase();
    const pathname = parsed.pathname.toLowerCase();

    // Whitelist supported Google Forms & Google Careers
    if (
      (host.includes('docs.google.') || host.includes('forms.gle')) &&
      (pathname.includes('/forms/') || host.includes('forms.gle'))
    ) {
      return false;
    }
    if (
      host.startsWith('careers.google.') ||
      ((host === 'google.com' || host.endsWith('.google.com')) && (pathname.startsWith('/about/careers') || pathname.startsWith('/careers')))
    ) {
      return false;
    }

    // Whitelist supported Microsoft Forms
    if (host.includes('forms.office.com') || host.includes('forms.microsoft.com')) {
      return false;
    }

    // Blocklist general non-job domains (covers all regional TLDs like google.co.in, youtube.co.uk, etc.)
    const blockedPattern = /(?:^|\.)(?:google|youtube|reddit|facebook|twitter|instagram|tiktok|netflix|amazon|wikipedia|wikimedia|yahoo|bing|duckduckgo|twitch|spotify|ebay|walmart|quora|pinterest|tumblr|discord|aliexpress|recaptcha|doubleclick|googlesyndication|googleadservices|hcaptcha|cloudflare|threads|bluesky|vimeo|disneyplus|hulu|target|bestbuy|etsy|imdb|cnn|bbc|nytimes|mistral|anthropic|claude|openai|chatgpt|perplexity|cohere|groq|deepseek|openrouter|github|gitlab|bitbucket|stackoverflow|stackexchange|medium|notion|slack|zoom|figma|canva|dropbox|atlassian|jira|confluence|trello)\.[a-z]{2,}(?:\.[a-z]{2,})?$/i;

    if (blockedPattern.test(host)) {
      return true;
    }

    if (host === 'x.com' || host.endsWith('.x.com') || host === 't.co' || host.endsWith('.t.co') || host === 'ai.com' || host.endsWith('.ai.com')) {
      return true;
    }
    if (
      host === 'ogs.google.com' ||
      host === 'accounts.google.com' ||
      host === 'accounts.youtube.com' ||
      host.includes('mistral.ai') ||
      host.includes('claude.ai') ||
      host.includes('openai.com') ||
      host.includes('chatgpt.com') ||
      host.includes('groq.com') ||
      host.includes('deepseek.com') ||
      host.includes('openrouter.ai')
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

/**
 * Checks whether a URL or domain belongs to a recognized ATS, job board, career site,
 * or supported job application form.
 */
export function isJobRelatedUrl(urlOrDomain?: string, domain?: string): boolean {
  if (!urlOrDomain && !domain) return false;
  const target = (urlOrDomain || '').toLowerCase();
  const host = (domain || '').toLowerCase();
  const full = `${target} ${host}`;

  // If permanently excluded domain, return false immediately
  if (isExcludedDomain(target || host)) {
    return false;
  }

  // Articles, news, questions, documentation, blogs, or code repositories are NOT job application portals
  if (/\/(?:articles?|blogs?|questions?|docs?|documentation|wiki|posts?|news|repo|issues?|pull|commit|discussions?)\//i.test(target)) {
    return false;
  }

  const atsPlatforms = [
    'jio.com',
    'greenhouse.io',
    'lever.co',
    'myworkdayjobs.com',
    'workday.com',
    'ashbyhq.com',
    'taleo.net',
    'bamboohr.com',
    'smartrecruiters.com',
    'icims.com',
    'jobvite.com',
    'applytojob.com',
    'recruitee.com',
    'breezy.hr',
    'successfactors.com',
    'brassring.com',
    'rippling.com',
    'indeed.com',
    'naukri.com',
    'glassdoor.com',
    'wellfound.com',
    'ziprecruiter.com',
    'linkedin.com/jobs',
    'workable.com',
    'jazzhr.com',
    'personio.',
    'jobylon.com',
    'pinpointhq.com',
    'teamtailor.com',
    'polymersearch.com',
    'ultipro.com',
    'dayforcehcm.com',
    'adp.com',
    'turbohire.co',
  ];

  if (atsPlatforms.some(p => full.includes(p))) {
    return true;
  }

  if (
    full.includes('docs.google.com/forms') ||
    full.includes('forms.gle') ||
    full.includes('forms.office.com') ||
    full.includes('forms.microsoft.com')
  ) {
    return true;
  }

  // Dedicated subdomains: careers., jobs., recruitment., hiring., apply.
  if (/(?:^|\.)(?:careers?|jobs?|recruitment|hiring|talent|apply)\./i.test(host || target)) {
    return true;
  }

  // Dedicated career paths: /careers/, /jobs/, /job-posting/, /positions/, or /apply/<jobId>
  if (/\/(?:careers?|jobs?|job-posting|job-detail|positions?|openings?)(?:\/|$|\?)/i.test(target)) {
    return true;
  }

  if (/\/(?:apply|application|candidate)\/(?:[a-zA-Z0-9_-]+|\d+)/i.test(target)) {
    return true;
  }

  if (/\/(?:frmcandidate\.aspx|frmlogin\.aspx|frmjobsearch\.aspx)/i.test(target)) {
    return true;
  }

  return false;
}

/**
 * Checks whether AutoFillBot is enabled for a given URL or domain.
 * By default, AutoFillBot is ONLY enabled on recognized job portals or forms.
 * On random non-job websites, it remains disabled unless explicitly enabled by the user.
 */
export async function isSiteEnabledForUrl(url: string, domain?: string): Promise<boolean> {
  if (!url) return false;
  let host = (domain || '').toLowerCase().replace(/^www\./, '');
  if (!host) {
    try {
      const parsed = new URL(url.includes('://') ? url : `https://${url}`);
      host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return false;
    }
  }

  if (isExcludedDomain(url)) {
    return false;
  }

  // Check user explicit per-site preference
  const siteMap = (await getStorageItem<Record<string, boolean>>('autofillbot_site_enabled_map')) || {};
  if (siteMap[host] !== undefined) {
    return siteMap[host];
  }

  // Fallback: check Dexie setting
  try {
    const setting = await db.settings.get(`site_enabled_${host}`);
    if (setting && typeof setting.value === 'boolean') {
      return setting.value;
    }
  } catch {}

  // By default, AutoFillBot is ONLY enabled on recognized job portals
  return isJobRelatedUrl(url, host);
}

/**
 * Persists user preference to enable or disable AutoFillBot for a specific website domain.
 */
export async function setSiteEnabledForDomain(domain: string, enabled: boolean): Promise<void> {
  const host = domain.toLowerCase().replace(/^www\./, '');
  const siteMap = (await getStorageItem<Record<string, boolean>>('autofillbot_site_enabled_map')) || {};
  siteMap[host] = enabled;
  await setStorageItem('autofillbot_site_enabled_map', siteMap);

  try {
    await db.settings.put({
      key: `site_enabled_${host}`,
      value: enabled,
      updatedAt: new Date().toISOString(),
    });
  } catch {}
}

/**
 * Determines whether an application draft is an unwanted mock / empty record generated
 * from normal web browsing (e.g. YouTube, Google, Reddit, ogs.google.com).
 */
export function isMockApplicationDraft(draft: ApplicationDraft): boolean {
  if (draft.status === 'submitted') return false;

  const answersCount = Object.keys(draft.formAnswers || {}).length;

  if (isExcludedDomain(draft.url) || isExcludedDomain(draft.domain)) {
    return true;
  }

  const host = (draft.domain || draft.url || '').toLowerCase();
  if (['youtube', 'reddit', 'google', 'recaptcha', 'ogs.google'].some(k => host.includes(k))) {
    return true;
  }

  if (answersCount === 0 && !isJobRelatedUrl(draft.url, draft.domain)) {
    return true;
  }

  return false;
}

/**
 * Purges empty, unwanted, or mock application drafts generated from web browsing
 * (e.g. 0 answers saved on YouTube, Google, Reddit, etc.) while preserving
 * legitimate user job applications.
 */
export async function deleteMockApplications(): Promise<number> {
  const all = await getAllDrafts();
  const mockDrafts = all.filter(isMockApplicationDraft);

  for (const draft of mockDrafts) {
    await deleteDraft(draft.id);
    await deleteSubmission(draft.id);
  }

  return mockDrafts.length;
}

export async function saveResume(resume: StoredResume): Promise<void> {
  try {
    await db.resumes.put(resume);
  } catch {}
  await setStorageItem(STORAGE_KEYS.RESUMES, [resume]);
}

export async function getLatestResume(): Promise<StoredResume | undefined> {
  try {
    const resumes = await db.resumes.orderBy('uploadedAt').reverse().toArray();
    if (resumes.length > 0) return resumes[0];
  } catch {}

  const shared = await getStorageItem<StoredResume[]>(STORAGE_KEYS.RESUMES);
  if (Array.isArray(shared) && shared.length > 0) {
    return shared[0];
  }
  return undefined;
}

export async function deleteResume(id: string): Promise<void> {
  try {
    await db.resumes.delete(id);
  } catch {}
  await setStorageItem(STORAGE_KEYS.RESUMES, []);
}

function isGenericJobTitle(title?: string): boolean {
  const norm = (title || '').trim().toLowerCase();
  return !norm || norm === 'job application' || norm === 'active tab' || norm === 'application' || norm === 'form';
}

function areJobTitlesCompatible(titleA?: string, titleB?: string): boolean {
  if (isGenericJobTitle(titleA) || isGenericJobTitle(titleB)) return true;
  return (titleA || '').trim().toLowerCase() === (titleB || '').trim().toLowerCase();
}

function normalizeHost(urlOrDomain?: string): string {
  const raw = (urlOrDomain || '').trim().toLowerCase();
  if (!raw) return '';
  try {
    const parsed = new URL(raw.includes('://') ? raw : `https://${raw}`);
    return parsed.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return raw.replace(/^www\./, '').split('/')[0] || '';
  }
}

export function isDuplicateApplicationRecord(
  a: { id?: string; draftId?: string; url: string; domain?: string; jobId?: string; jobTitle?: string; companyName?: string; portalName?: string },
  b: { id?: string; draftId?: string; url: string; domain?: string; jobId?: string; jobTitle?: string; companyName?: string; portalName?: string }
): boolean {
  if (a.draftId && b.draftId && a.draftId === b.draftId) return true;
  const domA = normalizeHost(a.domain || a.url);
  const domB = normalizeHost(b.domain || b.url);
  if (a.jobId?.trim() && b.jobId?.trim() && domA && domA === domB) {
    return a.jobId.trim().toLowerCase() === b.jobId.trim().toLowerCase();
  }
  const canonA = canonicalApplicationUrl(a.url);
  const canonB = canonicalApplicationUrl(b.url);
  if (canonA && canonB && canonA === canonB) {
    return areJobTitlesCompatible(a.jobTitle, b.jobTitle);
  }
  // Same non-generic company across different URLs is a duplicate unless a clearly different job is applied
  const cleanComp = (r: { companyName?: string; portalName?: string }) =>
    (r.companyName || '')
      .replace(/\s*\((?:Workday|Greenhouse|Lever|Ashby|Taleo|BambooHR|SmartRecruiters|iCIMS|TurboHire)\)\s*$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const genericComps = new Set([
    '', 'job form', 'google forms', 'microsoft forms', 'turbohire', 'workday',
    'greenhouse', 'lever', 'ashby', 'taleo', 'bamboohr', 'smartrecruiters',
    'icims', 'jobvite', 'linkedin', 'indeed', 'naukri', 'recruitment portal',
    'recruitment company', 'active tab', 'unknown', 'local',
  ]);
  const compA = cleanComp(a);
  const compB = cleanComp(b);
  if (compA && compB && compA === compB && !genericComps.has(compA)) {
    const idA = (a.jobId || '').trim().toLowerCase();
    const idB = (b.jobId || '').trim().toLowerCase();
    if (idA && idB && idA !== idB) return false;
    return areJobTitlesCompatible(a.jobTitle, b.jobTitle);
  }
  return false;
}

export function normalizeQuestionKey(text: string): string {
  return (text || '')
    .toLowerCase()
    .replace(/\((?:required|optional)\)/gi, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

async function syncSubmissionsToStorage(submission: ApplicationSubmission): Promise<void> {
  const existingList = (await getStorageItem<ApplicationSubmission[]>(STORAGE_KEYS.SUBMISSIONS)) || [];
  const idx = existingList.findIndex(s => s.id === submission.id || (submission.draftId && s.draftId === submission.draftId));
  if (idx !== -1) {
    existingList[idx] = submission;
  } else {
    existingList.unshift(submission);
  }
  await setStorageItem(STORAGE_KEYS.SUBMISSIONS, existingList);
}

export async function recordSubmission(submissionData: {
  draftId?: string;
  portalName: string;
  companyName?: string;
  jobTitle?: string;
  jobId?: string;
  url: string;
  domain?: string;
  fieldsFilledCount?: number;
  submittedAt?: string;
  notes?: string;
}): Promise<ApplicationSubmission> {
  let domain = submissionData.domain;
  if (!domain && submissionData.url) {
    try {
      domain = new URL(submissionData.url).hostname;
    } catch {
      domain = 'local';
    }
  }

  const existingSubs = await getAllSubmissions();

  // Deduplication 1: Check by draftId
  if (submissionData.draftId) {
    const existing = existingSubs.find(s => s.draftId === submissionData.draftId);
    if (existing) {
      existing.fieldsFilledCount = Math.max(existing.fieldsFilledCount, submissionData.fieldsFilledCount || 0);
      existing.submittedAt = submissionData.submittedAt || existing.submittedAt;
      if (submissionData.companyName && isGenericJobTitle(existing.companyName)) {
        existing.companyName = submissionData.companyName;
      }
      if (submissionData.jobTitle && isGenericJobTitle(existing.jobTitle)) {
        existing.jobTitle = submissionData.jobTitle;
      }
      if (submissionData.notes) existing.notes = submissionData.notes;
      await db.submissions.put(existing);
      await syncSubmissionsToStorage(existing);
      return existing;
    }
  }

  // Deduplication 2: Check by canonical application identity (URL / jobId / compatible title)
  const duplicateByIdentity = existingSubs.find(s =>
    isDuplicateApplicationRecord(s, {
      draftId: submissionData.draftId,
      url: submissionData.url,
      domain,
      jobId: submissionData.jobId,
      jobTitle: submissionData.jobTitle,
    })
  );
  if (duplicateByIdentity) {
    duplicateByIdentity.fieldsFilledCount = Math.max(
      duplicateByIdentity.fieldsFilledCount,
      submissionData.fieldsFilledCount || 0
    );
    if (submissionData.draftId && !duplicateByIdentity.draftId) {
      duplicateByIdentity.draftId = submissionData.draftId;
    }
    if (submissionData.jobTitle && isGenericJobTitle(duplicateByIdentity.jobTitle)) {
      duplicateByIdentity.jobTitle = submissionData.jobTitle;
    }
    if (submissionData.notes) duplicateByIdentity.notes = submissionData.notes;
    await db.submissions.put(duplicateByIdentity);
    await syncSubmissionsToStorage(duplicateByIdentity);
    return duplicateByIdentity;
  }

  // Deduplication 3: Fallback check by base URL within 2 minutes to prevent double-submit counting
  const cleanUrl = (submissionData.url || '').split('?')[0];
  const now = Date.now();
  const recentDuplicate = existingSubs.find(s => {
    const sameUrl = s.url.split('?')[0] === cleanUrl || s.url === submissionData.url;
    const timeDiff = Math.abs(now - new Date(s.submittedAt).getTime());
    return sameUrl && timeDiff < 120000 && areJobTitlesCompatible(s.jobTitle, submissionData.jobTitle);
  });
  if (recentDuplicate) {
    recentDuplicate.fieldsFilledCount = Math.max(recentDuplicate.fieldsFilledCount, submissionData.fieldsFilledCount || 0);
    if (submissionData.notes) recentDuplicate.notes = submissionData.notes;
    await db.submissions.put(recentDuplicate);
    await syncSubmissionsToStorage(recentDuplicate);
    return recentDuplicate;
  }

  const id = `sub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const record: ApplicationSubmission = {
    id,
    draftId: submissionData.draftId,
    portalName: submissionData.portalName,
    companyName: submissionData.companyName || submissionData.portalName,
    jobTitle: submissionData.jobTitle || 'Job Application',
    jobId: submissionData.jobId,
    url: submissionData.url,
    domain: domain || 'unknown',
    fieldsFilledCount: submissionData.fieldsFilledCount || 0,
    submittedAt: submissionData.submittedAt || new Date().toISOString(),
    notes: submissionData.notes,
  };

  await db.submissions.put(record);
  await syncSubmissionsToStorage(record);

  // Mark matching draft as submitted
  if (submissionData.draftId) {
    const draft = await db.applicationDrafts.get(submissionData.draftId);
    if (draft) {
      draft.status = 'submitted';
      await saveApplicationDraft(draft);
    }
  } else if (submissionData.url) {
    const draft = await getDraftByUrl(submissionData.url);
    if (draft) {
      draft.status = 'submitted';
      await saveApplicationDraft(draft);
    }
  }

  return record;
}

export async function getAllSubmissions(): Promise<ApplicationSubmission[]> {
  const fromStorage = await getStorageItem<ApplicationSubmission[]>(STORAGE_KEYS.SUBMISSIONS);
  const fromDexie = await db.submissions.toArray();

  if (fromStorage && Array.isArray(fromStorage)) {
    const map = new Map<string, ApplicationSubmission>();
    for (const s of fromDexie) map.set(s.id, s);
    for (const s of fromStorage) map.set(s.id, s);
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
  }

  return fromDexie.sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
  );
}

/**
 * Counts unique applied/submitted applications across submissions and submitted drafts,
 * preventing duplicate records or linked draft+submission pairs from inflating the count.
 */
export function countUniqueApplies(
  submissions: ApplicationSubmission[],
  drafts: ApplicationDraft[]
): number {
  const uniqueRecords: Array<{
    id?: string;
    draftId?: string;
    url: string;
    domain?: string;
    jobId?: string;
    jobTitle?: string;
  }> = [];

  for (const sub of submissions) {
    if (!uniqueRecords.some(existing => isDuplicateApplicationRecord(existing, sub))) {
      uniqueRecords.push(sub);
    }
  }

  for (const draft of drafts) {
    if (draft.status !== 'submitted') continue;
    const draftAsSub = {
      draftId: draft.id,
      url: draft.url,
      domain: draft.domain,
      jobId: draft.jobId,
      jobTitle: draft.jobTitle,
    };
    const matchesExisting = uniqueRecords.some(
      existing =>
        existing.draftId === draft.id ||
        isDuplicateApplicationRecord(existing, draftAsSub)
    );
    if (!matchesExisting) {
      uniqueRecords.push(draftAsSub);
    }
  }

  return uniqueRecords.length;
}

export async function getUniqueAppliesCount(): Promise<number> {
  const [subs, drafts] = await Promise.all([getAllSubmissions(), getAllDrafts()]);
  return countUniqueApplies(subs, drafts);
}

function groupDuplicates<T extends { id?: string; draftId?: string; url: string; domain?: string; jobId?: string; jobTitle?: string }>(
  items: T[]
): T[][] {
  const groups: T[][] = [];
  for (const item of items) {
    const group = groups.find(g => g.some(existing => isDuplicateApplicationRecord(existing, item)));
    if (group) {
      group.push(item);
    } else {
      groups.push([item]);
    }
  }
  return groups;
}

export async function findDuplicateApplications(): Promise<{
  duplicateDraftsCount: number;
  duplicateSubmissionsCount: number;
  totalDuplicates: number;
}> {
  const [drafts, submissions] = await Promise.all([getAllDrafts(), getAllSubmissions()]);
  const draftGroups = groupDuplicates(drafts);
  const submissionGroups = groupDuplicates(submissions);
  const duplicateDraftsCount = draftGroups.reduce((sum, g) => sum + Math.max(0, g.length - 1), 0);
  const duplicateSubmissionsCount = submissionGroups.reduce((sum, g) => sum + Math.max(0, g.length - 1), 0);
  return {
    duplicateDraftsCount,
    duplicateSubmissionsCount,
    totalDuplicates: duplicateDraftsCount + duplicateSubmissionsCount,
  };
}

/**
 * Merges and deletes duplicate application drafts and duplicate submission records
 * across both IndexedDB and chrome.storage.local so counts and history remain clean.
 */
export async function deleteDuplicateApplications(): Promise<{
  draftsRemoved: number;
  submissionsRemoved: number;
  totalRemoved: number;
}> {
  const [allDrafts, allSubmissions] = await Promise.all([getAllDrafts(), getAllSubmissions()]);

  let draftsRemoved = 0;
  let submissionsRemoved = 0;
  const draftIdAlias = new Map<string, string>();

  // 1. Deduplicate drafts
  const draftGroups = groupDuplicates(allDrafts);
  const survivingDrafts: ApplicationDraft[] = [];

  for (const group of draftGroups) {
    if (group.length === 1) {
      survivingDrafts.push(group[0]);
      continue;
    }

    const sorted = [...group].sort((a, b) => {
      const subDiff = Number(b.status === 'submitted') - Number(a.status === 'submitted');
      if (subDiff !== 0) return subDiff;
      const ansDiff = Object.keys(b.formAnswers || {}).length - Object.keys(a.formAnswers || {}).length;
      if (ansDiff !== 0) return ansDiff;
      const titleDiff = Number(!isGenericJobTitle(b.jobTitle)) - Number(!isGenericJobTitle(a.jobTitle));
      if (titleDiff !== 0) return titleDiff;
      return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
    });

    const winner: ApplicationDraft = {
      ...sorted[0],
      formAnswers: { ...(sorted[0].formAnswers || {}) },
    };

    for (const candidate of sorted.slice(1)) {
      draftIdAlias.set(candidate.id, winner.id);
      if (candidate.status === 'submitted') {
        winner.status = 'submitted';
      }
      if (isGenericJobTitle(winner.jobTitle) && !isGenericJobTitle(candidate.jobTitle)) {
        winner.jobTitle = candidate.jobTitle;
      }
      if ((!winner.companyName || winner.companyName === winner.portalName) && candidate.companyName) {
        winner.companyName = candidate.companyName;
      }
      if (!winner.jobId && candidate.jobId) {
        winner.jobId = candidate.jobId;
      }
      if (candidate.createdAt && (!winner.createdAt || new Date(candidate.createdAt).getTime() < new Date(winner.createdAt).getTime())) {
        winner.createdAt = candidate.createdAt;
      }
      for (const [k, ans] of Object.entries(candidate.formAnswers || {})) {
        const existingAns = winner.formAnswers[k];
        if (!existingAns || (ans.timestamp || 0) > (existingAns.timestamp || 0)) {
          winner.formAnswers[k] = ans;
        }
      }
      await db.applicationDrafts.delete(candidate.id);
      draftsRemoved++;
    }

    await db.applicationDrafts.put(winner);
    survivingDrafts.push(winner);
  }

  if (draftsRemoved > 0) {
    const draftsMap: Record<string, ApplicationDraft> = {};
    for (const d of survivingDrafts) {
      draftsMap[d.id] = d;
    }
    await setStorageItem(STORAGE_KEYS.DRAFTS, draftsMap);
  }

  // Re-point submission draftId references if any duplicate draft was merged
  const normalizedSubs = allSubmissions.map(s =>
    s.draftId && draftIdAlias.has(s.draftId)
      ? { ...s, draftId: draftIdAlias.get(s.draftId) }
      : { ...s }
  );

  // 2. Deduplicate submissions
  const survivingDraftIds = new Set(survivingDrafts.map(d => d.id));
  const subGroups = groupDuplicates(normalizedSubs);
  const survivingSubs: ApplicationSubmission[] = [];

  for (const group of subGroups) {
    if (group.length === 1) {
      const single = group[0];
      if (draftIdAlias.size > 0) {
        await db.submissions.put(single);
      }
      survivingSubs.push(single);
      continue;
    }

    const sorted = [...group].sort((a, b) => {
      const linkedA = a.draftId && survivingDraftIds.has(a.draftId) ? 1 : 0;
      const linkedB = b.draftId && survivingDraftIds.has(b.draftId) ? 1 : 0;
      if (linkedB !== linkedA) return linkedB - linkedA;
      const filledDiff = (b.fieldsFilledCount || 0) - (a.fieldsFilledCount || 0);
      if (filledDiff !== 0) return filledDiff;
      const titleDiff = Number(!isGenericJobTitle(b.jobTitle)) - Number(!isGenericJobTitle(a.jobTitle));
      if (titleDiff !== 0) return titleDiff;
      return new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime();
    });

    const winner: ApplicationSubmission = { ...sorted[0] };
    for (const candidate of sorted.slice(1)) {
      winner.fieldsFilledCount = Math.max(winner.fieldsFilledCount || 0, candidate.fieldsFilledCount || 0);
      if (!winner.draftId && candidate.draftId) winner.draftId = candidate.draftId;
      if (isGenericJobTitle(winner.jobTitle) && !isGenericJobTitle(candidate.jobTitle)) {
        winner.jobTitle = candidate.jobTitle;
      }
      if ((!winner.companyName || winner.companyName === winner.portalName) && candidate.companyName) {
        winner.companyName = candidate.companyName;
      }
      if (!winner.jobId && candidate.jobId) winner.jobId = candidate.jobId;
      if (!winner.notes && candidate.notes) winner.notes = candidate.notes;
      if (new Date(candidate.submittedAt || 0).getTime() > new Date(winner.submittedAt || 0).getTime()) {
        winner.submittedAt = candidate.submittedAt;
      }
      await db.submissions.delete(candidate.id);
      submissionsRemoved++;
    }

    await db.submissions.put(winner);
    survivingSubs.push(winner);
  }

  if (submissionsRemoved > 0 || draftIdAlias.size > 0) {
    survivingSubs.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
    await setStorageItem(STORAGE_KEYS.SUBMISSIONS, survivingSubs);
  }

  return {
    draftsRemoved,
    submissionsRemoved,
    totalRemoved: draftsRemoved + submissionsRemoved,
  };
}

export async function getSubmissionStats(): Promise<{
  totalSubmissions: number;
  byPortal: Record<string, number>;
  recentSubmissions: ApplicationSubmission[];
}> {
  const [allSubs, allDrafts] = await Promise.all([getAllSubmissions(), getAllDrafts()]);
  const dedupedSubs: ApplicationSubmission[] = [];
  for (const s of allSubs) {
    if (!dedupedSubs.some(existing => isDuplicateApplicationRecord(existing, s))) {
      dedupedSubs.push(s);
    }
  }
  const byPortal: Record<string, number> = {};
  for (const s of dedupedSubs) {
    byPortal[s.portalName] = (byPortal[s.portalName] || 0) + 1;
  }
  const totalUnique = countUniqueApplies(dedupedSubs, allDrafts);
  return {
    totalSubmissions: totalUnique,
    byPortal,
    recentSubmissions: dedupedSubs.slice(0, 10),
  };
}

export interface LearnedProfileUpdates {
  personalInfoUpdates?: Partial<CandidateProfile['personalInfo']>;
  preferenceUpdates?: Record<string, string>;
  commonQuestionUpdates?: Record<string, string>;
  customAnswers?: Record<string, string>;
}

function applyLearnedUpdatesToProfile(
  profile: CandidateProfile,
  updates: LearnedProfileUpdates
): { updatedProfile: CandidateProfile; learnedCount: number } {
  let learnedCount = 0;
  const next: CandidateProfile = {
    ...profile,
    personalInfo: { ...profile.personalInfo },
    preferences: { ...profile.preferences },
    commonQuestions: {
      ...profile.commonQuestions,
      customAnswers: { ...(profile.commonQuestions?.customAnswers || {}) },
    },
  };

  if (updates.personalInfoUpdates) {
    for (const [k, v] of Object.entries(updates.personalInfoUpdates)) {
      if (typeof v === 'string' && v.trim() && !(next.personalInfo as any)[k]?.trim?.()) {
        (next.personalInfo as any)[k] = v.trim();
        learnedCount++;
      }
    }
  }

  if (updates.preferenceUpdates) {
    for (const [k, v] of Object.entries(updates.preferenceUpdates)) {
      if (typeof v === 'string' && v.trim() && (next.preferences as any)[k] !== v.trim()) {
        (next.preferences as any)[k] = v.trim();
        learnedCount++;
      }
    }
  }

  if (updates.commonQuestionUpdates) {
    for (const [k, v] of Object.entries(updates.commonQuestionUpdates)) {
      if (k !== 'customAnswers' && typeof v === 'string' && v.trim() && (next.commonQuestions as any)[k] !== v.trim()) {
        (next.commonQuestions as any)[k] = v.trim();
        learnedCount++;
      }
    }
  }

  if (updates.customAnswers) {
    const existingEntries = Object.entries(next.commonQuestions.customAnswers || {});
    const normalizedMap = new Map<string, string>();
    for (const [existingKey] of existingEntries) {
      const norm = normalizeQuestionKey(existingKey);
      if (norm) normalizedMap.set(norm, existingKey);
    }

    for (const [rawLabel, rawVal] of Object.entries(updates.customAnswers)) {
      const label = rawLabel.trim();
      const val = rawVal.trim();
      const norm = normalizeQuestionKey(label);
      if (!label || !val || !norm || isSensitiveText(label)) continue;

      const existingKey = normalizedMap.get(norm);
      if (existingKey) {
        if (next.commonQuestions.customAnswers[existingKey] !== val) {
          next.commonQuestions.customAnswers[existingKey] = val;
          learnedCount++;
        }
      } else {
        next.commonQuestions.customAnswers[label] = val;
        normalizedMap.set(norm, label);
        learnedCount++;
      }
    }
  }

  if (learnedCount > 0) {
    next.updatedAt = new Date().toISOString();
  }

  return { updatedProfile: next, learnedCount };
}

/**
 * Content-script safe self-learning persistence: updates chrome.storage.local
 * without touching the webpage's IndexedDB.
 */
export async function saveLearnedAnswersToExtensionStorage(
  updates: LearnedProfileUpdates
): Promise<{ profile: CandidateProfile; learnedCount: number }> {
  let baseProfile: CandidateProfile;
  try {
    baseProfile = await getAutofillProfile();
  } catch {
    baseProfile = createEmptyProfile();
  }

  const { updatedProfile, learnedCount } = applyLearnedUpdatesToProfile(baseProfile, updates);
  if (learnedCount > 0) {
    await setStorageItem(STORAGE_KEYS.PROFILE, updatedProfile);
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED', profile: updatedProfile }).catch(() => {});
      } catch {}
    }
  }

  return { profile: updatedProfile, learnedCount };
}

export async function saveLearnedAnswers(
  updates: LearnedProfileUpdates
): Promise<{ profile: CandidateProfile; learnedCount: number }> {
  const current = await getCandidateProfile();
  const { updatedProfile, learnedCount } = applyLearnedUpdatesToProfile(current, updates);
  if (learnedCount > 0) {
    await saveCandidateProfile(updatedProfile);
  }
  return { profile: updatedProfile, learnedCount };
}

export async function deleteSubmission(id: string): Promise<void> {
  await db.submissions.delete(id);
  const subs = await getStorageItem<ApplicationSubmission[]>(STORAGE_KEYS.SUBMISSIONS);
  if (subs && Array.isArray(subs)) {
    const filtered = subs.filter(s => s.id !== id && s.draftId !== id);
    await setStorageItem(STORAGE_KEYS.SUBMISSIONS, filtered);
  }
}

export async function restoreSubmissions(submissions: ApplicationSubmission[]): Promise<void> {
  for (const s of submissions) {
    await db.submissions.put(s);
  }
  const all = await db.submissions.toArray();
  await setStorageItem(STORAGE_KEYS.SUBMISSIONS, all);
}

export async function clearAllUserData(): Promise<void> {
  await db.candidateProfiles.clear();
  await db.applicationDrafts.clear();
  await db.resumes.clear();
  await db.settings.clear();
  await db.submissions.clear();

  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    try {
      await chrome.storage.local.clear();
    } catch {
      try {
        await chrome.storage.local.remove([
          STORAGE_KEYS.PROFILE,
          STORAGE_KEYS.DRAFTS,
          STORAGE_KEYS.SUBMISSIONS,
          STORAGE_KEYS.RESUMES,
          STORAGE_KEYS.SETTINGS,
          'autofillbot_secure_ai_config',
          'autofillbot_site_enabled_map',
        ]);
      } catch {}
    }
  }
}

/**
 * Resets all candidate information, resumes, application drafts, and settings.
 * Clears every field across Dexie and chrome.storage.local, then restores a clean, blank profile template.
 */
export async function resetAllInformation(): Promise<CandidateProfile> {
  await clearAllUserData();
  const empty = createEmptyProfile();
  await db.candidateProfiles.put(empty);
  await setStorageItem(STORAGE_KEYS.PROFILE, empty);

  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage({ type: 'PROFILE_UPDATED', profile: empty }).catch(() => {});
    } catch {}
  }

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('autofillbot_profile_updated', { detail: empty }));
    } catch {}
  }

  return empty;
}
