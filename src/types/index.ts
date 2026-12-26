/**
 * AutoFillBot - Core Domain Types
 */

export interface PersonalInfo {
  fullName: string;
  email: string;
  phone: string;
  dob?: string;
  gender?: string;
  address?: string;
  city: string;
  state: string;
  country: string;
  pincode?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
}

export interface Education {
  id: string;
  degree: string;             // e.g. B.Tech, M.Tech, BCA, MCA, B.Sc, Diploma, 12th, 10th
  university: string;
  college: string;
  specialization: string;     // branch / field of study
  startYear?: string;
  graduationYear: string;
  cgpa?: string;
  percentage?: string;
  backlogs?: number | string; // only when explicitly known
  isHighest?: boolean;
}

export interface WorkExperience {
  id: string;
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  responsibilities: string;
  location?: string;
  totalYears?: number;
  jobTitle?: string;
  role?: string;
}

export interface Internship {
  id: string;
  company: string;
  role: string;
  duration: string;
  responsibilities: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  githubUrl?: string;
  liveUrl?: string;
}

export interface Skills {
  languages: string[];
  frameworks: string[];
  libraries: string[];
  databases: string[];
  cloud: string[];
  tools: string[];
}

export interface Certification {
  id: string;
  name: string;
  issuer: string;
  date: string;
  credentialUrl?: string;
}

export interface JobPreferences {
  preferredLocation: string;
  willingToRelocate: '' | 'yes' | 'no' | 'negotiable';
  workplaceType: '' | 'remote' | 'hybrid' | 'office' | 'any';
  preferredJobCategory?: string;
  shiftPreference: '' | 'day' | 'night' | 'rotational' | 'flexible';
  willingToTravel: '' | 'yes' | 'no' | 'moderate';
  currentSalary?: string;
  expectedSalary?: string;
  noticePeriodDays?: string;
  earliestJoiningDate?: string;
}

export interface CommonQuestions {
  aboutYourself: string;
  whyJoinCompany: string;
  whyInterestedInRole: string;
  strengths: string;
  careerGoals: string;
  mostImportantProject: string;
  problemSolved: string;
  whatMakesYouSuitable: string;
  customAnswers: Record<string, string>;
}

export interface CandidateProfile {
  id: string;
  personalInfo: PersonalInfo;
  education: Education[];
  experience: WorkExperience[];
  internships: Internship[];
  projects: Project[];
  skills: Skills;
  certifications: Certification[];
  preferences: JobPreferences;
  commonQuestions: CommonQuestions;
  resumeFileName?: string;
  resumeFileDate?: string;
  updatedAt: string;
}

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';

export type DetectedFieldType =
  | 'text'
  | 'email'
  | 'tel'
  | 'number'
  | 'date'
  | 'select'
  | 'radio'
  | 'checkbox'
  | 'textarea'
  | 'file';

export interface DetectedField {
  id: string;
  name: string;
  selector: string;
  type: DetectedFieldType;
  label: string;
  placeholder?: string;
  autocomplete?: string;
  ariaLabel?: string;
  required: boolean;
  currentValue?: any;
  hasValue?: boolean;
  options?: Array<{ label: string; value: string }>;
  isSensitive?: boolean; // password, OTP, captcha, etc.
}

export interface FieldMapping {
  expectedLabel?: string;
  fieldId: string;
  selector: string;
  fieldName: string;
  fieldLabel: string;
  fieldType: DetectedFieldType;
  mappedProperty: string;
  mappedValue: any;
  confidence: ConfidenceLevel;
  reason: string;
  isUserOverridden?: boolean;
  status: 'pending' | 'applied' | 'skipped' | 'unresolved';
}

export interface AutofillSummary {
  totalDetected: number;
  filled: number;
  skipped: number;
  unresolved: number;
  details: FieldMapping[];
}

export interface SavedFieldAnswer {
  pageKey?: string;
  selector: string;
  fieldId?: string;
  fieldName?: string;
  label: string;
  fieldType: DetectedFieldType;
  value: any;
  timestamp: number;
}

export type DraftStatus =
  | 'draft'
  | 'in_progress'
  | 'session_expired'
  | 'ready_for_review'
  | 'submitted';

export interface ApplicationDraft {
  id: string;
  portalName: string;
  companyName?: string;
  jobTitle: string;
  jobId?: string;
  url: string;
  domain: string;
  formAnswers: Record<string, SavedFieldAnswer>;
  currentStep?: number;
  totalSteps?: number;
  status: DraftStatus;
  createdAt: string;
  updatedAt: string;
  lastSavedTimestamp: number;
}

export interface SessionExpirationEvent {
  portal: string;
  detectedAt: string;
  url: string;
  draftId?: string;
  answersCount: number;
  reason: string;
}

export interface ReviewItem {
  section: string;
  fieldName: string;
  label: string;
  value: string;
  source: 'resume' | 'profile' | 'manual';
  isVerified: boolean;
  isRequired: boolean;
  hasConflict?: boolean;
  warning?: string;
}
